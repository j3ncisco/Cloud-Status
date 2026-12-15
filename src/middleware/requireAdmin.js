'use strict';

// Guards routes that read or change settings. Callers send
//   Authorization: Bearer <ADMIN_TOKEN>
// Production fails closed: with no ADMIN_TOKEN set, guarded routes answer 503
// rather than opening up. Outside production an unset token leaves them open
// for local development.

const crypto = require('crypto');
const config = require('../config');

// Hash both sides so the comparison is constant-time whatever their lengths.
function digest(value) {
  return crypto.createHash('sha256').update(String(value)).digest();
}

function tokenMatches(given, expected) {
  return crypto.timingSafeEqual(digest(given), digest(expected));
}

function requireAdmin(req, res, next) {
  const expected = config.adminToken;

  if (!expected) {
    if (config.nodeEnv === 'production') {
      return res.status(503).json({ error: 'ADMIN_TOKEN is not configured.' });
    }
    return next();
  }

  const header = req.headers.authorization || '';
  const match = /^Bearer\s+(.+)$/i.exec(header);
  if (!match || !tokenMatches(match[1].trim(), expected)) {
    res.set('WWW-Authenticate', 'Bearer');
    return res.status(401).json({ error: 'Sign in to make changes.' });
  }
  return next();
}

module.exports = requireAdmin;
