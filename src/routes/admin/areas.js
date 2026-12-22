const router = require("express").Router();
const { areas, requests } = require("../../db");
const { text, toId } = require("../../validate");

const parse = (body = {}) => ({
  name: text(body.name, 80),
  city: text(body.city, 80),
  description: text(body.description, 300),
  active: body.active === true,
});
const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const sameName = (name) => ({ name: { $regex: `^${escape(name)}$`, $options: "i" } });

router.get("/", async (req, res) => {
  res.json(await areas.find().sort({ name: 1 }).toArray());
});

router.post("/", async (req, res) => {
  const area = parse(req.body);
  if (!area.name || !area.city) return res.status(400).json({ error: "Area name and city are required." });
  if (await areas.findOne(sameName(area.name))) return res.status(409).json({ error: "This area already exists." });
  await areas.insertOne(area);
  res.status(201).json({ ok: true });
});

router.patch("/:id", async (req, res) => {
  const _id = toId(req.params.id);
  const area = parse(req.body);
  if (!area.name || !area.city) return res.status(400).json({ error: "Area name and city are required." });
  if (_id && (await areas.findOne({ ...sameName(area.name), _id: { $ne: _id } }))) {
    return res.status(409).json({ error: "This area already exists." });
  }
  const result = _id && (await areas.updateOne({ _id }, { $set: area }));
  if (!result?.matchedCount) return res.status(404).json({ error: "Area not found." });
  res.json({ ok: true });
});

router.delete("/:id", async (req, res) => {
  const _id = toId(req.params.id);
  const area = _id && (await areas.findOne({ _id }));
  if (!area) return res.status(404).json({ error: "Area not found." });
  if (await requests.findOne({ $or: [{ areaId: String(_id) }, { area: area.name }] })) {
    return res.status(409).json({ error: "This area is used in requests. Deactivate it instead." });
  }
  await areas.deleteOne({ _id });
  res.json({ message: "Area deleted." });
});

module.exports = router;
