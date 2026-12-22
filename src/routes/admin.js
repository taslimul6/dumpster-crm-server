const router = require("express").Router();
const { db, requests, reports } = require("../db");
const { parseSorting } = require("../sorting");
const { toId } = require("../validate");

// Allowed status changes. "sorted" is only reached through the sorting route.
const NEXT = {
  pending: ["scheduled", "cancelled"],
  scheduled: ["collected", "cancelled"],
};

router.get("/requests", async (req, res) => {
  res.json(await requests.find().sort({ createdAt: -1 }).limit(500).toArray());
});

router.patch("/requests/:id", async (req, res) => {
  const _id = toId(req.params.id);
  const current = _id && (await requests.findOne({ _id }));
  if (!current) return res.status(404).json({ error: "Request not found." });

  const status = req.body?.status;
  if (!NEXT[current.status]?.includes(status)) {
    return res.status(400).json({ error: `Cannot change ${current.status} to ${status}.` });
  }
  const update = { status };
  if (status === "scheduled") {
    const operatorId = toId(req.body.operatorId);
    const operator = operatorId && (await db.collection("user").findOne({ _id: operatorId, role: "operator" }));
    if (!operator) return res.status(400).json({ error: "Assign an operator first." });
    update.operatorId = String(operator._id);
    update.collector = operator.name;
  }
  const result = await requests.updateOne({ _id, status: current.status }, { $set: update });
  if (!result.matchedCount) return res.status(409).json({ error: "Request changed, please refresh." });
  res.json({ ok: true });
});

// Record sorted weights per category for a collected request.
router.post("/requests/:id/sorting", async (req, res) => {
  const _id = toId(req.params.id);
  const parsed = await parseSorting(req.body?.items);
  if (!parsed) return res.status(400).json({ error: "Enter valid weights." });
  const result = _id && (await requests.updateOne(
    { _id, status: "collected" },
    { $set: { ...parsed, status: "sorted", sortedAt: new Date() } },
  ));
  if (!result?.matchedCount) return res.status(400).json({ error: "Only collected requests can be sorted." });
  res.json({ ok: true, points: parsed.points });
});

router.get("/operators", async (req, res) => {
  const list = await db.collection("user").find({ role: "operator" }).sort({ name: 1 }).toArray();
  res.json(list.map((u) => ({ id: String(u._id), name: u.name, email: u.email, phone: u.phone })));
});

router.get("/reports", async (req, res) => {
  res.json(await reports.find().sort({ createdAt: -1 }).limit(500).toArray());
});

router.patch("/reports/:id", async (req, res) => {
  const _id = toId(req.params.id);
  const result = _id && (await reports.updateOne({ _id }, { $set: { status: "resolved" } }));
  if (!result?.matchedCount) return res.status(404).json({ error: "Report not found." });
  res.json({ ok: true });
});

module.exports = router;
