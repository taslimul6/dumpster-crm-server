const router = require("express").Router();
const { reports } = require("../db");
const { text } = require("../validate");

router.get("/", async (req, res) => {
  res.json(await reports.find({ userId: req.user.id }).sort({ createdAt: -1 }).toArray());
});

router.post("/", async (req, res) => {
  const location = text(req.body?.location);
  const description = text(req.body?.description, 500);
  if (!location || !description) return res.status(400).json({ error: "Location and description are required." });

  const record = {
    userId: req.user.id,
    userName: req.user.name,
    location,
    description,
    status: "open",
    createdAt: new Date(),
  };
  const { insertedId } = await reports.insertOne(record);
  res.status(201).json({ ...record, _id: insertedId });
});

module.exports = router;
