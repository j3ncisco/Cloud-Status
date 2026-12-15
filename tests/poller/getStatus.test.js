'use strict';

jest.mock('node-cron', () => ({ schedule: jest.fn() }));
jest.mock('../../src/db', () => ({ query: jest.fn().mockResolvedValue({ rows: [] }), on: jest.fn() }));
jest.mock('../../src/notifications', () => ({ notify: jest.fn() }));
jest.mock('../../src/fetchers', () => ({ fetchAll: jest.fn() }));

const { fetchAll } = require('../../src/fetchers');

const OK_RAW = {
  aws:        { raw: { issues: [], regionMap: {} }, source: 'json', fetchedAt: Date.now() },
  gcp:        { raw: { active: [] }, fetchedAt: Date.now() },
  azure:      { raw: { active: [] }, fetchedAt: Date.now() },
  cloudflare: { raw: { components: [], incidents: [] }, fetchedAt: Date.now() },
};

let poller;
beforeEach(() => {
  jest.isolateModules(() => { poller = require('../../src/poller'); }); // fresh cache
  fetchAll.mockReset().mockResolvedValue(OK_RAW);
});
afterEach(() => jest.useRealTimers());

describe('getStatus', () => {
  test('fetches on demand when cache is empty', async () => {
    const result = await poller.getStatus();
    expect(fetchAll).toHaveBeenCalledTimes(1);
    expect(result.providers).toHaveLength(11);
    expect(poller.getLastResult()).toBe(result);
  });

  test('serves cached result within TTL', async () => {
    await poller.getStatus();
    await poller.getStatus();
    expect(fetchAll).toHaveBeenCalledTimes(1);
  });

  test('concurrent callers share one in-flight fetch', async () => {
    const [a, b, c] = await Promise.all([poller.getStatus(), poller.getStatus(), poller.getStatus()]);
    expect(fetchAll).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
    expect(b).toBe(c);
  });

  test('refetches once the cache is older than the TTL', async () => {
    jest.useFakeTimers({ now: Date.now(), doNotFake: ['nextTick', 'setImmediate'] });
    await poller.getStatus();
    jest.setSystemTime(Date.now() + poller.STATUS_TTL_MS + 1);
    await poller.getStatus();
    expect(fetchAll).toHaveBeenCalledTimes(2);
  });

  test('serves stale data if a refresh unexpectedly fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.useFakeTimers({ now: Date.now(), doNotFake: ['nextTick', 'setImmediate'] });
    const first = await poller.getStatus();
    jest.setSystemTime(Date.now() + poller.STATUS_TTL_MS + 1);
    fetchAll.mockRejectedValueOnce(new Error('boom'));
    expect(await poller.getStatus()).toBe(first);
  });
});
