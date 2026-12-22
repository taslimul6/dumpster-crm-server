// Search, filter, sort and pagination for request lists. Used by admin and operator.
const { requests } = require("./db");
const { text, isDate } = require("./validate");

const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  pickup: { pickupDate: 1, createdAt: 1 },
  fee_high: { fee: -1, createdAt: -1 },
  fee_low: { fee: 1, createdAt: -1 },
};
const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// `base` limits what the signed-in user may see; the query string can only narrow it.
async function searchRequests(query, base = {}) {
  const match = { ...base };
  const q = text(query.q, 60);
  if (q) match.$or = ["requestNumber", "userName", "address"].map((key) => ({ [key]: { $regex: escape(q), $options: "i" } }));
  for (const [param, key] of [["status", "status"], ["payment", "paymentStatus"], ["area", "area"]]) {
    const value = text(query[param], 80);
    if (value) match[key] = value;
  }
  const from = text(query.from, 10);
  const to = text(query.to, 10);
  if (isDate(from) || isDate(to)) {
    match.pickupDate = { ...(isDate(from) && { $gte: from }), ...(isDate(to) && { $lte: to }) };
  }
  const limit = Math.min(Math.max(parseInt(query.limit, 10) || 10, 1), 50);
  const page = Math.min(Math.max(parseInt(query.page, 10) || 1, 1), 100000);
  const [result] = await requests.aggregate([
    { $match: match },
    { $addFields: { fee: { $ifNull: ["$finalFee", "$estimatedFee"] } } },
    { $sort: SORTS[text(query.sort, 20)] || SORTS.newest },
    { $facet: {
      items: [{ $skip: (page - 1) * limit }, { $limit: limit }, { $project: { "items.image": 0, proofImage: 0, fee: 0 } }],
      count: [{ $count: "total" }],
    } },
  ]);
  const total = result.count[0]?.total || 0;
  return { items: result.items, total, page, pages: Math.max(Math.ceil(total / limit), 1) };
}

module.exports = { searchRequests };
