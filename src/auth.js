const { createRemoteJWKSet, jwtVerify } = require("jose");

const AUTH_URL = process.env.AUTH_URL || "http://localhost:3000";
const jwks = createRemoteJWKSet(new URL(`${AUTH_URL}/api/auth/jwks`));

// Verifies the Better Auth JWT issued by the Next.js app.
async function requireAuth(req, res, next) {
  const token = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return res.status(401).json({ error: "Please log in." });
  try {
    const { payload } = await jwtVerify(token, jwks, { issuer: AUTH_URL, audience: AUTH_URL });
    req.user = { id: payload.sub, name: payload.name, email: payload.email, role: payload.role };
    next();
  } catch {
    res.status(401).json({ error: "Your session is invalid or has expired." });
  }
}

const requireRole = (role) => (req, res, next) => {
  if (req.user.role !== role) return res.status(403).json({ error: "You do not have access to this." });
  next();
};

module.exports = { requireAuth, requireRole };
