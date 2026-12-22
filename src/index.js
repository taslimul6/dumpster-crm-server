require("dotenv").config({ quiet: true });

if (!process.env.MONGODB_URI) {
  console.error("MONGODB_URI is missing. Add it to server/.env");
  process.exit(1);
}

const express = require("express");
const cors = require("cors");
const { requireAuth, requireRole } = require("./auth");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:3000" }));
app.use("/api/payments/gateway", require("./routes/gateway")); // before the JSON parsers: the webhook needs the raw body
// Pickup requests may carry small photos.
app.use("/api/requests", express.json({ limit: "3mb" }));
app.use("/api/operator", express.json({ limit: "1mb" })); // collection proof photo
app.use("/api/admin", express.json({ limit: "1mb" })); // category images
app.use("/api/profile", express.json({ limit: "1mb" }));
app.use(express.json({ limit: "50kb" }));

app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.use("/api/stats", require("./routes/stats"));
app.use("/api/categories", require("./routes/categories"));
app.use("/api/areas", require("./routes/areas"));
app.use("/api/requests", requireAuth, requireRole("customer"), require("./routes/requests"));
app.use("/api/payments", requireAuth, requireRole("customer"), require("./routes/payments"));
app.use("/api/ai", requireAuth, requireRole("customer"), require("./routes/ai"));
app.use("/api/profile", requireAuth, require("./routes/profile"));
app.use("/api/notifications", requireAuth, require("./routes/notifications"));
app.use("/api/reports", requireAuth, requireRole("customer"), require("./routes/reports"));
app.use("/api/operator", requireAuth, requireRole("operator"), require("./routes/operator"));
app.use("/api/admin", requireAuth, requireRole("admin"), require("./routes/admin"));

app.use((req, res) => res.status(404).json({ error: "Not found." }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.expose ? err.message : err.status ? "Bad request." : "Server error." });
});

// Emails must stay unique even if two sign-ups arrive at the same moment.
const { db, requests, payments } = require("./db");
Promise.all([
  db.collection("user").createIndex({ email: 1 }, { unique: true }),
  requests.createIndex({ requestNumber: 1 }, { unique: true }),
  // Many attempts per request are kept, but only one can be PAID.
  payments.dropIndex("requestId_1").catch(() => {}).then(() => payments.createIndex(
    { requestId: 1 },
    { name: "one_paid_per_request", unique: true, partialFilterExpression: { status: "PAID" } },
  )),
  payments.createIndex({ transactionId: 1 }, { unique: true }),
]).catch((err) => console.error("Could not create indexes:", err.message));

app.listen(PORT, () => console.log(`Server listening on http://localhost:${PORT}`));
