const router = require("express").Router();
const { randomBytes } = require("crypto");
const { payments, requests } = require("../db");
const { settle, close } = require("../settle");
const { stripe, configured } = require("../stripe");
const { STATUS } = require("../status");
const { toId, round } = require("../validate");

const apiUrl = () => process.env.API_URL || `http://localhost:${process.env.PORT || 5000}`;

router.get("/", async (req, res) => {
  res.json(await payments.find({ userId: req.user.id }).sort({ createdAt: -1 }));
});

// Starts a payment session. Nothing is marked paid here.
router.post("/", async (req, res) => {
  const _id = toId(req.body?.requestId);
  const request = _id && (await requests.findOne({ _id, userId: req.user.id }));
  if (!request) return res.status(404).json({ error: "Request not found." });
  if (request.paymentStatus === "PAID") return res.status(409).json({ error: "This request is already paid." });
  if (request.status !== STATUS.AWAITING_PAYMENT) {
    return res.status(400).json({ error: "You can pay once the final fee is confirmed." });
  }
  // The amount charged must still match the collected weights and saved prices.
  const expected = round(request.items.reduce((sum, i) => sum + i.actualKg * i.unitPrice, 0));
  if (!(request.finalFee > 0) || Math.abs(expected - request.finalFee) > 0.01) {
    return res.status(409).json({ error: "The fee does not match the collected quantities. Please contact support." });
  }
  if (!configured()) return res.status(503).json({ error: "Online payment is not set up yet." });

  // Finish or expire earlier attempts first, so the customer cannot be charged twice.
  for (const earlier of await payments.find({ requestId: String(_id), status: "PENDING" })) {
    if (await settle(earlier)) return res.status(409).json({ error: "This request is already paid." });
    if (earlier.sessionId) await stripe().checkout.sessions.expire(earlier.sessionId).catch(() => {});
    await close(earlier, "CANCELLED", "UNPAID");
  }

  const transactionId = `TXN-${randomBytes(8).toString("hex").toUpperCase()}`;
  await payments.create({
    transactionId,
    requestId: String(_id),
    requestNumber: request.requestNumber,
    userId: req.user.id,
    amount: request.finalFee,
    method: "Stripe",
    status: "PENDING",
    createdAt: new Date(),
  });

  let session;
  try {
    session = await stripe().checkout.sessions.create({
      mode: "payment",
      client_reference_id: transactionId,
      customer_email: request.userEmail,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: "bdt",
          unit_amount: Math.round(request.finalFee * 100),
          product_data: { name: `Waste collection ${request.requestNumber}` },
        },
      }],
      success_url: `${apiUrl()}/api/payments/gateway/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${apiUrl()}/api/payments/gateway/cancel?transaction=${transactionId}`,
    });
  } catch (err) {
    console.error("Stripe:", err.message);
    await payments.updateOne({ transactionId }, { $set: { status: "FAILED" } });
    await requests.updateOne({ _id, paymentStatus: { $ne: "PAID" } }, { $set: { paymentStatus: "FAILED" } });
    return res.status(502).json({ error: `Stripe could not start the payment: ${err.message}` });
  }
  await payments.updateOne({ transactionId }, { $set: { sessionId: session.id } });
  await requests.updateOne({ _id, paymentStatus: { $ne: "PAID" } }, { $set: { paymentStatus: "PENDING" } });
  res.status(201).json({ url: session.url });
});

module.exports = router;
