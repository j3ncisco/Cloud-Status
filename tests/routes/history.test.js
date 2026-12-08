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
