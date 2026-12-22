// Where Stripe sends the customer and its events. These are public, so settle() re-checks with Stripe.
const express = require("express");
const { payments } = require("../db");
const { settle, close } = require("../settle");
const { stripe, configured } = require("../stripe");
const { text } = require("../validate");

const router = express.Router();
const page = (transactionId) => `${process.env.CLIENT_URL || "http://localhost:3000"}/dashboard/payments?transaction=${transactionId}`;

router.get("/success", async (req, res) => {
  const payment = await payments.findOne({ sessionId: text(req.query.session_id, 200) });
  if (!payment) return res.status(404).json({ error: "Transaction not found." });
  await settle(payment);
  res.redirect(303, page(payment.transactionId));
});

router.get("/cancel", async (req, res) => {
  const payment = await payments.findOne({ transactionId: text(req.query.transaction, 40) });
  if (!payment) return res.status(404).json({ error: "Transaction not found." });
  // The customer may have paid in another tab, so check before cancelling.
  if (!(await settle(payment))) await close(payment, "CANCELLED", "UNPAID");
  res.redirect(303, page(payment.transactionId));
});

// Optional in development. Set STRIPE_WEBHOOK_SECRET to receive events.
router.post("/webhook", express.raw({ type: "application/json" }), async (req, res) => {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret || !configured()) return res.status(503).json({ error: "Webhook is not set up." });
  let event;
  try {
    event = stripe().webhooks.constructEvent(req.body, req.headers["stripe-signature"], secret);
  } catch {
    return res.status(400).json({ error: "Bad signature." });
  }
  const payment = await payments.findOne({ sessionId: event.data.object.id });
  if (payment) {
    if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) await settle(payment);
    if (["checkout.session.async_payment_failed", "checkout.session.expired"].includes(event.type)) await close(payment, "FAILED", "FAILED");
  }
  res.json({ received: true });
});

module.exports = router;
