'use strict';

jest.mock('../../src/poller', () => ({
  start: jest.fn().mockResolvedValue(undefined),
  poll: jest.fn().mockResolvedValue(undefined),
  getLastResult: jest.fn().mockReturnValue(null),
  getStatus: jest.fn().mockResolvedValue(null),
}));

jest.mock('../../src/db', () => ({ query: jest.fn(), on: jest.fn() }));
const db = require('../../src/db');

const request = require('supertest');
const app = require('../../src/app');
const config = require('../../src/config');

const TOKEN = 'test-admin-token-0123456789abcdef';
const original = { adminToken: config.adminToken, nodeEnv: config.nodeEnv };

// Every route that must need the token: [method, path, body].
const GUARDED = [
  ['get',    '/api/settings/emails'],
  ['post',   '/api/settings/emails', { address: 'ops@example.com' }],
  ['delete', '/api/settings/emails/uuid-1'],
  ['get',    '/api/settings/webhooks'],
  ['post',   '/api/settings/webhooks', { label: 'x', url: 'https://example.com/hook' }],
  ['patch',  '/api/settings/webhooks/uuid-2', { enabled: false }],
  ['delete', '/api/settings/webhooks/uuid-2'],
  ['post',   '/api/incidents/hide', { provider: 'aws', incidentId: 'i-1' }],
  ['post',   '/api/incidents/unhide', { provider: 'aws', incidentId: 'i-1' }],
  ['post',   '/api/push/subscribe', { endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' } }],
  ['delete', '/api/push/subscribe', { endpoint: 'https://push.example/1' }],
  ['get',    '/api/auth/check'],
];

function call([method, path, body], headers = {}) {
  let req = request(app)[method](path);
  for (const [k, v] of Object.entries(headers)) req = req.set(k, v);
  return body ? req.send(body) : req;
}

beforeEach(() => {
  jest.clearAllMocks();
  db.query.mockResolvedValue({ rows: [], rowCount: 1 });
  config.adminToken = TOKEN;
  config.nodeEnv = 'production';
});

afterAll(() => Object.assign(config, original));

describe('admin-only routes', () => {
  test.each(GUARDED)('%s %s rejects requests with no token', async (...route) => {
    const res = await call(route);
    expect(res.status).toBe(401);
    expect(db.query).not.toHaveBeenCalled();
  });

  test.each(GUARDED)('%s %s rejects a wrong token', async (...route) => {
    const res = await call(route, { Authorization: 'Bearer wrong-token' });
    expect(res.status).toBe(401);
    expect(db.query).not.toHaveBeenCalled();
  });

  test.each(GUARDED)('%s %s accepts the right token', async (...route) => {
    const res = await call(route, { Authorization: `Bearer ${TOKEN}` });
    expect(res.status).not.toBe(401);
    expect(res.status).not.toBe(503);
  });

  test('rejects a token sent without the Bearer prefix', async () => {
    const res = await call(GUARDED[0], { Authorization: TOKEN });
    expect(res.status).toBe(401);
  });

  test('fails closed in production when ADMIN_TOKEN is not set', async () => {
    config.adminToken = '';
    const res = await call(GUARDED[0], { Authorization: 'Bearer anything' });
    expect(res.status).toBe(503);
    expect(db.query).not.toHaveBeenCalled();
  });

  test('stays open outside production when ADMIN_TOKEN is not set', async () => {
    config.adminToken = '';
    config.nodeEnv = 'development';
    const res = await call(GUARDED[0]);
    expect(res.status).toBe(200);
  });
});

describe('public routes stay public', () => {
  test.each([
    '/api/history',
    '/api/push/vapid-public-key',
    '/healthz',
  ])('GET %s needs no token', async (path) => {
    db.query.mockResolvedValue({ rows: [{ total: '0' }] });
    const res = await request(app).get(path);
    expect(res.status).not.toBe(401);
  });
});
