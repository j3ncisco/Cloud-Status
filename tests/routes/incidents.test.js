'use strict';

jest.mock('../../src/poller', () => ({
  start: jest.fn(),
  poll: jest.fn(),
  seedOpenIncidents: jest.fn(),
  getLastResult: jest.fn(),
  getStatus: jest.fn(),
}));
jest.mock('../../src/db', () => ({ query: jest.fn(), on: jest.fn() }));

const request = require('supertest');
const app = require('../../src/app');
const db = require('../../src/db');
const { getStatus } = require('../../src/poller');

const INCIDENT = { id: 'cf1', title: 'Paris errors', status: 'degraded', affectedRegions: [], startedAt: 1700000000000, url: 'https://x' };
const STATUS = {
  overall: {}, polledAt: Date.now(),
  providers: [
    { id: 'aws', status: 'operational', score: 1, activeIncidents: [] },
    { id: 'cloudflare', status: 'degraded', score: 0.5, activeIncidents: [INCIDENT] },
  ],
};

beforeEach(() => {
  db.query.mockReset();
  getStatus.mockResolvedValue(STATUS);
});

describe('POST /api/incidents/hide', () => {
  test('hides an active incident and stores its details for history', async () => {
    db.query.mockResolvedValue({ rowCount: 1 });
    const res = await request(app).post('/api/incidents/hide').send({ provider: 'cloudflare', incidentId: 'cf1' });
    expect(res.status).toBe(200);
    expect(res.body.hidden).toBe(true);
    const [sql, params] = db.query.mock.calls[0];
    expect(sql).toMatch(/ON CONFLICT\(provider, incident_id\) DO UPDATE SET hidden_at/);
    expect(params.slice(0, 4)).toEqual(['cloudflare', 'cf1', 'Paris errors', 'degraded']);
    expect(params[5]).toBe(1700000000000); // real start time preserved
  });

  test('reopens a stored row marked resolved, so the hide takes effect (regression: ICE Luxury Mortgage)', async () => {
    db.query.mockResolvedValue({ rowCount: 1 });
    const res = await request(app).post('/api/incidents/hide').send({ provider: 'cloudflare', incidentId: 'cf1' });
    expect(res.status).toBe(200);
    const [sql] = db.query.mock.calls[0];
    expect(sql).toMatch(/DO UPDATE SET hidden_at = EXCLUDED\.hidden_at, resolved_at = NULL/);
  });

  test('404 when the incident is not active', async () => {
    const res = await request(app).post('/api/incidents/hide').send({ provider: 'cloudflare', incidentId: 'nope' });
    expect(res.status).toBe(404);
    expect(db.query).not.toHaveBeenCalled();
  });

  test('400 on invalid input', async () => {
    const res = await request(app).post('/api/incidents/hide').send({ provider: 'bogus', incidentId: 'cf1' });
    expect(res.status).toBe(400);
  });

  test('hides an incident from a newer provider (regression: ICE returned 400)', async () => {
    const ice = { id: 'Encompass|DUO login error', title: 'DUO login error', status: 'degraded', affectedRegions: ['Encompass'], startedAt: 1700000000000, url: null };
    getStatus.mockResolvedValue({
      ...STATUS,
      providers: [...STATUS.providers, { id: 'ice', status: 'degraded', score: 0.5, activeIncidents: [ice] }],
    });
    db.query.mockResolvedValue({ rowCount: 1 });
    const res = await request(app).post('/api/incidents/hide').send({ provider: 'ice', incidentId: 'Encompass|DUO login error' });
    expect(res.status).toBe(200);
    expect(db.query.mock.calls[0][1][0]).toBe('ice');
  });
});

describe('POST /api/incidents/unhide', () => {
  test('clears the hidden flag', async () => {
    db.query.mockResolvedValue({ rowCount: 1 });
    const res = await request(app).post('/api/incidents/unhide').send({ provider: 'cloudflare', incidentId: 'cf1' });
    expect(res.status).toBe(200);
    expect(db.query.mock.calls[0][0]).toMatch(/SET hidden_at = NULL/);
  });

  test('404 when not hidden', async () => {
    db.query.mockResolvedValue({ rowCount: 0 });
    const res = await request(app).post('/api/incidents/unhide').send({ provider: 'cloudflare', incidentId: 'cf1' });
    expect(res.status).toBe(404);
  });
});

describe('GET /api/status excludes hidden incidents', () => {
  test('hidden incidents are removed from cards and the overall score', async () => {
    db.query.mockResolvedValue({ rows: [{ provider: 'cloudflare', incident_id: 'cf1', hidden_at: '5' }] });
    const res = await request(app).get('/api/status');
    expect(res.status).toBe(200);
    expect(res.body).not.toHaveProperty('global');
    expect(res.body.overall.status).toBe('operational');
    expect(res.body.hiddenCount).toBe(1);
    expect(res.body.providers[1]).toMatchObject({ status: 'operational', activeIncidents: [] });
  });

  test('still serves status when the DB is down (nothing treated as hidden)', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    db.query.mockRejectedValue(new Error('db down'));
    const res = await request(app).get('/api/status');
    expect(res.status).toBe(200);
    expect(res.body.hiddenCount).toBe(0);
    expect(res.body.providers[1].activeIncidents).toHaveLength(1);
  });
});
