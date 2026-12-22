const { categories } = require("./db");

// Validates sorted weights per category. Returns null when the input is unusable.
async function parseSorting(items) {
  const known = new Map((await categories.find().toArray()).map((c) => [c.slug, c]));
  const sorting = [];
  let points = 0;
  for (const item of Array.isArray(items) ? items : []) {
    const category = known.get(item?.category);
    const recycledKg = Number(item?.recycledKg || 0);
    const disposedKg = Number(item?.disposedKg || 0);
    if (!category || !(recycledKg >= 0 && disposedKg >= 0 && recycledKg + disposedKg <= 100000)) return null;
    if (recycledKg + disposedKg === 0) continue;
    sorting.push({ category: category.slug, recycledKg, disposedKg });
    points += recycledKg * (category.points || 0);
  }
  return sorting.length ? { sorting, points: Math.round(points) } : null;
}

module.exports = { parseSorting };
