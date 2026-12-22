const router = require("express").Router();
const { requests, reports } = require("../db");
const categories = require("../categories");
const { text, toId } = require("../validate");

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
    update.collector = text(req.body.collector, 80);
    if (!update.collector) return res.status(400).json({ error: "Assign a collector first." });
  }
  const result = await requests.updateOne({ _id, status: current.status }, { $set: update });
  if (!result.matchedCount) return res.status(409).json({ error: "Request changed, please refresh." });
  res.json({ ok: true });
});

// Record sorted weights per category for a collected request.
router.post("/requests/:id/sorting", async (req, res) => {
  const _id = toId(req.params.id);
  const sorting = [];
  for (const item of Array.isArray(req.body?.items) ? req.body.items : []) {
    const category = categories.find((c) => c.slug === item.category);
    const recycledKg = Number(item.recycledKg || 0);
    const disposedKg = Number(item.disposedKg || 0);
    if (!category || !(recycledKg >= 0 && disposedKg >= 0 && recycledKg + disposedKg <= 100000)) {
      return res.status(400).json({ error: "Invalid sorting values." });
    }
    if (recycledKg + disposedKg > 0) sorting.push({ category: category.slug, recycledKg, disposedKg });
  }
  if (!sorting.length) return res.status(400).json({ error: "Enter at least one weight." });

  const points = Math.round(
    sorting.reduce((sum, s) => sum + s.recycledKg * categories.find((c) => c.slug === s.category).points, 0),
  );
  const result = _id && (await requests.updateOne(
    { _id, status: "collected" },
    { $set: { sorting, points, status: "sorted", sortedAt: new Date() } },
  ));
  if (!result?.matchedCount) return res.status(400).json({ error: "Only collected requests can be sorted." });
  res.json({ ok: true, points });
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
