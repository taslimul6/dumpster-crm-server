const router = require("express").Router();
const { randomBytes } = require("crypto");
const { payments, requests } = require("../db");
const { toId } = require("../validate");

// Demo methods: no money moves and no card or wallet numbers are collected.
const METHODS = ["Cash", "bKash (demo)", "Card (demo)"];

router.get("/", async (req, res) => {
  res.json(await payments.find({ userId: req.user.id }).sort({ paidAt: -1 }).toArray());
});

router.post("/", async (req, res) => {
  const _id = toId(req.body?.requestId);
  const method = req.body?.method;
  const request = _id && (await requests.findOne({ _id, userId: req.user.id }));
  if (!request) return res.status(404).json({ error: "Request not found." });
  if (!METHODS.includes(method)) return res.status(400).json({ error: "Choose a payment method." });
  if (request.finalFee == null || request.status === "CANCELLED") {
    return res.status(400).json({ error: "You can pay after the waste has been collected." });
  }
  if (request.paymentStatus === "PAID") return res.status(409).json({ error: "This request is already paid." });

  const record = {
    transactionId: `TXN-${randomBytes(6).toString("hex").toUpperCase()}`,
    requestId: String(_id),
    requestNumber: request.requestNumber,
    userId: req.user.id,
    amount: request.finalFee,
    method,
    status: "PAID",
    paidAt: new Date(),
  };
  try {
    await payments.insertOne(record); // the unique index on requestId stops double payments
  } catch (err) {
    if (err.code === 11000) return res.status(409).json({ error: "This request is already paid." });
    throw err;
  }
  await requests.updateOne({ _id }, { $set: { paymentStatus: "PAID" } });
  res.status(201).json(record);
});

module.exports = router;
