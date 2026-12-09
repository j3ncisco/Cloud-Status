'use strict';

jest.mock('../../src/poller', () => ({
  start: jest.fn(),
  poll: jest.fn().mockResolvedValue(undefined),
  seedOpenIncidents: jest.fn().mockResolvedValue(true),
  getLastResult: jest.fn(),
  getStatus: jest.fn(),
}));
jest.mock('../../src/db', () => ({ query: jest.fn().mockResolvedValue({ rows: [] }), on: jest.fn() }));

const request = require('supertest');
const app = require('../../src/app');
const config = require('../../src/config');
const { poll, seedOpenIncidents } = require('../../src/poller');

const original = { cronSecret: config.cronSecret, nodeEnv: config.nodeEnv };
afterEach(() => Object.assign(config, original));
beforeEach(() => {
  poll.mockClear();
  seedOpenIncidents.mockReset().mockResolvedValue(true);
});

describe('/api/cron/poll', () => {
  test('GET with correct bearer secret seeds then polls (Vercel Cron uses GET)', async () => {
    config.cronSecret = 's3cret';
    const res = await request(app).get('/api/cron/poll').set('Authorization', 'Bearer s3cret');
    expect(res.status).toBe(200);
    expect(seedOpenIncidents).toHaveBeenCalled();
    expect(poll).toHaveBeenCalledTimes(1);
  });

  test('POST still works for manual triggering', async () => {
    config.cronSecret = 's3cret';
    const res = await request(app).post('/api/cron/poll').set('Authorization', 'Bearer s3cret');
    expect(res.status).toBe(200);
  });

  test('wrong secret is rejected', async () => {
    config.cronSecret = 's3cret';
    const res = await request(app).get('/api/cron/poll').set('Authorization', 'Bearer nope');
    expect(res.status).toBe(401);
    expect(poll).not.toHaveBeenCalled();
  });

  test('production without CRON_SECRET fails closed', async () => {
    config.cronSecret = '';
    config.nodeEnv = 'production';
    const res = await request(app).get('/api/cron/poll');
    expect(res.status).toBe(503);
    expect(poll).not.toHaveBeenCalled();
  });

  test('skips poll when DB is unavailable to avoid duplicate NEW alerts', async () => {
    config.cronSecret = 's3cret';
    seedOpenIncidents.mockResolvedValue(false);
    const res = await request(app).get('/api/cron/poll').set('Authorization', 'Bearer s3cret');
    expect(res.status).toBe(503);
    expect(poll).not.toHaveBeenCalled();
  });
});
