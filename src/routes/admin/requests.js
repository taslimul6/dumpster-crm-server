const router = require("express").Router();
const { payments, requests, users } = require("../../db");
const { searchRequests } = require("../../list");
const { notify } = require("../../notify");
const { STATUS, changeStatus } = require("../../status");
const { text, toId } = require("../../validate");

// Changes are allowed only before collection starts.
const BEFORE_COLLECTION = [STATUS.REQUESTED, STATUS.APPROVED, STATUS.SCHEDULED];

router.get("/", async (req, res) => {
  if (req.query.page) return res.json(await searchRequests(req.query));
  res.json(await requests.find({}, { "items.image": 0, proofImage: 0 }).sort({ createdAt: -1 }).limit(1000));
});

router.get("/:id", async (req, res) => {
  const _id = toId(req.params.id);
  const found = _id && (await requests.findOne({ _id }));
  if (!found) return res.status(404).json({ error: "Request not found." });
  res.json(found);
});

// Approves a new request, or reassigns the operator of an approved or scheduled one.
router.patch("/:id/approve", async (req, res) => {
  const _id = toId(req.params.id);
  const operatorId = toId(req.body?.operatorId);
  const operator = operatorId && (await users.findOne({ _id: operatorId, role: "operator", active: { $ne: false } }));
  if (!operator) return res.status(400).json({ error: "Select an active operator." });
  const request = _id && (await requests.findOne({ _id, status: { $in: BEFORE_COLLECTION } }));
  if (!request) return res.status(409).json({ error: "This request can no longer be assigned." });
  if (request.operatorId === String(operator._id)) return res.status(400).json({ error: "This operator is already assigned." });

  const done = await changeStatus(requests, { _id }, BEFORE_COLLECTION, STATUS.APPROVED, {
    operatorId: String(operator._id),
    collector: operator.name,
    collectorPhone: operator.phone || "",
    scheduledDate: "",
    scheduledSlot: "",
  });
  if (!done) return res.status(409).json({ error: "Request changed, please refresh." });
  const number = request.requestNumber;
  await notify(request.userId, `Request ${number} is approved. Operator: ${operator.name}.`, `/dashboard/requests/${_id}`);
  await notify(String(operator._id), `Request ${number} has been assigned to you.`, `/operator/requests/${_id}`);
  if (request.operatorId) await notify(request.operatorId, `Request ${number} was assigned to another operator.`, "/operator/requests");
  res.json({ ok: true });
});

router.patch("/:id/reject", async (req, res) => {
  const _id = toId(req.params.id);
  const reason = text(req.body?.reason, 500);
  if (!reason) return res.status(400).json({ error: "Enter a rejection reason." });
  const request = _id && (await requests.findOne({ _id }));
  const done = request && (await changeStatus(requests, { _id }, BEFORE_COLLECTION, STATUS.REJECTED, { rejectionReason: reason }));
  if (!done) return res.status(409).json({ error: "This request can no longer be rejected." });
  await notify(request.userId, `Request ${request.requestNumber} was rejected: ${reason}`, `/dashboard/requests/${_id}`);
  res.json({ ok: true });
});

router.patch("/:id/cancel", async (req, res) => {
  const _id = toId(req.params.id);
  const request = _id && (await requests.findOne({ _id }));
  const done = request && (await changeStatus(requests, { _id }, BEFORE_COLLECTION, STATUS.CANCELLED));
  if (!done) return res.status(409).json({ error: "This request can no longer be cancelled." });
  await notify(request.userId, `Request ${request.requestNumber} was cancelled by the admin.`, `/dashboard/requests/${_id}`);
  if (request.operatorId) await notify(request.operatorId, `Request ${request.requestNumber} was cancelled.`, "/operator/requests");
  res.json({ ok: true });
});

router.delete("/:id", async (req, res) => {
  const _id = toId(req.params.id);
  const request = _id && (await requests.findOne({ _id }));
  if (!request) return res.status(404).json({ error: "Request not found." });
  if (request.finalFee != null || request.paymentStatus === "PAID" || (await payments.findOne({ requestId: String(_id), status: "PAID" }))) {
    return res.status(409).json({ error: "Requests with collection or payment records cannot be deleted." });
  }
  await requests.deleteOne({ _id, finalFee: null });
  res.json({ ok: true });
});

module.exports = router;
