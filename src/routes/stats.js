const router = require("express").Router();
const { requests } = require("../db");

// Public, anonymous totals.
router.get("/", async (req, res) => {
  const [byCategory, totalRequests] = await Promise.all([
    requests
      .aggregate([
        { $match: { status: "COMPLETED" } },
        { $unwind: "$sorting" },
        {
          $group: {
            _id: "$sorting.category",
            recycledKg: { $sum: "$sorting.recycledKg" },
            disposedKg: { $sum: "$sorting.disposedKg" },
          },
        },
      ])
      .toArray(),
    requests.countDocuments({ status: { $nin: ["CANCELLED", "REJECTED"] } }),
  ]);
  res.json({ totalRequests, byCategory });
});

module.exports = router;
