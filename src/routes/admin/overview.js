const router = require("express").Router();
const { payments, requests, users } = require("../../db");
const { STATUS } = require("../../status");
const { round } = require("../../validate");

const add = (map, key, value) => map.set(key, round((map.get(key) || 0) + value));

router.get("/", async (req, res) => {
  const [list, paid, customers, operators] = await Promise.all([
    requests.find({}, { projection: { status: 1, createdAt: 1, items: { name: 1, actualKg: 1 }, actualKg: 1, recycling: 1 } }).toArray(),
    payments.find({ status: "PAID" }).toArray(),
    users.countDocuments({ role: "customer" }),
    users.countDocuments({ role: "operator" }),
  ]);

  // The last six months, oldest first.
  const now = new Date();
  const months = [...Array(6)].map((_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1)).toISOString().slice(0, 7));
  const monthlyRequests = new Map(months.map((m) => [m, 0]));
  const monthlyRevenue = new Map(months.map((m) => [m, 0]));
  const categories = new Map();
  const statuses = new Map();
  let recycled = 0;
  let notRecycled = 0;

  for (const r of list) {
    const month = r.createdAt.toISOString().slice(0, 7);
    if (monthlyRequests.has(month)) add(monthlyRequests, month, 1);
    add(statuses, r.status, 1);
    for (const item of r.items) add(categories, item.name, 1);
    for (const e of r.recycling || []) {
      recycled += e.recyclableKg || 0;
      notRecycled += e.nonRecyclableKg || 0;
    }
  }
  for (const p of paid) {
    const month = p.paidAt.toISOString().slice(0, 7);
    if (monthlyRevenue.has(month)) add(monthlyRevenue, month, p.amount);
  }

  res.json({
    totals: {
      customers,
      operators,
      requests: list.length,
      pending: statuses.get(STATUS.REQUESTED) || 0,
      scheduled: statuses.get(STATUS.SCHEDULED) || 0,
      completed: statuses.get(STATUS.COMPLETED) || 0,
      collectedKg: round(list.reduce((sum, r) => sum + (r.actualKg || 0), 0)),
      recycledKg: round(recycled),
      revenue: round(paid.reduce((sum, p) => sum + p.amount, 0)),
    },
    monthlyRequests: [...monthlyRequests],
    monthlyRevenue: [...monthlyRevenue],
    categories: [...categories],
    recycling: [["Recycled", round(recycled)], ["Non-recycled", round(notRecycled)]],
    statuses: [...statuses],
  });
});

module.exports = router;
