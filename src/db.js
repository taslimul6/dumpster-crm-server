const { MongoClient } = require("mongodb");

const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
const db = client.db(process.env.MONGODB_DB || "dumpster");

module.exports = {
  client,
  db,
  requests: db.collection("pickupRequests"),
  reports: db.collection("dumpingReports"),
};
