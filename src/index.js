require("dotenv").config({ quiet: true });

if (!process.env.MONGODB_URI) {
  console.error("MONGODB_URI is missing. Add it to server/.env");
  process.exit(1);
}

const express = require("express");
const cors = require("cors");
const { requireAuth, requireAdmin } = require("./auth");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:3000" }));
app.use(express.json({ limit: "50kb" }));

app.get("/api/health", (req, res) => res.json({ status: "ok" }));
app.use("/api/stats", require("./routes/stats"));
app.use("/api/requests", requireAuth, require("./routes/requests"));
app.use("/api/reports", requireAuth, require("./routes/reports"));
app.use("/api/admin", requireAuth, requireAdmin, require("./routes/admin"));

app.use((req, res) => res.status(404).json({ error: "Not found." }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.status ? "Bad request." : "Server error." });
});

app.listen(PORT, () => console.log(`Server listening on http://localhost:${PORT}`));
