const { users } = require("./db");
const { toId } = require("./validate");

const AUTH_URL = process.env.AUTH_URL || "http://localhost:3000";

// jose is an ES module, and Vercel's Node loader cannot require() it.
const verifier = import("jose").then(({ createRemoteJWKSet, jwtVerify }) => {
  const jwks = createRemoteJWKSet(new URL(`${AUTH_URL}/api/auth/jwks`));
  return (token, options) => jwtVerify(token, jwks, options);
});

// Verifies the Better Auth JWT (signature, algorithm, issuer, audience, expiry), then reads the
// user from the database, so a removed, deactivated or demoted account loses access at once.
async function requireAuth(req, res, next) {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return res.status(401).json({ error: "Please log in." });
  let payload;
  try {
    ({ payload } = await (await verifier)(token, {
      issuer: AUTH_URL,
      audience: AUTH_URL,
      algorithms: ["EdDSA"],
      requiredClaims: ["sub", "exp"],
    }));
  } catch {
    return res.status(401).json({ error: "Your session is invalid or has expired." });
  }
  const _id = toId(payload.sub);
  const user = _id && (await users.findOne({ _id }));
  if (!user) return res.status(401).json({ error: "This account no longer exists." });
  if (user.active === false) return res.status(403).json({ error: "Your account is deactivated." });
  req.user = { id: payload.sub, name: user.name, email: user.email, role: user.role };
  next();
}

const requireRole = (role) => (req, res, next) => {
  if (req.user.role !== role) return res.status(403).json({ error: "You do not have access to this." });
  next();
};

module.exports = { requireAuth, requireRole };
