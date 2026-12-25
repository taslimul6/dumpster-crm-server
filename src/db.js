// Mongoose connection and models. Better Auth (in the Next.js app) owns the user collection.
const mongoose = require("mongoose");
const { Schema } = mongoose;

// Mongoose does not retry a failed first connection, so each request makes sure there is one.
let pending;
function connect() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  pending ||= mongoose
    .connect(process.env.MONGODB_URI, { dbName: process.env.MONGODB_DB || "dumpster", serverSelectionTimeoutMS: 15000 })
    .finally(() => { pending = null; });
  return pending;
}
connect().catch((err) => console.error("Could not connect to MongoDB:", err.message));

const options = { versionKey: false, minimize: false };
const sub = (fields) => new Schema(fields, { _id: false });
// Reads return plain objects: routes only send or copy them.
const model = (name, schema, collection) => {
  schema.pre(/^find/, function () { this.lean(); });
  return mongoose.model(name, schema, collection);
};
const schema = (fields, extra) => new Schema(fields, { ...options, ...extra });

const category = schema({
  slug: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  description: String,
  pricePerKg: { type: Number, min: 0 },
  points: { type: Number, min: 0 },
  examples: [String],
  tip: String,
  image: String,
  active: Boolean,
  order: Number,
});

const request = schema({
  requestNumber: { type: String, required: true, unique: true },
  userId: { type: String, required: true },
  userName: String, userEmail: String, userPhone: String,
  address: String, area: String, areaId: String, phone: String,
  pickupDate: String, timeSlot: String, instructions: String,
  items: [sub({ category: String, name: String, estimatedKg: Number, unitPrice: Number, description: String, image: String, actualKg: Number })],
  categories: [String],
  estimatedKg: Number, estimatedFee: Number, finalFee: Number, actualKg: Number,
  status: { type: String, required: true },
  paymentStatus: String,
  operatorId: String, collector: String, collectorPhone: String,
  scheduledDate: String, scheduledSlot: String, collectedDate: String,
  collectionNotes: String, proofImage: String, rejectionReason: String,
  recycling: [sub({ category: String, name: String, actualKg: Number, recyclableKg: Number, nonRecyclableKg: Number, centerName: String, notes: String, status: String, processedAt: Date })],
  sorting: [sub({ category: String, recycledKg: Number, disposedKg: Number })],
  points: Number,
  history: [sub({ status: String, at: Date })],
  createdAt: Date,
});

const payment = schema({
  transactionId: { type: String, required: true, unique: true },
  requestId: { type: String, required: true },
  requestNumber: String, userId: String, amount: Number, method: String,
  status: String, sessionId: String, createdAt: Date, paidAt: Date,
});
// Many attempts per request are kept, but only one can be PAID.
payment.index({ requestId: 1 }, { name: "one_paid_per_request", unique: true, partialFilterExpression: { status: "PAID" } });
// A Stripe session can belong to only one transaction.
payment.index({ sessionId: 1 }, { unique: true, partialFilterExpression: { sessionId: { $type: "string" } } });

const user = schema({
  email: { type: String, unique: true },
  name: String, phone: String, role: String, image: String, active: Boolean,
}, { strict: false });

module.exports = {
  connect,
  client: { close: () => mongoose.disconnect() },
  db: mongoose.connection,
  ObjectId: mongoose.Types.ObjectId,
  categories: model("Category", category, "wasteCategories"),
  requests: model("PickupRequest", request, "pickupRequests"),
  reports: model("DumpingReport", schema({ userId: String, userName: String, location: String, description: String, status: String, createdAt: Date }), "dumpingReports"),
  areas: model("ServiceArea", schema({ name: { type: String, required: true }, city: String, description: String, active: Boolean }), "serviceAreas"),
  payments: model("Payment", payment, "payments"),
  centers: model("RecyclingCenter", schema({ name: { type: String, required: true }, active: Boolean }), "recyclingCenters"),
  notifications: model("Notification", schema({ userId: String, message: String, link: String, read: Boolean, createdAt: Date }), "notifications"),
  users: model("User", user, "user"),
};
