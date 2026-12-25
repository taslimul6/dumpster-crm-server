const router = require("express").Router();
const { randomBytes } = require("crypto");
const { areas, categories, requests, users } = require("../db");
const { STATUS, CANCELLABLE, changeStatus } = require("../status");
const { text, toId, validImage, isDate, round: money } = require("../validate");
const { notify } = require("../notify");
const { upload } = require("../upload");

const SLOTS = ["morning", "afternoon", "evening"];

// Images are left out of lists to keep them small.
router.get("/", async (req, res) => {
  res.json(await requests.find({ userId: req.user.id }, { "items.image": 0, proofImage: 0 }).sort({ createdAt: -1 }));
});

router.get("/:id", async (req, res) => {
  const _id = toId(req.params.id);
  const found = _id && (await requests.findOne({ _id, userId: req.user.id }));
  if (!found) return res.status(404).json({ error: "Request not found." });
  res.json(found);
});

router.post("/", async (req, res) => {
  const body = req.body || {};
  const input = Array.isArray(body.items) ? body.items : [];
  const slugs = input.map((i) => i?.category).filter((s) => typeof s === "string");
  const active = new Map((await categories.find({ slug: { $in: slugs }, active: true })).map((c) => [c.slug, c]));

  const items = [];
  for (const item of input) {
    const category = active.get(item?.category);
    const estimatedKg = Number(item?.estimatedKg);
    const image = item?.image || "";
    if (!category || items.some((i) => i.category === category.slug)) {
      return res.status(400).json({ error: "Choose valid waste categories." });
    }
    if (!(estimatedKg > 0 && estimatedKg <= 10000)) {
      return res.status(400).json({ error: `Enter a weight for ${category.name} between 0 and 10,000 kg.` });
    }
    if (!validImage(image)) {
      return res.status(400).json({ error: "The image must be a small JPG, PNG or WebP file." });
    }
    // The price is copied from the database so later price changes do not affect this request.
    items.push({
      category: category.slug,
      name: category.name,
      estimatedKg,
      unitPrice: category.pricePerKg || 0,
      description: text(item.description, 300),
      image,
    });
  }
  if (!items.length) return res.status(400).json({ error: "Select at least one waste category." });

  const info = {
    address: text(body.address),
    area: text(body.area, 80),
    phone: text(body.phone, 30),
    pickupDate: text(body.pickupDate, 10),
    timeSlot: SLOTS.includes(body.timeSlot) ? body.timeSlot : "",
    instructions: text(body.instructions, 500),
  };
  if (!info.address || !info.phone || !info.timeSlot) {
    return res.status(400).json({ error: "Address, phone and time slot are required." });
  }
  if (!/^\+?[0-9\s-]{7,15}$/.test(info.phone)) {
    return res.status(400).json({ error: "Enter a valid phone number." });
  }
  const area = await areas.findOne({ name: info.area, active: true });
  if (!area) {
    return res.status(400).json({ error: "Choose an active service area." });
  }
  if (!isDate(info.pickupDate) || info.pickupDate < new Date().toISOString().slice(0, 10)) {
    return res.status(400).json({ error: "Choose a pickup date from today onwards." });
  }

  for (const item of items) item.image = await upload(item.image, "waste");

  const user = await users.findOne({ _id: toId(req.user.id) });
  const now = new Date();
  const record = {
    requestNumber: `SW-${now.toISOString().slice(0, 10).replaceAll("-", "")}-${randomBytes(3).toString("hex").toUpperCase()}`,
    userId: req.user.id,
    userName: req.user.name,
    userEmail: req.user.email,
    userPhone: user?.phone || info.phone,
    ...info,
    areaId: String(area._id),
    items,
    categories: items.map((i) => i.category),
    estimatedKg: money(items.reduce((sum, i) => sum + i.estimatedKg, 0)),
    estimatedFee: money(items.reduce((sum, i) => sum + i.estimatedKg * i.unitPrice, 0)),
    finalFee: null,
    status: STATUS.REQUESTED,
    paymentStatus: "UNPAID",
    collector: "",
    collectionNotes: "",
    recycling: [],
    sorting: [],
    points: 0,
    history: [{ status: STATUS.REQUESTED, at: now }],
    createdAt: now,
  };
  const { _id: insertedId } = await requests.create(record);
  for (const admin of await users.find({ role: "admin" })) {
    await notify(String(admin._id), `New collection request ${record.requestNumber} from ${record.userName}.`, `/admin/requests/${insertedId}`);
  }
  res.status(201).json({ _id: insertedId, requestNumber: record.requestNumber });
});

router.patch("/:id/cancel", async (req, res) => {
  const _id = toId(req.params.id);
  const done = _id && (await changeStatus(requests, { _id, userId: req.user.id }, CANCELLABLE, STATUS.CANCELLED));
  if (!done) return res.status(400).json({ error: "This request can no longer be cancelled." });
  res.json({ ok: true });
});

module.exports = router;
