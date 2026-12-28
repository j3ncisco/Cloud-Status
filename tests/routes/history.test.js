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

const MOCK_INCIDENT = {
  id: 1,
  provider: 'aws',
  incident_id: 'inc-1',
  title: 'Lambda elevated error rates',
  status: 'degraded',
  affected_regions: ['us-east-1'],
  started_at: 1740000000000,
  resolved_at: null,
  last_updated_at: 1740001000000,
  url: null,
};

beforeEach(() => {
  db.query.mockResolvedValue({ rows: [{ total: '1' }], rowCount: 1 });
});

describe('GET /api/history', () => {
  test('returns 200 with incidents array and pagination info', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '2' }] })
      .mockResolvedValueOnce({ rows: [MOCK_INCIDENT, { ...MOCK_INCIDENT, id: 2 }] });

    const res = await request(app).get('/api/history');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('total');
    expect(res.body).toHaveProperty('page');
    expect(res.body).toHaveProperty('incidents');
    expect(Array.isArray(res.body.incidents)).toBe(true);
  });

  test('maps DB row to camelCase response shape', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '1' }] })
      .mockResolvedValueOnce({ rows: [MOCK_INCIDENT] });

    const res = await request(app).get('/api/history');
    const incident = res.body.incidents[0];
    expect(incident).toHaveProperty('incidentId');
    expect(incident).toHaveProperty('affectedRegions');
    expect(incident).toHaveProperty('startedAt');
    expect(incident).toHaveProperty('resolvedAt');
  });

  test('filters by provider when valid provider param given', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '0' }] })
      .mockResolvedValueOnce({ rows: [] });

    const res = await request(app).get('/api/history?provider=aws');
    expect(res.status).toBe(200);
    expect(res.body.incidents).toHaveLength(0);
  });

  test('ignores invalid provider param', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '1' }] })
      .mockResolvedValueOnce({ rows: [MOCK_INCIDENT] });

    const res = await request(app).get('/api/history?provider=invalid');
    expect(res.status).toBe(200); // does not error, just ignores the filter
  });

  test('paginates correctly', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '100' }] })
      .mockResolvedValueOnce({ rows: [] });

    const res = await request(app).get('/api/history?page=2&limit=10');
    expect(res.status).toBe(200);
    expect(res.body.page).toBe(2);
    expect(res.body.limit).toBe(10);
  });
});

describe('GET /api/history: resolved and active split', () => {
  const sqlOf = (n) => db.query.mock.calls[n][0];

  beforeEach(() => db.query.mockReset());

  test('state=resolved lists only resolved incidents, newest resolution first', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '1' }] })
      .mockResolvedValueOnce({ rows: [{ ...MOCK_INCIDENT, resolved_at: 1740002000000 }] });

    const res = await request(app).get('/api/history?state=resolved');
    expect(res.status).toBe(200);
    expect(sqlOf(0)).toMatch(/WHERE resolved_at IS NOT NULL/);
    expect(sqlOf(1)).toMatch(/WHERE resolved_at IS NOT NULL ORDER BY resolved_at DESC/);
  });

  test('state=active lists only open incidents', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '0' }] })
      .mockResolvedValueOnce({ rows: [] });

    await request(app).get('/api/history?state=active');
    expect(sqlOf(1)).toMatch(/WHERE resolved_at IS NULL ORDER BY started_at DESC/);
  });

  test('state combines with provider and status filters', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '0' }] })
      .mockResolvedValueOnce({ rows: [] });

    await request(app).get('/api/history?state=resolved&provider=ice&status=outage');
    expect(sqlOf(1)).toMatch(/WHERE provider = \$1 AND status\s+= \$2 AND resolved_at IS NOT NULL/);
    expect(db.query.mock.calls[1][1].slice(0, 2)).toEqual(['ice', 'outage']);
  });

  test('ignores an unknown state value', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '0' }] })
      .mockResolvedValueOnce({ rows: [] });

    await request(app).get('/api/history?state=__proto__');
    expect(sqlOf(1)).not.toMatch(/resolved_at IS/);
  });

  test('the hidden mark is reported for resolved incidents too', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '2' }] })
      .mockResolvedValueOnce({ rows: [
        { ...MOCK_INCIDENT, id: 1, resolved_at: 1740002000000, hidden_at: 1740001500000 },
        { ...MOCK_INCIDENT, id: 2, resolved_at: null, hidden_at: 1740001500000 },
      ] });

    const res = await request(app).get('/api/history');
    expect(res.body.incidents[0].hiddenAt).toBe(1740001500000);
    expect(res.body.incidents[1].hiddenAt).toBe(1740001500000);
  });

  test('?affects=me lists only incidents not marked hidden', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '0' }] })
      .mockResolvedValueOnce({ rows: [] });
    await request(app).get('/api/history?state=resolved&affects=me');
    expect(sqlOf(1)).toMatch(/hidden_at IS NULL/);
    expect(sqlOf(1)).toMatch(/resolved_at IS NOT NULL/);
  });
});

describe('GET /api/history: lastCheckedAt', () => {
  beforeEach(() => db.query.mockReset());

  test('reports when the daily check last saved a snapshot', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '0' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ last: '1797295940517' }] });

    const res = await request(app).get('/api/history?state=resolved');
    expect(res.status).toBe(200);
    expect(res.body.lastCheckedAt).toBe(1797295940517);
    expect(db.query.mock.calls[2][0]).toMatch(/MAX\(fetched_at\).*FROM snapshots/);
  });

  test('is null, and the request still succeeds, when that lookup fails', async () => {
    db.query
      .mockResolvedValueOnce({ rows: [{ total: '0' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce(new Error('boom'));

    const res = await request(app).get('/api/history?state=resolved');
    expect(res.status).toBe(200);
    expect(res.body.lastCheckedAt).toBeNull();
  });
});
