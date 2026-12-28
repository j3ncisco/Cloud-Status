'use strict';

// ice.js builds one rss-parser at load time, so every test shares this mock.
const mockParseURL = jest.fn();
jest.mock('rss-parser', () =>
  jest.fn().mockImplementation(() => ({ parseURL: mockParseURL }))
);

const fetchICE = require('../../src/fetchers/ice');

const HOUR = 60 * 60 * 1000;
const recent = () => new Date(Date.now() - HOUR).toUTCString();
const old = () => new Date(Date.now() - 100 * HOUR).toUTCString();

function summary(platforms) {
  return {
    majorBusinessUnits: [{
      uniqueId: 'mortgage-technology',
      segments: [{ name: 'Loan Manufacturing', platforms }],
      maintenanceAlerts: [],
    }],
  };
}

function platform(uniqueId, name, label) {
  return { uniqueId, name, systemStatus: label ? { severity: { label } } : null };
}

function mockSummary(platforms) {
  global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => summary(platforms) });
}

function mockFeeds(byId) {
  mockParseURL.mockImplementation(async (url) => ({ items: byId[url.split('/').pop()] || [] }));
}

beforeEach(() => jest.clearAllMocks());

describe('fetchICE: Informational Message platforms', () => {
  test('reports a real incident posted under an Informational Message', async () => {
    mockSummary([platform('encompass', 'Encompass', 'Informational Message')]);
    mockFeeds({
      encompass: [
        { title: 'Encompass', pubDate: recent() },
        { title: 'Encompass - HUD Service Outage', pubDate: recent(), contentSnippet: 'Get Agencies errors' },
      ],
    });

    const { raw } = await fetchICE();
    expect(raw.incidents).toHaveLength(1);
    expect(raw.incidents[0].title).toBe('Encompass - HUD Service Outage');
    expect(raw.incidents[0].severity).toBe('degraded');
  });

  test('ignores routine "New Programs Added" notices', async () => {
    mockSummary([platform('ice-product-and-pricing-engine', 'ICE Product and Pricing Engine', 'Informational Message')]);
    mockFeeds({
      'ice-product-and-pricing-engine': [
        { title: 'ICE Product and Pricing Engine', pubDate: recent() },
        { title: 'ICE Product and Pricing Engine - Acme - New Programs Added in ICE PPE', pubDate: recent() },
      ],
    });

    const { raw } = await fetchICE();
    expect(raw.incidents).toHaveLength(0);
  });

  test('ignores how-to tips posted under an Informational Message', async () => {
    mockSummary([platform('ice-product-and-pricing-engine', 'ICE Product and Pricing Engine', 'Informational Message')]);
    mockFeeds({
      'ice-product-and-pricing-engine': [
        { title: 'ICE Product and Pricing Engine', pubDate: recent() },
        {
          title: 'ICE Product and Pricing Engine - FHLB - How To Get Cash Spec Pricing For Your Bank',
          pubDate: recent(),
          contentSnippet: 'To get Cash Spec Pricing, you must enable the settings in the Update Investor set-up screen.',
        },
      ],
    });

    const { raw } = await fetchICE();
    expect(raw.incidents).toHaveLength(0);
  });

  test('still reports a Systems Affected item even when not worded like an incident', async () => {
    mockSummary([platform('encompass', 'Encompass', 'Systems Affected')]);
    mockFeeds({ encompass: [{ title: 'Encompass - Login notice', pubDate: recent() }] });

    const { raw } = await fetchICE();
    expect(raw.incidents).toHaveLength(1);
    expect(raw.incidents[0].title).toBe('Encompass - Login notice');
  });

  test('turns informational tips and routine notices into notices, not incidents', async () => {
    mockSummary([platform('ice-product-and-pricing-engine', 'ICE Product and Pricing Engine', 'Informational Message')]);
    mockFeeds({
      'ice-product-and-pricing-engine': [
        { title: 'ICE Product and Pricing Engine', pubDate: recent() },
        { title: 'ICE Product and Pricing Engine - FHLB - How To Get Cash Spec Pricing For Your Bank', pubDate: recent(), link: 'https://x/1' },
        { title: 'ICE Product and Pricing Engine - Acme - New Programs Added in ICE PPE', pubDate: recent() },
        { title: 'ICE Product and Pricing Engine - Old tip', pubDate: old() },
      ],
    });

    const { raw } = await fetchICE();
    expect(raw.incidents).toHaveLength(0);
    expect(raw.notices.map((n) => n.title)).toEqual([
      'ICE Product and Pricing Engine - FHLB - How To Get Cash Spec Pricing For Your Bank',
      'ICE Product and Pricing Engine - Acme - New Programs Added in ICE PPE',
    ]);
    expect(raw.notices[0]).toMatchObject({ url: 'https://x/1', services: ['ICE Product and Pricing Engine'] });
    // No link of its own: points at ICE's status page.
    expect(raw.notices[1].url).toBe('https://www.ice.com/status');
  });

  test('adds no placeholder incident when an informational feed is empty, old or fails', async () => {
    mockSummary([
      platform('a', 'A', 'Informational Message'),
      platform('b', 'B', 'Informational Message'),
    ]);
    mockParseURL.mockImplementation(async (url) => {
      if (url.endsWith('/a')) return { items: [{ title: 'A - Old outage', pubDate: old() }] };
      throw new Error('feed down');
    });

    const { raw } = await fetchICE();
    expect(raw.incidents).toHaveLength(0);
  });

  test('finds a days-old post that is still the current alert', async () => {
    const posted = new Date(Date.now() - 5 * 24 * HOUR).toUTCString();
    mockSummary([platform('ice-product-and-pricing-engine', 'ICE Product and Pricing Engine', 'Systems Affected')]);
    mockFeeds({
      'ice-product-and-pricing-engine': [
        { title: 'ICE Product and Pricing Engine', pubDate: posted, contentSnippet: 'ICE Product and Pricing Engine - Systems Affected' },
        { title: 'ICE Product and Pricing Engine - Luxury Mortgage 12/23/26', pubDate: posted, contentSnippet: 'Luxury Mortgage is currently unavailable for some clients.' },
        { title: 'ICE Product and Pricing Engine - Older post', pubDate: new Date(Date.now() - 9 * 24 * HOUR).toUTCString() },
      ],
    });

    const { raw } = await fetchICE();
    expect(raw.incidents).toHaveLength(1);
    expect(raw.incidents[0]).toMatchObject({
      title: 'ICE Product and Pricing Engine - Luxury Mortgage 12/23/26',
      detail: 'Luxury Mortgage is currently unavailable for some clients.',
    });
  });

  test('still adds a placeholder for Systems Affected when the feed fails', async () => {
    mockSummary([platform('encompass', 'Encompass', 'Systems Affected')]);
    mockParseURL.mockRejectedValue(new Error('feed down'));

    const { raw } = await fetchICE();
    expect(raw.incidents).toHaveLength(1);
    expect(raw.incidents[0].title).toBe('Encompass: Systems Affected');
  });

  test('ignores platforms with no status', async () => {
    mockSummary([platform('encompass', 'Encompass', null)]);
    const { raw } = await fetchICE();
    expect(raw.incidents).toHaveLength(0);
    expect(mockParseURL).not.toHaveBeenCalled();
  });
});
