'use strict';

const fetchM365 = require('../../src/fetchers/m365');
const { normalise } = require('../../src/normaliser');

// The live "all clear" post, trimmed.
const CLEAR = {
  Id: '55b5ed48-149a-4fb9-b6d6-d0dafc3e59aa',
  AuthoredDateTime: '2026-12-14T17:36:23+00:00',
  LastUpdatedTime: '2026-12-15T17:28:00.2298821+00:00',
  Title: '',
  Message: '<div>This site is updated when service issues are preventing tenant administrators from accessing Service health&nbsp;in the Microsoft 365 admin center.</div>',
  Status: 'Available',
};

function mockJSON(body, ok = true) {
  global.fetch = jest.fn().mockResolvedValue({ ok, status: ok ? 200 : 503, json: async () => body });
}

async function m365For(body) {
  mockJSON(body);
  const fetched = await fetchM365();
  return normalise({ m365: fetched }).providers.find((p) => p.id === 'm365');
}

afterEach(() => { delete global.fetch; });

describe('Microsoft 365', () => {
  test('"Available" is operational with no incidents', async () => {
    const p = await m365For(CLEAR);
    expect(p).toMatchObject({ name: 'Microsoft 365', status: 'operational', activeIncidents: [] });
  });

  test('sits right after Microsoft Azure', () => {
    const ids = normalise({}).providers.map((p) => p.id);
    expect(ids.indexOf('m365')).toBe(ids.indexOf('azure') + 1);
  });

  test('a service degradation becomes a readable incident', async () => {
    const p = await m365For({
      ...CLEAR, Id: 'MO123456', Status: 'ServiceDegradation',
      Title: 'Users may be unable to access Exchange Online &amp; Teams',
      Message: '<p>We are investigating.</p>',
    });
    expect(p.status).toBe('degraded');
    expect(p.activeIncidents).toEqual([{
      id: 'MO123456',
      title: 'Users may be unable to access Exchange Online & Teams',
      status: 'degraded',
      affectedRegions: [],
      startedAt: Date.parse('2026-12-14T17:36:23+00:00'),
      updatedAt: Date.parse('2026-12-15T17:28:00.2298821+00:00'),
      url: 'https://status.cloud.microsoft/',
    }]);
  });

  test('an interruption is an outage, and the message stands in for a missing title', async () => {
    const p = await m365For({ ...CLEAR, Status: 'Service interruption', Message: '<div>Outlook and Teams are down for many users.</div>' });
    expect(p.status).toBe('outage');
    expect(p.activeIncidents[0].title).toBe('Outlook and Teams are down for many users.');
  });

  test('an unfamiliar status is shown as degraded, never hidden', async () => {
    const p = await m365For({ ...CLEAR, Status: 'SomethingNew', Title: 'Advisory' });
    expect(p.status).toBe('degraded');
    expect(p.activeIncidents).toHaveLength(1);
  });

  test('a long message is shortened', async () => {
    const p = await m365For({ ...CLEAR, Status: 'Investigating', Message: 'x'.repeat(400) });
    expect(p.activeIncidents[0].title).toHaveLength(158);
    expect(p.activeIncidents[0].title.endsWith('…')).toBe(true);
  });

  test('unknown when the feed fails or changes shape', async () => {
    mockJSON({}, false);
    expect(normalise({ m365: await fetchM365() }).providers.find((p) => p.id === 'm365').status).toBe('unknown');
    expect((await m365For({ hello: 'world' })).status).toBe('unknown');
  });
});
