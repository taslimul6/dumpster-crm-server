const { isValidObjectId, Types: { ObjectId } } = require("mongoose");

const text = (value, max = 300) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const toId = (value) => (isValidObjectId(value) && ObjectId.isValid(value) ? new ObjectId(value) : null);

const IMAGE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
// Small data-URL photos only; an empty value means no photo.
const validImage = (value) => !value || (typeof value === "string" && value.length <= 400_000 && IMAGE.test(value));
const isDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value);
const round = (value) => Math.round(value * 100) / 100;

module.exports = { text, toId, validImage, isDate, round };
