'use strict';

const ConnectionParameters = require('pg/lib/connection-parameters');
const { connectionString, sslOption } = require('../../src/db/connection');

const NEON = 'postgres://neondb_owner:p%40ss%2Fw0rd@ep-cool-name-123.us-east-2.aws.neon.tech/neondb';

// What pg would actually use, after merging the URL with the ssl option.
function effectiveSsl(url, nodeEnv) {
  return new ConnectionParameters({
    connectionString: connectionString(url, nodeEnv),
    ssl: sslOption(nodeEnv),
  }).ssl;
}

function verifies(ssl) {
  return Boolean(ssl) && ssl.rejectUnauthorized !== false;
}

beforeAll(() => jest.spyOn(process, 'emitWarning').mockImplementation(() => {}));

describe('production database connection', () => {
  test.each([
    ['no sslmode', NEON],
    ['sslmode=require', `${NEON}?sslmode=require&channel_binding=require`],
    ['sslmode=no-verify', `${NEON}?sslmode=no-verify`],
    ['sslmode=disable', `${NEON}?sslmode=disable`],
    ['libpq-compatible require', `${NEON}?uselibpqcompat=true&sslmode=require`],
  ])('verifies the certificate with %s', (_label, url) => {
    expect(verifies(effectiveSsl(url, 'production'))).toBe(true);
    expect(new URL(connectionString(url, 'production')).searchParams.get('sslmode')).toBe('verify-full');
  });

  test('keeps credentials, host, database and other parameters intact', () => {
    const out = connectionString(`${NEON}?sslmode=require&channel_binding=require`, 'production');
    const p = new ConnectionParameters({ connectionString: out });
    expect(p.user).toBe('neondb_owner');
    expect(p.password).toBe('p@ss/w0rd');
    expect(p.host).toBe('ep-cool-name-123.us-east-2.aws.neon.tech');
    expect(p.database).toBe('neondb');
    expect(new URL(out).searchParams.get('channel_binding')).toBe('require');
  });

  test('rejects an unparseable DATABASE_URL instead of connecting insecurely', () => {
    expect(() => connectionString('not a url', 'production')).toThrow('DATABASE_URL is not a valid URL.');
  });
});

describe('outside production', () => {
  test('leaves the connection string untouched for local databases', () => {
    const local = 'postgres://me@localhost/cloudstatus';
    expect(connectionString(local, 'development')).toBe(local);
    expect(sslOption('development')).toBe(false);
  });

  test('handles an unset DATABASE_URL', () => {
    expect(connectionString('', 'production')).toBe('');
  });
});
