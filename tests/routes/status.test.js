'use strict';

// Mock the poller so no real cron/fetch starts during tests
jest.mock('../../src/poller', () => ({
  start: jest.fn().mockResolvedValue(undefined),
  poll: jest.fn().mockResolvedValue(undefined),
  getLastResult: jest.fn(),
  getStatus: jest.fn(),
}));

// Mock the DB so no real connection is needed
jest.mock('../../src/db', () => ({
  query: jest.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
  on: jest.fn(),
}));

const request = require('supertest');
const app = require('../../src/app');
const { getStatus } = require('../../src/poller');

const MOCK_RESULT = {
  overall: { score: 1.0, status: 'operational', label: 'Operational', emoji: '😊' },
  providers: [
    { id: 'aws',        name: 'Amazon Web Services', status: 'operational', emoji: '😊', score: 1.0, regions: [], activeIncidents: [], lastChecked: Date.now() },
    { id: 'gcp',        name: 'Google Cloud',        status: 'operational', emoji: '😊', score: 1.0, regions: [], activeIncidents: [], lastChecked: Date.now() },
    { id: 'azure',      name: 'Microsoft Azure',     status: 'operational', emoji: '😊', score: 1.0, regions: [], activeIncidents: [], lastChecked: Date.now() },
    { id: 'cloudflare', name: 'Cloudflare',          status: 'operational', emoji: '😊', score: 1.0, regions: [], activeIncidents: [], lastChecked: Date.now() },
  ],
  polledAt: Date.now(),
};

beforeEach(() => {
  getStatus.mockResolvedValue(MOCK_RESULT);
});

describe('GET /api/status', () => {
  test('returns 200 with overall and providers array', async () => {
    const res = await request(app).get('/api/status');
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('overall');
    expect(res.body).toHaveProperty('providers');
    expect(Array.isArray(res.body.providers)).toBe(true);
    expect(res.body.providers).toHaveLength(4);
  });

  test('returns 503 when no data available yet', async () => {
    getStatus.mockResolvedValue(null);
    const res = await request(app).get('/api/status');
    expect(res.status).toBe(503);
  });
});

describe('GET /api/status/:provider', () => {
  test('returns single provider by id', async () => {
    const res = await request(app).get('/api/status/aws');
    expect(res.status).toBe(200);
    expect(res.body.id).toBe('aws');
  });

  test('returns 404 for unknown provider', async () => {
    const res = await request(app).get('/api/status/bogus');
    expect(res.status).toBe(404);
  });

  test('returns 503 when no data available yet', async () => {
    getStatus.mockResolvedValue(null);
    const res = await request(app).get('/api/status/aws');
    expect(res.status).toBe(503);
  });
});

describe('GET /healthz', () => {
  test('returns 200 with status ok', async () => {
    const res = await request(app).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(typeof res.body.uptime).toBe('number');
  });
});
