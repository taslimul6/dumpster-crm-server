// Usage: npm run make-admin -- someone@example.com
require("dotenv").config({ quiet: true });
const { client, db } = require("../db");

(async () => {
  const email = process.argv[2]?.toLowerCase();
  if (!email) throw new Error("Pass the user's email address.");
  const result = await db.collection("user").updateOne({ email }, { $set: { role: "admin" } });
  console.log(result.matchedCount ? `${email} is now an admin. Log out and log in again.` : "No user with that email.");
})()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => client.close());
