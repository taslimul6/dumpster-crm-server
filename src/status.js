const STATUS = {
  REQUESTED: "REQUESTED",
  APPROVED: "APPROVED",
  ASSIGNED: "ASSIGNED",
  SCHEDULED: "SCHEDULED",
  COLLECTED: "COLLECTED",
  AWAITING_PAYMENT: "AWAITING_PAYMENT",
  PAID: "PAID",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
};

// Customers may cancel only before collection starts.
const CANCELLABLE = [STATUS.REQUESTED, STATUS.APPROVED, STATUS.ASSIGNED, STATUS.SCHEDULED];

// Moves a request from one of `from` to `status` in a single atomic update.
async function changeStatus(requests, filter, from, status, extra = {}) {
  const result = await requests.updateOne(
    { ...filter, status: { $in: [].concat(from) } },
    { $set: { ...extra, status }, $push: { history: { status, at: new Date() } } },
  );
  return result.matchedCount === 1;
}

module.exports = { STATUS, CANCELLABLE, changeStatus };
