const router = require("express").Router();
const { requests } = require("../db");
const { parseSorting } = require("../sorting");
const { STATUS, changeStatus } = require("../status");
const { text, toId } = require("../validate");

// Operators only ever see and change requests assigned to them.
router.get("/requests", async (req, res) => {
  res.json(await requests.find({ operatorId: req.user.id }).sort({ pickupDate: 1 }).limit(500).toArray());
});

router.patch("/requests/:id/start", async (req, res) => {
  const _id = toId(req.params.id);
  const done = _id && (await changeStatus(requests, { _id, operatorId: req.user.id }, STATUS.SCHEDULED, STATUS.IN_PROGRESS));
  if (!done) return res.status(400).json({ error: "This collection cannot be started." });
  res.json({ ok: true });
});

// Records the actual weights; the final fee uses the prices saved on the request.
router.patch("/requests/:id/collect", async (req, res) => {
  const _id = toId(req.params.id);
  const request = _id && (await requests.findOne({ _id, operatorId: req.user.id, status: STATUS.IN_PROGRESS }));
  if (!request) return res.status(400).json({ error: "Start the collection first." });

  const items = [];
  for (const item of request.items) {
    const actualKg = Number(req.body?.weights?.[item.category]);
    if (req.body?.weights?.[item.category] === "" || !(actualKg >= 0 && actualKg <= 100000)) {
      return res.status(400).json({ error: `Enter the actual weight of ${item.name}.` });
    }
    items.push({ ...item, actualKg });
  }
  const round = (value) => Math.round(value * 100) / 100;
  const done = await changeStatus(requests, { _id, operatorId: req.user.id }, STATUS.IN_PROGRESS, STATUS.COLLECTED, {
    items,
    actualKg: round(items.reduce((sum, i) => sum + i.actualKg, 0)),
    finalFee: round(items.reduce((sum, i) => sum + i.actualKg * i.unitPrice, 0)),
    collectionNotes: text(req.body?.notes, 500),
  });
  if (!done) return res.status(409).json({ error: "Request changed, please refresh." });
  res.json({ ok: true });
});

router.post("/requests/:id/sorting", async (req, res) => {
  const _id = toId(req.params.id);
  const parsed = await parseSorting(req.body?.items);
  if (!parsed) return res.status(400).json({ error: "Enter valid weights." });
  const done = _id && (await changeStatus(requests, { _id, operatorId: req.user.id }, STATUS.COLLECTED, STATUS.SORTED, parsed));
  if (!done) return res.status(400).json({ error: "Only your collected requests can be sorted." });
  res.json({ ok: true, points: parsed.points });
});

module.exports = router;
