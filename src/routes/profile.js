const router = require("express").Router();
const { users } = require("../db");
const { upload } = require("../upload");
const { toId, validImage } = require("../validate");

router.patch("/image", async (req, res) => {
  const image = req.body?.image;
  if (!image || !validImage(image)) return res.status(400).json({ error: "Choose a small JPG, PNG or WebP image." });
  await users.updateOne({ _id: toId(req.user.id) }, { $set: { image: await upload(image, "profiles") } });
  res.json({ ok: true });
});

module.exports = router;
