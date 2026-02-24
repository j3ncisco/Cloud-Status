'use strict';

const fetchGCPStatus = require('../../src/fetchers/gcp');
const fixture = require('../fixtures/gcp-ok.json');

function mockFetchOK(data) {
  global.fetch.mockResolvedValue({ ok: true, json: jest.fn().mockResolvedValue(data) });
}

beforeEach(() => jest.clearAllMocks());

describe('fetchGCPStatus', () => {
  test('returns only active (no end date) incidents', async () => {
    mockFetchOK(fixture);
    const result = await fetchGCPStatus();
    expect(result.raw.active).toHaveLength(1);
    expect(result.raw.active[0].id).toBe('inc-001');
  });

  test('returns empty active array when all incidents are resolved', async () => {
    mockFetchOK([{ id: 'x', begin: '2026-01-01', end: '2026-01-02' }]);
    const result = await fetchGCPStatus();
    expect(result.raw.active).toHaveLength(0);
  });

  test('returns error state on non-OK HTTP response', async () => {
    global.fetch.mockResolvedValue({ ok: false, status: 500 });
    const result = await fetchGCPStatus();
    expect(result.raw).toBeNull();
    expect(result.error).toBeDefined();
  });

  test('returns error state on network failure', async () => {
    global.fetch.mockRejectedValue(new Error('Timeout'));
    const result = await fetchGCPStatus();
    expect(result.raw).toBeNull();
    expect(result.error).toMatch(/Timeout/);
  });

  test('includes fetchedAt timestamp', async () => {
    mockFetchOK([]);
    const before = Date.now();
    const result = await fetchGCPStatus();
    expect(result.fetchedAt).toBeGreaterThanOrEqual(before);
  });
});
