const Stripe = require("stripe");

let client;
// The secret key stays on the server. STRIPE_API_URL is only for pointing tests at a stand-in.
function stripe() {
  if (!client) {
    const url = process.env.STRIPE_API_URL && new URL(process.env.STRIPE_API_URL);
    client = new Stripe(process.env.STRIPE_SECRET_KEY, url ? { host: url.hostname, port: url.port, protocol: url.protocol.slice(0, -1) } : {});
  }
  return client;
}
const configured = () => Boolean(process.env.STRIPE_SECRET_KEY);

module.exports = { stripe, configured };
