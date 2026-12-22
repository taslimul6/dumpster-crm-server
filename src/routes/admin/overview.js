const router = require("express").Router();
const { payments, requests, users } = require("../../db");
const { STATUS } = require("../../status");
const { round } = require("../../validate");

// Every figure here is aggregated from the saved records.
const sum = (field) => ({ $sum: { $ifNull: [field, 0] } });
const byMonth = (value) => ({ $group: { _id: value, value: { $sum: 1 } } });

const REQUEST_FACETS = {
  statuses: [{ $group: { _id: "$status", value: { $sum: 1 } } }],
  monthlyRequests: [byMonth({ $dateToString: { format: "%Y-%m", date: "$createdAt" } })],
  categories: [
    { $unwind: "$items" },
    { $group: { _id: "$items.name", requests: { $sum: 1 }, kg: sum("$items.actualKg") } },
    { $sort: { _id: 1 } },
  ],
  recycling: [
    { $unwind: "$recycling" },
    { $group: { _id: null, recycled: sum("$recycling.recyclableKg"), notRecycled: sum("$recycling.nonRecyclableKg") } },
  ],
  monthlyKg: [
    { $match: { actualKg: { $gt: 0 } } },
    { $group: { _id: { $substrCP: ["$collectedDate", 0, 7] }, value: { $sum: "$actualKg" } } },
  ],
  areas: [
    { $group: { _id: "$area", requests: { $sum: 1 }, kg: sum("$actualKg") } },
    { $sort: { kg: -1, requests: -1 } },
  ],
  centers: [
    { $unwind: "$recycling" },
    { $match: { "recycling.status": "PROCESSED", "recycling.centerName": { $nin: [null, ""] } } },
    { $group: {
      _id: "$recycling.centerName",
      jobs: { $sum: 1 },
      recyclableKg: sum("$recycling.recyclableKg"),
      nonRecyclableKg: sum("$recycling.nonRecyclableKg"),
    } },
    { $sort: { recyclableKg: -1 } },
  ],
};

router.get("/", async (req, res) => {
  const [[facts], paid, roles] = await Promise.all([
    requests.aggregate([{ $facet: REQUEST_FACETS }]),
    payments.aggregate([
      { $match: { status: "PAID" } },
      { $group: { _id: { $dateToString: { format: "%Y-%m", date: "$paidAt" } }, value: { $sum: "$amount" } } },
    ]),
    users.aggregate([{ $group: { _id: "$role", value: { $sum: 1 } } }]),
  ]);

  // The last six months, oldest first, including empty ones.
  const now = new Date();
  const months = [...Array(6)].map((_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1)).toISOString().slice(0, 7));
  const monthly = (rows) => months.map((m) => [m, round(rows.find((r) => r._id === m)?.value || 0)]);
  const count = (rows, id) => rows.find((r) => r._id === id)?.value || 0;
  const recycled = round(facts.recycling[0]?.recycled || 0);
  const notRecycled = round(facts.recycling[0]?.notRecycled || 0);

  res.json({
    totals: {
      customers: count(roles, "customer"),
      operators: count(roles, "operator"),
      requests: facts.statuses.reduce((n, r) => n + r.value, 0),
      pending: count(facts.statuses, STATUS.REQUESTED),
      scheduled: count(facts.statuses, STATUS.SCHEDULED),
      completed: count(facts.statuses, STATUS.COMPLETED),
      collectedKg: round(facts.categories.reduce((n, c) => n + c.kg, 0)),
      recycledKg: recycled,
      revenue: round(paid.reduce((n, p) => n + p.value, 0)),
    },
    monthlyRequests: monthly(facts.monthlyRequests),
    monthlyKg: monthly(facts.monthlyKg),
    monthlyRevenue: monthly(paid),
    categories: facts.categories.map((c) => [c._id, c.requests]),
    categoryKg: facts.categories.map((c) => [c._id, round(c.kg)]),
    recycling: [["Recycled", recycled], ["Non-recycled", notRecycled]],
    statuses: facts.statuses.map((s) => [s._id, s.value]),
    areas: facts.areas.map((a) => ({ name: a._id, requests: a.requests, kg: round(a.kg) })),
    centers: facts.centers.map((c) => ({ name: c._id, jobs: c.jobs, recyclableKg: round(c.recyclableKg), nonRecyclableKg: round(c.nonRecyclableKg) })),
  });
});

module.exports = router;
