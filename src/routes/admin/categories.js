const router = require("express").Router();
const { categories, requests } = require("../../db");
const { upload } = require("../../upload");
const { text, toId, validImage } = require("../../validate");

// Reads the form. Returns an error message or the fields to save.
function parse(body = {}) {
  const fields = {
    name: text(body.name, 60),
    description: text(body.description, 300),
    pricePerKg: Number(body.pricePerKg),
    points: Number(body.points || 0),
    examples: text(body.examples, 500).split(",").map((e) => e.trim()).filter(Boolean),
    active: body.active === true,
  };
  if (!fields.name || !fields.description) return { error: "Name and description are required." };
  if (body.pricePerKg === "" || !(fields.pricePerKg >= 0 && fields.pricePerKg <= 100000)) return { error: "Enter a valid price per kg." };
  if (!(fields.points >= 0 && fields.points <= 1000)) return { error: "Enter valid reward points." };
  if (body.image) {
    if (!validImage(body.image)) return { error: "The image must be a small JPG, PNG or WebP file." };
    fields.image = body.image;
  }
  return { fields };
}

router.get("/", async (req, res) => {
  res.json(await categories.find().sort({ order: 1, name: 1 }));
});

router.post("/", async (req, res) => {
  const { fields, error } = parse(req.body);
  if (error) return res.status(400).json({ error });
  if (!fields.image) return res.status(400).json({ error: "Choose a category image." });
  const slug = fields.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!slug) return res.status(400).json({ error: "Use letters or numbers in the name." });
  if (await categories.findOne({ slug })) return res.status(409).json({ error: "A category with this name already exists." });
  fields.image = await upload(fields.image, "categories");
  await categories.create({ ...fields, slug, tip: "", order: await categories.countDocuments() });
  res.status(201).json({ ok: true });
});

router.patch("/:id", async (req, res) => {
  const _id = toId(req.params.id);
  const { fields, error } = parse(req.body);
  if (error) return res.status(400).json({ error });
  const escaped = fields.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (_id && (await categories.findOne({ name: { $regex: `^${escaped}$`, $options: "i" }, _id: { $ne: _id } }))) {
    return res.status(409).json({ error: "A category with this name already exists." });
  }
  if (fields.image) fields.image = await upload(fields.image, "categories");
  const result = _id && (await categories.updateOne({ _id }, { $set: fields }));
  if (!result?.matchedCount) return res.status(404).json({ error: "Category not found." });
  res.json({ ok: true });
});

// Categories that appear in requests are only deactivated; saved request details stay as they were.
router.delete("/:id", async (req, res) => {
  const _id = toId(req.params.id);
  const category = _id && (await categories.findOne({ _id }));
  if (!category) return res.status(404).json({ error: "Category not found." });
  if (await requests.findOne({ categories: category.slug })) {
    await categories.updateOne({ _id }, { $set: { active: false } });
    return res.json({ message: "This category is used in requests, so it was deactivated instead." });
  }
  await categories.deleteOne({ _id });
  res.json({ message: "Category deleted." });
});

module.exports = router;
