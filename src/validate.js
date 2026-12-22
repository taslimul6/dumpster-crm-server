const { ObjectId } = require("mongodb");

const text = (value, max = 300) => (typeof value === "string" ? value.trim().slice(0, max) : "");
const toId = (value) => (ObjectId.isValid(value) ? new ObjectId(value) : null);

module.exports = { text, toId };
