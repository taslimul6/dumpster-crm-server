const router = require("express").Router();
const { requests, reports } = require("../db");
const { toId } = require("../validate");

router.use("/overview", require("./admin/overview"));
router.use("/categories", require("./admin/categories"));
router.use("/operators", require("./admin/operators"));
router.use("/areas", require("./admin/areas"));
router.use("/requests", require("./admin/requests"));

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
