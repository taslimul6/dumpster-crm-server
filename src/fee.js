// Stripe refuses very small charges, so every collection has a minimum fee (BDT).
const MIN_FEE = 100;

const feeFor = (items, weight) =>
  Math.max(MIN_FEE, Math.round(items.reduce((sum, i) => sum + i[weight] * i.unitPrice, 0) * 100) / 100);

module.exports = { MIN_FEE, feeFor };
