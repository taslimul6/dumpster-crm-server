const router = require("express").Router();
const { areas } = require("../db");

router.get("/", async (req, res) => {
  const list = await areas.find({ active: true }).sort({ name: 1 }).toArray();
  res.json(list.map((a) => a.name));
});

module.exports = router;
