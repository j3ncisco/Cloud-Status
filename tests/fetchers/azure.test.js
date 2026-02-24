'use strict';

jest.mock('rss-parser', () =>
  jest.fn().mockImplementation(() => ({ parseURL: jest.fn() }))
);

const RSSParser = require('rss-parser');
const fetchAzureStatus = require('../../src/fetchers/azure');

function mockRSS(items) {
  RSSParser.mockImplementationOnce(() => ({
    parseURL: jest.fn().mockResolvedValue({ items }),
  }));
}

beforeEach(() => jest.clearAllMocks());

describe('fetchAzureStatus', () => {
  test('filters out [RESOLVED] items', async () => {
    mockRSS([
      { title: '[RESOLVED] Azure SQL - Performance issues', isoDate: '2026-02-17T10:00:00Z' },
      { title: 'Azure App Service - Connectivity', isoDate: '2026-02-18T09:00:00Z' },
    ]);
    const result = await fetchAzureStatus();
    expect(result.raw.active).toHaveLength(1);
    expect(result.raw.active[0].title).toContain('App Service');
  });

  test('filters out "- resolved" variant', async () => {
    mockRSS([
      { title: 'Azure Cosmos DB - resolved', isoDate: '2026-02-17T08:00:00Z' },
    ]);
    const result = await fetchAzureStatus();
    expect(result.raw.active).toHaveLength(0);
  });

  test('filters out RCA posts', async () => {
    mockRSS([
      { title: 'RCA - Azure Storage outage', isoDate: '2026-02-17T00:00:00Z' },
    ]);
    const result = await fetchAzureStatus();
    expect(result.raw.active).toHaveLength(0);
  });

  test('returns active incidents that are not resolved', async () => {
    mockRSS([
      { title: 'Azure Active Directory - Auth failures in West Europe', isoDate: '2026-02-18T08:00:00Z' },
    ]);
    const result = await fetchAzureStatus();
    expect(result.raw.active).toHaveLength(1);
  });

  test('returns error state when RSS parsing fails', async () => {
    RSSParser.mockImplementationOnce(() => ({
      parseURL: jest.fn().mockRejectedValue(new Error('Connection refused')),
    }));
    const result = await fetchAzureStatus();
    expect(result.raw).toBeNull();
    expect(result.error).toBeDefined();
  });
});
