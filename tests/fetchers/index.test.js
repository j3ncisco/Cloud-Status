'use strict';

jest.mock('../../src/fetchers/aws', () => jest.fn(async () => ({ raw: {} })));
jest.mock('../../src/fetchers/gcp', () => jest.fn(async () => ({ raw: {} })));
jest.mock('../../src/fetchers/azure', () => jest.fn(async () => ({ raw: {} })));
jest.mock('../../src/fetchers/m365', () => jest.fn(async () => ({ raw: {} })));
jest.mock('../../src/fetchers/cloudflare', () => jest.fn(async () => ({ raw: {} })));
jest.mock('../../src/fetchers/cotality', () => jest.fn(async () => ({ raw: {} })));
jest.mock('../../src/fetchers/ice', () => jest.fn(async () => ({ raw: {} })));
jest.mock('../../src/fetchers/statuspage', () => jest.fn(async (url) => ({ raw: { url } })));

const fetchStatuspage = require('../../src/fetchers/statuspage');
const { fetchAll } = require('../../src/fetchers');
const { PROVIDER_IDS } = require('../../src/normaliser');

test('every provider is fetched, Xactus once', async () => {
  const out = await fetchAll();
  expect(Object.keys(out).sort()).toEqual([...PROVIDER_IDS].sort());
  expect(fetchStatuspage.mock.calls.filter(([u]) => u === 'https://status.xactus.com')).toHaveLength(1);
  expect(out.xactus.raw.url).toBe('https://status.xactus.com');
});

test('one failing provider does not stop the others', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  fetchStatuspage.mockImplementation(async (url) => {
    if (url.includes('snapdocs')) throw new Error('boom');
    return { raw: { url } };
  });
  const out = await fetchAll();
  expect(Object.values(out).filter((r) => r.raw === null && r.error === 'boom')).toHaveLength(1);
  expect(out.snapdocs).toMatchObject({ raw: null, error: 'boom' });
  expect(Object.keys(out)).toHaveLength(PROVIDER_IDS.length);
  fetchStatuspage.mockImplementation(async (url) => ({ raw: { url } }));
  console.warn.mockRestore();
});

describe('retry', () => {
  const fetchCotality = require('../../src/fetchers/cotality');
  const { RETRY } = require('../../src/fetchers');
  let warn;
  beforeEach(() => {
    warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    RETRY.delayMs = 5;
  });
  afterEach(() => { warn.mockRestore(); fetchCotality.mockReset().mockResolvedValue({ raw: {} }); });

  test('a failed fetch is tried once more and the second result is used', async () => {
    fetchCotality.mockReset()
      .mockResolvedValueOnce({ raw: null, error: 'socket hang up' })
      .mockResolvedValueOnce({ raw: { ok: true } });
    const out = await fetchAll();
    expect(out.cotality.raw).toEqual({ ok: true });
    expect(fetchCotality).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/cotality failed once \(socket hang up\); retry succeeded/));
  });

  test('a provider that fails twice stays failed and is logged', async () => {
    fetchCotality.mockReset().mockResolvedValue({ raw: null, error: 'HTTP 503' });
    const out = await fetchAll();
    expect(out.cotality).toMatchObject({ raw: null, error: 'HTTP 503' });
    expect(fetchCotality).toHaveBeenCalledTimes(2);
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/cotality failed twice/));
  });

  test('a thrown error counts as a failure and is retried', async () => {
    fetchCotality.mockReset().mockRejectedValueOnce(new Error('boom')).mockResolvedValueOnce({ raw: { ok: 1 } });
    expect((await fetchAll()).cotality.raw).toEqual({ ok: 1 });
  });

  test('a slow failure (timeout) is not retried', async () => {
    const realNow = Date.now;
    let t = 0;
    Date.now = () => (t += 5000); // each call is 5s later: the first try "took" 5s+
    try {
      RETRY.skipIfSlowerThanMs = 4000;
      fetchCotality.mockReset().mockResolvedValue({ raw: null, error: 'The operation was aborted due to timeout' });
      await fetchAll();
      expect(fetchCotality).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/cotality failed after \d+ms, not retried/));
    } finally {
      Date.now = realNow;
      RETRY.skipIfSlowerThanMs = 8000;
    }
  });

  test('successful fetches are not retried', async () => {
    fetchCotality.mockReset().mockResolvedValue({ raw: { ok: true } });
    await fetchAll();
    expect(fetchCotality).toHaveBeenCalledTimes(1);
  });
});
