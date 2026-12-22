const { payments, requests } = require("./db");
const { notify } = require("./notify");
const { stripe } = require("./stripe");
const { STATUS, changeStatus } = require("./status");
const { toId } = require("./validate");

// Marks a transaction paid only after Stripe itself confirms it. Safe to call again and again.
async function settle(payment) {
  const _id = toId(payment.requestId);
  if (payment.status !== "PAID") {
    if (!payment.sessionId) return false;
    const session = await stripe().checkout.sessions.retrieve(payment.sessionId);
    const paid = session.payment_status === "paid"
      && session.client_reference_id === payment.transactionId
      && session.currency === "bdt"
      && session.amount_total === Math.round(payment.amount * 100);
    if (!paid) return false;
    try {
      // The unique index allows only one PAID transaction per request.
      await payments.updateOne({ _id: payment._id, status: { $ne: "PAID" } }, { $set: { status: "PAID", paidAt: new Date() } });
    } catch (err) {
      if (err.code !== 11000) throw err;
      await payments.updateOne({ _id: payment._id }, { $set: { status: "DUPLICATE" } }); // needs a refund
      return false;
    }
  }
  const request = await requests.findOne({ _id });
  if (!request) return false;
  // Each collected category now waits to be processed.
  const recycling = request.items.map((i) => ({ category: i.category, name: i.name, actualKg: i.actualKg, status: "PENDING" }));
  const done = await changeStatus(requests, { _id }, STATUS.AWAITING_PAYMENT, STATUS.PAID, { paymentStatus: "PAID", recycling });
  if (done) await notify(request.userId, `Request ${request.requestNumber}: payment received.`, `/dashboard/requests/${_id}`);
  return true;
}

// A failed or cancelled attempt never touches a paid request, and the customer can retry.
async function close(payment, status, paymentStatus) {
  const result = await payments.updateOne({ _id: payment._id, status: "PENDING" }, { $set: { status } });
  if (result.modifiedCount) {
    await requests.updateOne({ _id: toId(payment.requestId), status: STATUS.AWAITING_PAYMENT }, { $set: { paymentStatus } });
  }
}

module.exports = { settle, close };
