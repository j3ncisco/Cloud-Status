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
    expect(result.providers).toHaveLength(10);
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

  test('past the TTL, answers at once with the last result and refreshes in the background', async () => {
    jest.useFakeTimers({ now: Date.now(), doNotFake: ['nextTick', 'setImmediate'] });
    const first = await poller.getStatus();
    jest.setSystemTime(Date.now() + poller.STATUS_TTL_MS + 1);

    let finish;
    fetchAll.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve; }));
    expect(await poller.getStatus()).toBe(first); // no waiting on the slow fetch
    expect(fetchAll).toHaveBeenCalledTimes(2);

    finish(OK_RAW);
    await new Promise((r) => setImmediate(r));
    expect(poller.getLastResult()).not.toBe(first);
    expect(await poller.getStatus()).toBe(poller.getLastResult());
    expect(fetchAll).toHaveBeenCalledTimes(2);
  });

  test('a background refresh is not started twice', async () => {
    jest.useFakeTimers({ now: Date.now(), doNotFake: ['nextTick', 'setImmediate'] });
    await poller.getStatus();
    jest.setSystemTime(Date.now() + poller.STATUS_TTL_MS + 1);
    fetchAll.mockImplementation(() => new Promise(() => {}));
    await poller.getStatus();
    await poller.getStatus();
    expect(fetchAll).toHaveBeenCalledTimes(2);
  });

  test('waits for a fresh check when the last result is too old', async () => {
    jest.useFakeTimers({ now: Date.now(), doNotFake: ['nextTick', 'setImmediate'] });
    const first = await poller.getStatus();
    jest.setSystemTime(Date.now() + poller.STALE_MAX_MS + 1);
    const second = await poller.getStatus();
    expect(fetchAll).toHaveBeenCalledTimes(2);
    expect(second).not.toBe(first);
  });

  test('keeps the last result if a refresh unexpectedly fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.useFakeTimers({ now: Date.now(), doNotFake: ['nextTick', 'setImmediate'] });
    const first = await poller.getStatus();
    jest.setSystemTime(Date.now() + poller.STALE_MAX_MS + 1);
    fetchAll.mockRejectedValueOnce(new Error('boom'));
    expect(await poller.getStatus()).toBe(first);
  });
});
