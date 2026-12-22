const { MongoClient } = require("mongodb");

const client = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
const db = client.db(process.env.MONGODB_DB || "dumpster");

module.exports = {
  client,
  db,
  categories: db.collection("wasteCategories"),
  requests: db.collection("pickupRequests"),
  reports: db.collection("dumpingReports"),
  areas: db.collection("serviceAreas"),
  payments: db.collection("payments"),
  centers: db.collection("recyclingCenters"),
  notifications: db.collection("notifications"),
  users: db.collection("user"),
};
