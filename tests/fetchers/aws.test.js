'use strict';

jest.mock('rss-parser', () =>
  jest.fn().mockImplementation(() => ({ parseURL: jest.fn() }))
);

const RSSParser = require('rss-parser');
const fetchAWSStatus = require('../../src/fetchers/aws');

const okFixture      = require('../fixtures/aws-ok.json');
const allClearFixture = require('../fixtures/aws-all-clear.json');

function mockFetchOK(data) {
  global.fetch.mockResolvedValue({
    ok: true,
    json: jest.fn().mockResolvedValue(data),
  });
}

function mockFetchFail(status = 503) {
  global.fetch.mockResolvedValue({ ok: false, status });
}

function mockRSS(items) {
  RSSParser.mockImplementationOnce(() => ({
    parseURL: jest.fn().mockResolvedValue({ items }),
  }));
}

beforeEach(() => jest.clearAllMocks());

describe('fetchAWSStatus — JSON endpoint', () => {
  test('returns degraded when JSON has status > 0 issues', async () => {
    mockFetchOK(okFixture);
    const result = await fetchAWSStatus();
    expect(result.source).toBe('json');
    expect(result.raw.issues.length).toBeGreaterThan(0);
    expect(result.raw.issues[0].status).toBe(1);
  });

  test('returns empty issues when all services operational', async () => {
    mockFetchOK(allClearFixture);
    const result = await fetchAWSStatus();
    expect(result.source).toBe('json');
    expect(result.raw.issues).toHaveLength(0);
  });

  test('includes fetchedAt timestamp', async () => {
    mockFetchOK(allClearFixture);
    const before = Date.now();
    const result = await fetchAWSStatus();
    expect(result.fetchedAt).toBeGreaterThanOrEqual(before);
  });
});

describe('fetchAWSStatus — RSS fallback', () => {
  test('falls back to RSS when JSON returns non-OK', async () => {
    mockFetchFail();
    mockRSS([
      { title: 'Service disruption: Amazon Lambda', isoDate: new Date().toISOString() },
    ]);
    const result = await fetchAWSStatus();
    expect(result.source).toBe('rss');
    expect(result.raw.issues).toHaveLength(1);
  });

  test('falls back to RSS when JSON fetch throws', async () => {
    global.fetch.mockRejectedValue(new Error('ECONNREFUSED'));
    mockRSS([
      { title: 'Service is operating normally: EC2', isoDate: new Date().toISOString() },
    ]);
    const result = await fetchAWSStatus();
    expect(result.source).toBe('rss');
    expect(result.raw.issues).toHaveLength(0); // "operating normally" is filtered out
  });

  test('RSS fallback ignores items older than 7 days', async () => {
    mockFetchFail();
    const oldDate = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString();
    mockRSS([
      { title: 'Service disruption: Old incident', isoDate: oldDate },
    ]);
    const result = await fetchAWSStatus();
    expect(result.raw.issues).toHaveLength(0);
  });
});

describe('fetchAWSStatus — total failure', () => {
  test('returns error state when both JSON and RSS fail', async () => {
    global.fetch.mockRejectedValue(new Error('ECONNREFUSED'));
    RSSParser.mockImplementationOnce(() => ({
      parseURL: jest.fn().mockRejectedValue(new Error('RSS error')),
    }));
    const result = await fetchAWSStatus();
    expect(result.source).toBe('error');
    expect(result.raw).toBeNull();
    expect(result.error).toBeDefined();
  });
});
