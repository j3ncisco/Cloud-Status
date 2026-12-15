'use strict';

// Database connection settings.
//
// In production the server's certificate and hostname are always verified.
// pg lets sslmode in the connection string override the `ssl` option, so a
// string with no sslmode, sslmode=no-verify, or (from pg v9) sslmode=require
// would weaken or skip the check. Production therefore forces
// sslmode=verify-full, whatever the configured string says.

const FORCED_SSLMODE = 'verify-full';

function connectionString(url, nodeEnv) {
  if (nodeEnv !== 'production' || !url) return url;
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error('DATABASE_URL is not a valid URL.');
  }
  parsed.searchParams.set('sslmode', FORCED_SSLMODE);
  parsed.searchParams.delete('uselibpqcompat');
  return parsed.toString();
}

function sslOption(nodeEnv) {
  return nodeEnv === 'production' ? { rejectUnauthorized: true } : false;
}

module.exports = { connectionString, sslOption, FORCED_SSLMODE };
