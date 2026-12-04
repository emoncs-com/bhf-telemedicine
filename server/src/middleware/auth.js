const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const { unauthorized, forbidden } = require('../utils/errors');

// Verifies the short-lived access token on every request and re-checks the account,
// so a suspended user loses access immediately instead of when the token expires.
async function requireAuth(req, _res, next) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(unauthorized());
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'], issuer: 'bhf' });
  } catch {
    return next(unauthorized('Session expired, please sign in again', 'token_invalid'));
  }
  const user = await User.findById(payload.sub);
  if (!user || user.status !== 'active') return next(unauthorized('Account not active', 'inactive'));
  req.user = { id: user._id.toString(), role: user.role, hospital: user.hospital?.toString(), doc: user };
  return next();
}

const requireRole = (...roles) => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (!roles.includes(req.user.role)) return next(forbidden());
  return next();
};

module.exports = { requireAuth, requireRole };
