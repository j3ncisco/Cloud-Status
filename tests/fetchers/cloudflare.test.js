'use strict';

const fetchCloudflareStatus = require('../../src/fetchers/cloudflare');
const fixture = require('../fixtures/cloudflare-ok.json');

function mockFetchOK(data) {
  global.fetch.mockResolvedValue({ ok: true, json: jest.fn().mockResolvedValue(data) });
}

beforeEach(() => jest.clearAllMocks());

describe('fetchCloudflareStatus', () => {
  test('maps component groups and statuses correctly', async () => {
    mockFetchOK(fixture);
    const result = await fetchCloudflareStatus();
    expect(result.raw.components).toHaveLength(3);
    const degraded = result.raw.components.find((c) => c.name === 'CDN - North America');
    expect(degraded.status).toBe('degraded');
    const ok = result.raw.components.find((c) => c.name === 'CDN - Europe');
    expect(ok.status).toBe('operational');
  });

  test('includes group name from component_groups', async () => {
    mockFetchOK(fixture);
    const result = await fetchCloudflareStatus();
    const c = result.raw.components.find((c) => c.name === 'CDN - North America');
    expect(c.group).toBe('Cloudflare CDN');
  });

  test('filters out resolved incidents', async () => {
    const data = {
      ...fixture,
      incidents: [
        { id: 'resolved-1', name: 'Old incident', status: 'resolved', created_at: '2026-02-17T00:00:00Z' },
      ],
    };
    mockFetchOK(data);
    const result = await fetchCloudflareStatus();
    expect(result.raw.incidents).toHaveLength(0);
  });

  test('returns error state on fetch failure', async () => {
    global.fetch.mockRejectedValue(new Error('ECONNREFUSED'));
    const result = await fetchCloudflareStatus();
    expect(result.raw).toBeNull();
    expect(result.error).toBeDefined();
  });

  test('returns error state on non-OK response', async () => {
    global.fetch.mockResolvedValue({ ok: false, status: 503 });
    const result = await fetchCloudflareStatus();
    expect(result.raw).toBeNull();
  });
});
