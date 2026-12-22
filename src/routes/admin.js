const router = require("express").Router();
const { db, requests, reports } = require("../db");
const { parseSorting } = require("../sorting");
const { STATUS, CANCELLABLE, changeStatus } = require("../status");
const { toId } = require("../validate");

router.get("/requests", async (req, res) => {
  res.json(await requests.find({}, { projection: { "items.image": 0 } }).sort({ createdAt: -1 }).limit(500).toArray());
});

// Admin approves, assigns an operator (schedules) or cancels.
router.patch("/requests/:id", async (req, res) => {
  const _id = toId(req.params.id);
  const status = req.body?.status;
  const from = {
    [STATUS.APPROVED]: [STATUS.REQUESTED],
    [STATUS.SCHEDULED]: [STATUS.APPROVED],
    [STATUS.CANCELLED]: CANCELLABLE,
  }[status];
  if (!_id || !from) return res.status(400).json({ error: "Invalid status change." });

  const extra = {};
  if (status === STATUS.SCHEDULED) {
    const operatorId = toId(req.body.operatorId);
    const operator = operatorId && (await db.collection("user").findOne({ _id: operatorId, role: "operator" }));
    if (!operator) return res.status(400).json({ error: "Assign an operator first." });
    Object.assign(extra, { operatorId: String(operator._id), collector: operator.name, collectorPhone: operator.phone || "" });
  }
  if (!(await changeStatus(requests, { _id }, from, status, extra))) {
    return res.status(409).json({ error: "Request changed, please refresh." });
  }
  res.json({ ok: true });
});

// Record sorted weights per category for a collected request.
router.post("/requests/:id/sorting", async (req, res) => {
  const _id = toId(req.params.id);
  const parsed = await parseSorting(req.body?.items);
  if (!parsed) return res.status(400).json({ error: "Enter valid weights." });
  const done = _id && (await changeStatus(requests, { _id }, STATUS.COLLECTED, STATUS.SORTED, parsed));
  if (!done) return res.status(400).json({ error: "Only collected requests can be sorted." });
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
