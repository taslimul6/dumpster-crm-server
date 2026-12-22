const router = require("express").Router();
const { notifications } = require("../db");

router.get("/", async (req, res) => {
  res.json(await notifications.find({ userId: req.user.id, read: false }).sort({ createdAt: -1 }).limit(20).toArray());
});

router.patch("/read", async (req, res) => {
  await notifications.updateMany({ userId: req.user.id, read: false }, { $set: { read: true } });
  res.json({ ok: true });
});

module.exports = router;
