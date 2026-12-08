'use strict';

jest.mock('../../src/poller', () => ({
  start: jest.fn().mockResolvedValue(undefined),
  poll: jest.fn().mockResolvedValue(undefined),
  getLastResult: jest.fn().mockReturnValue(null),
}));

jest.mock('../../src/db', () => ({ query: jest.fn(), on: jest.fn() }));
const db = require('../../src/db');

const request = require('supertest');
const app = require('../../src/app');

const MOCK_EMAIL = { id: 'uuid-1', address: 'ops@example.com', enabled: true, created_at: 1740000000000 };
const MOCK_WEBHOOK = { id: 'uuid-2', label: 'Slack', url: 'https://hooks.slack.com/abc', enabled: true, created_at: 1740000000000 };

beforeEach(() => jest.clearAllMocks());

// ── Email ─────────────────────────────────────────────────────────────────────

describe('GET /api/settings/emails', () => {
  test('returns list of email recipients', async () => {
    db.query.mockResolvedValue({ rows: [MOCK_EMAIL] });
    const res = await request(app).get('/api/settings/emails');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0].address).toBe('ops@example.com');
  });
});

describe('POST /api/settings/emails', () => {
  test('creates a new email recipient', async () => {
    db.query.mockResolvedValue({ rows: [MOCK_EMAIL] });
    const res = await request(app).post('/api/settings/emails').send({ address: 'ops@example.com' });
    expect(res.status).toBe(201);
    expect(res.body.address).toBe('ops@example.com');
  });

  test('rejects invalid email', async () => {
    const res = await request(app).post('/api/settings/emails').send({ address: 'not-an-email' });
    expect(res.status).toBe(400);
  });

  test('returns 409 on duplicate email', async () => {
    db.query.mockRejectedValue({ code: '23505' });
    const res = await request(app).post('/api/settings/emails').send({ address: 'ops@example.com' });
    expect(res.status).toBe(409);
  });
});

describe('DELETE /api/settings/emails/:id', () => {
  test('deletes existing email', async () => {
    db.query.mockResolvedValue({ rowCount: 1 });
    const res = await request(app).delete('/api/settings/emails/uuid-1');
    expect(res.status).toBe(204);
  });

  test('returns 404 when email not found', async () => {
    db.query.mockResolvedValue({ rowCount: 0 });
    const res = await request(app).delete('/api/settings/emails/nonexistent');
    expect(res.status).toBe(404);
  });
});

// ── Webhooks ──────────────────────────────────────────────────────────────────

describe('POST /api/settings/webhooks', () => {
  test('creates a new webhook', async () => {
    db.query.mockResolvedValue({ rows: [MOCK_WEBHOOK] });
    const res = await request(app).post('/api/settings/webhooks').send({ label: 'Slack', url: 'https://hooks.slack.com/abc' });
    expect(res.status).toBe(201);
  });

  test('rejects non-https webhook URL', async () => {
    const res = await request(app).post('/api/settings/webhooks').send({ label: 'Test', url: 'http://example.com/hook' });
    expect(res.status).toBe(400);
  });

  test('rejects missing fields', async () => {
    const res = await request(app).post('/api/settings/webhooks').send({ label: 'Missing URL' });
    expect(res.status).toBe(400);
  });
});

describe('PATCH /api/settings/webhooks/:id', () => {
  test('toggles enabled state', async () => {
    db.query.mockResolvedValue({ rows: [{ ...MOCK_WEBHOOK, enabled: false }], rowCount: 1 });
    const res = await request(app).patch('/api/settings/webhooks/uuid-2').send({ enabled: false });
    expect(res.status).toBe(200);
    expect(res.body.enabled).toBe(false);
  });

  test('rejects non-boolean enabled value', async () => {
    const res = await request(app).patch('/api/settings/webhooks/uuid-2').send({ enabled: 'yes' });
    expect(res.status).toBe(400);
  });
});
