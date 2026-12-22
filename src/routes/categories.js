const router = require("express").Router();
const { categories } = require("../db");

// Public list of the active waste categories.
router.get("/", async (req, res) => {
  res.json(await categories.find({ active: true }, { _id: 0 }).sort({ order: 1, name: 1 }));
});

module.exports = router;
