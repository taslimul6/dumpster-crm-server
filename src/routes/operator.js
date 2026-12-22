const router = require("express").Router();
const { centers, categories, requests, users } = require("../db");
const { notify } = require("../notify");
const { upload } = require("../upload");
const { STATUS, changeStatus } = require("../status");
const { text, toId, validImage, isDate, round } = require("../validate");

const SLOTS = ["morning", "afternoon", "evening"];
const NO_IMAGES = { "items.image": 0, proofImage: 0 };

// A deactivated operator loses access at once, even while their token is still valid.
router.use(async (req, res, next) => {
  const user = await users.findOne({ _id: toId(req.user.id) });
  if (!user || user.active === false) return res.status(403).json({ error: "Your account is deactivated." });
  next();
});

// Every query below is limited to requests assigned to the signed-in operator.
const own = (req) => ({ _id: toId(req.params.id), operatorId: req.user.id });

async function tellCustomer(req, message) {
  const r = await requests.findOne(own(req), { projection: { userId: 1, requestNumber: 1 } });
  await notify(r.userId, `Request ${r.requestNumber}: ${message}`, `/dashboard/requests/${r._id}`);
}

router.get("/requests", async (req, res) => {
  res.json(await requests.find({ operatorId: req.user.id }, { projection: NO_IMAGES }).sort({ pickupDate: 1 }).limit(500).toArray());
});

router.get("/requests/:id", async (req, res) => {
  const found = await requests.findOne(own(req));
  if (!found) return res.status(404).json({ error: "Request not found." });
  res.json(found);
});

router.get("/centers", async (req, res) => {
  const list = await centers.find({ active: true }).sort({ name: 1 }).toArray();
  res.json(list.map((c) => ({ id: String(c._id), name: c.name })));
});

router.patch("/requests/:id/schedule", async (req, res) => {
  const date = text(req.body?.date, 10);
  const slot = req.body?.timeSlot;
  if (!isDate(date) || date < new Date().toISOString().slice(0, 10) || !SLOTS.includes(slot)) {
    return res.status(400).json({ error: "Choose a date from today onwards and a time slot." });
  }
  const done = await changeStatus(requests, own(req), [STATUS.APPROVED, STATUS.SCHEDULED], STATUS.SCHEDULED, {
    scheduledDate: date,
    scheduledSlot: slot,
  });
  if (!done) return res.status(400).json({ error: "This request cannot be scheduled." });
  await tellCustomer(req, `pickup scheduled for ${date}, ${slot}.`);
  res.json({ ok: true });
});

// Records actual weights. The fee is calculated here from the saved unit prices only.
router.patch("/requests/:id/collect", async (req, res) => {
  const request = await requests.findOne({ ...own(req), status: STATUS.SCHEDULED });
  if (!request) return res.status(400).json({ error: "Confirm the pickup schedule first." });

  const body = req.body || {};
  const items = [];
  for (const item of request.items) {
    const value = body.weights?.[item.category];
    const actualKg = Number(value);
    if (value === "" || value == null || !(actualKg >= 0 && actualKg <= 100000)) {
      return res.status(400).json({ error: `Enter the actual weight of ${item.name}.` });
    }
    items.push({ ...item, actualKg: round(actualKg) });
  }
  const collectedDate = text(body.collectedDate, 10);
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10); // allows for time zones
  if (!isDate(collectedDate) || collectedDate > tomorrow) {
    return res.status(400).json({ error: "Enter the collection date. It cannot be in the future." });
  }
  if (!validImage(body.proofImage)) return res.status(400).json({ error: "The proof must be a small JPG, PNG or WebP image." });

  const done = await changeStatus(requests, own(req), STATUS.SCHEDULED, STATUS.COLLECTED, {
    items,
    actualKg: round(items.reduce((sum, i) => sum + i.actualKg, 0)),
    finalFee: round(items.reduce((sum, i) => sum + i.actualKg * i.unitPrice, 0)),
    collectedDate,
    collectionNotes: text(body.notes, 500),
    proofImage: await upload(body.proofImage, "proofs"),
  });
  if (!done) return res.status(409).json({ error: "Request changed, please refresh." });
  await tellCustomer(req, "your waste has been collected.");
  res.json({ ok: true });
});

router.patch("/requests/:id/confirm-fee", async (req, res) => {
  const done = await changeStatus(requests, own(req), STATUS.COLLECTED, STATUS.AWAITING_PAYMENT);
  if (!done) return res.status(400).json({ error: "Record the collection first." });
  await tellCustomer(req, "the final fee is ready. Please pay now.");
  res.json({ ok: true });
});

router.patch("/requests/:id/recycling", async (req, res) => {
  const request = await requests.findOne({ ...own(req), status: STATUS.PAID });
  if (!request) return res.status(400).json({ error: "Recycling can be recorded after payment." });

  const body = req.body || {};
  const entry = request.recycling.find((r) => r.category === body.category);
  if (!entry) return res.status(400).json({ error: "Unknown category." });
  const recyclableKg = Number(body.recyclableKg);
  const nonRecyclableKg = Number(body.nonRecyclableKg);
  if (body.recyclableKg === "" || body.nonRecyclableKg === "" || !(recyclableKg >= 0 && nonRecyclableKg >= 0)) {
    return res.status(400).json({ error: "Enter both weights." });
  }
  if (Math.abs(recyclableKg + nonRecyclableKg - entry.actualKg) > 0.001) {
    return res.status(400).json({ error: `Recyclable plus non-recyclable must equal ${entry.actualKg} kg.` });
  }
  let center = null;
  if (body.centerId) {
    const _id = toId(body.centerId);
    center = _id && (await centers.findOne({ _id, active: true }));
    if (!center) return res.status(400).json({ error: "Choose an active recycling center." });
  }

  await requests.updateOne(
    { ...own(req), status: STATUS.PAID, "recycling.category": entry.category },
    {
      $set: {
        "recycling.$": {
          ...entry,
          recyclableKg,
          nonRecyclableKg,
          centerName: center?.name || "",
          notes: text(body.notes, 500),
          status: "PROCESSED",
          processedAt: new Date(),
        },
      },
    },
  );
  res.json({ ok: true });
});

router.patch("/requests/:id/complete", async (req, res) => {
  const request = await requests.findOne({ ...own(req), status: STATUS.PAID });
  if (!request || request.recycling.some((r) => r.status !== "PROCESSED")) {
    return res.status(400).json({ error: "Process every category first." });
  }
  const known = new Map((await categories.find().toArray()).map((c) => [c.slug, c.points || 0]));
  const done = await changeStatus(requests, own(req), STATUS.PAID, STATUS.COMPLETED, {
    sorting: request.recycling.map((r) => ({ category: r.category, recycledKg: r.recyclableKg, disposedKg: r.nonRecyclableKg })),
    points: Math.round(request.recycling.reduce((sum, r) => sum + r.recyclableKg * (known.get(r.category) || 0), 0)),
  });
  if (!done) return res.status(409).json({ error: "Request changed, please refresh." });
  await tellCustomer(req, "completed. Your recycling details are now available.");
  res.json({ ok: true });
});

module.exports = router;
