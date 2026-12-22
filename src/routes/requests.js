const router = require("express").Router();
const { requests } = require("../db");
const categories = require("../categories");
const { text, toId } = require("../validate");

const SLOTS = ["morning", "afternoon", "evening"];

router.get("/", async (req, res) => {
  res.json(await requests.find({ userId: req.user.id }).sort({ createdAt: -1 }).toArray());
});

router.post("/", async (req, res) => {
  const body = req.body || {};
  const selected = [...new Set(Array.isArray(body.categories) ? body.categories : [])].filter((slug) =>
    categories.some((c) => c.slug === slug),
  );
  const doc = {
    userId: req.user.id,
    userName: req.user.name,
    userEmail: req.user.email,
    customerType: req.user.role === "business" ? "business" : "household",
    categories: selected,
    address: text(body.address),
    phone: text(body.phone, 30),
    pickupDate: text(body.pickupDate, 10),
    timeSlot: SLOTS.includes(body.timeSlot) ? body.timeSlot : "",
    estimatedKg: Number(body.estimatedKg),
    notes: text(body.notes, 500),
  };

  if (!selected.length || !doc.address || !doc.phone || !doc.timeSlot) {
    return res.status(400).json({ error: "Category, address, phone and time slot are required." });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(doc.pickupDate) || doc.pickupDate < new Date().toISOString().slice(0, 10)) {
    return res.status(400).json({ error: "Choose a pickup date from today onwards." });
  }
  if (!(doc.estimatedKg > 0 && doc.estimatedKg <= 10000)) {
    return res.status(400).json({ error: "Estimated weight must be between 0 and 10,000 kg." });
  }

  const record = { ...doc, status: "pending", collector: "", sorting: [], points: 0, createdAt: new Date() };
  const { insertedId } = await requests.insertOne(record);
  res.status(201).json({ ...record, _id: insertedId });
});

router.patch("/:id/cancel", async (req, res) => {
  const _id = toId(req.params.id);
  const result = _id && (await requests.updateOne(
    { _id, userId: req.user.id, status: { $in: ["pending", "scheduled"] } },
    { $set: { status: "cancelled" } },
  ));
  if (!result?.matchedCount) return res.status(400).json({ error: "This request cannot be cancelled." });
  res.json({ ok: true });
});

module.exports = router;
