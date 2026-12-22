const router = require("express").Router();
const { db, requests, users } = require("../../db");
const { STATUS } = require("../../status");
const { text, toId } = require("../../validate");

const view = (u) => ({ id: String(u._id), name: u.name, email: u.email, phone: u.phone || "", image: u.image || "", active: u.active !== false });
const find = (id) => (toId(id) ? users.findOne({ _id: toId(id), role: "operator" }) : null);

async function endSessions(userId) {
  await db.collection("session").deleteMany({ userId });
}

router.get("/", async (req, res) => {
  const list = await users.find({ role: "operator" }).sort({ name: 1 }).toArray();
  res.json(list.map(view));
});

router.get("/:id", async (req, res) => {
  const user = await find(req.params.id);
  if (!user) return res.status(404).json({ error: "Operator not found." });
  const assigned = await requests
    .find({ operatorId: String(user._id) }, { projection: { "items.image": 0, proofImage: 0 } })
    .sort({ createdAt: -1 })
    .toArray();
  res.json({
    ...view(user),
    requests: assigned,
    stats: {
      assigned: assigned.length,
      completed: assigned.filter((r) => r.status === STATUS.COMPLETED).length,
      collectedKg: Math.round(assigned.reduce((sum, r) => sum + (r.actualKg || 0), 0) * 100) / 100,
    },
  });
});

router.patch("/:id", async (req, res) => {
  const user = await find(req.params.id);
  if (!user) return res.status(404).json({ error: "Operator not found." });
  const update = {};
  if (typeof req.body?.active === "boolean") update.active = req.body.active;
  if (req.body?.name !== undefined || req.body?.phone !== undefined) {
    update.name = text(req.body.name, 80);
    update.phone = text(req.body.phone, 20);
    if (!update.name || !/^\+?[0-9\s-]{7,15}$/.test(update.phone)) {
      return res.status(400).json({ error: "Enter a name and a valid phone number." });
    }
  }
  await users.updateOne({ _id: user._id }, { $set: update });
  if (update.active === false) await endSessions(user._id);
  res.json({ ok: true });
});

router.delete("/:id", async (req, res) => {
  const user = await find(req.params.id);
  if (!user) return res.status(404).json({ error: "Operator not found." });
  await endSessions(user._id);
  if (await requests.findOne({ operatorId: String(user._id) })) {
    await users.updateOne({ _id: user._id }, { $set: { active: false } });
    return res.json({ message: "This operator has collection records, so the account was deactivated instead." });
  }
  await db.collection("account").deleteMany({ userId: user._id });
  await users.deleteOne({ _id: user._id });
  res.json({ message: "Operator deleted." });
});

module.exports = router;
