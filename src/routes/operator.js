const router = require("express").Router();
const { requests } = require("../db");
const { parseSorting } = require("../sorting");
const { toId } = require("../validate");

// Operators only ever see and change requests assigned to them.
router.get("/requests", async (req, res) => {
  res.json(await requests.find({ operatorId: req.user.id }).sort({ pickupDate: 1 }).limit(500).toArray());
});

router.patch("/requests/:id/collect", async (req, res) => {
  const _id = toId(req.params.id);
  const result = _id && (await requests.updateOne(
    { _id, operatorId: req.user.id, status: "scheduled" },
    { $set: { status: "collected" } },
  ));
  if (!result?.matchedCount) return res.status(400).json({ error: "This request cannot be collected." });
  res.json({ ok: true });
});

router.post("/requests/:id/sorting", async (req, res) => {
  const _id = toId(req.params.id);
  const parsed = await parseSorting(req.body?.items);
  if (!parsed) return res.status(400).json({ error: "Enter valid weights." });
  const result = _id && (await requests.updateOne(
    { _id, operatorId: req.user.id, status: "collected" },
    { $set: { ...parsed, status: "sorted", sortedAt: new Date() } },
  ));
  if (!result?.matchedCount) return res.status(400).json({ error: "Only your collected requests can be sorted." });
  res.json({ ok: true, points: parsed.points });
});

module.exports = router;
