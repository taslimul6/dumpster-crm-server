const categories = require("./categories");

// Validates sorted weights per category. Returns null when the input is unusable.
function parseSorting(items) {
  const sorting = [];
  let points = 0;
  for (const item of Array.isArray(items) ? items : []) {
    const category = categories.find((c) => c.slug === item?.category);
    const recycledKg = Number(item?.recycledKg || 0);
    const disposedKg = Number(item?.disposedKg || 0);
    if (!category || !(recycledKg >= 0 && disposedKg >= 0 && recycledKg + disposedKg <= 100000)) return null;
    if (recycledKg + disposedKg === 0) continue;
    sorting.push({ category: category.slug, recycledKg, disposedKg });
    points += recycledKg * category.points;
  }
  return sorting.length ? { sorting, points: Math.round(points) } : null;
}

module.exports = { parseSorting };
