const { notifications } = require("./db");

const notify = (userId, message, link) =>
  notifications.insertOne({ userId, message, link, read: false, createdAt: new Date() });

module.exports = { notify };
