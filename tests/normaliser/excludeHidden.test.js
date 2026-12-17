'use strict';

const { excludeHidden, incidentKey } = require('../../src/normaliser');

const inc = (id, status = 'degraded') => ({ id, title: `Incident ${id}`, status, affectedRegions: [], startedAt: 1, url: null });
const prov = (id, status, activeIncidents = []) => ({
  id, name: id, status, emoji: '', score: { operational: 1, degraded: 0.5, outage: 0, unknown: 0.5 }[status],
  regions: [], activeIncidents, lastChecked: 1,
});

const RESULT = {
  overall: null,
  polledAt: 123,
  providers: [
    prov('aws', 'operational'),
    prov('gcp', 'operational'),
    prov('azure', 'operational'),
    prov('cloudflare', 'degraded', [inc('a'), inc('b')]),
  ],
};

describe('excludeHidden', () => {
  test('with nothing hidden, matches provider-reported health', () => {
    const r = excludeHidden(RESULT);
    expect(r.overall).toMatchObject({ status: 'degraded', score: 0.88 });
    expect(r.hiddenCount).toBe(0);
    expect(r.providers[3].activeIncidents).toHaveLength(2);
    expect(r).not.toHaveProperty('global');
  });

  test('hidden incidents are removed; provider stays degraded while others remain', () => {
    const r = excludeHidden(RESULT, new Map([[incidentKey('cloudflare', 'a'), 999]]));
    const cf = r.providers.find((p) => p.id === 'cloudflare');
    expect(cf.activeIncidents.map((i) => i.id)).toEqual(['b']);
    expect(cf.status).toBe('degraded');
    expect(r.hiddenCount).toBe(1);
  });

  test('hiding all incidents makes the provider and overall operational', () => {
    const hidden = new Map([[incidentKey('cloudflare', 'a'), 1], [incidentKey('cloudflare', 'b'), 2]]);
    const r = excludeHidden(RESULT, hidden);
    const cf = r.providers.find((p) => p.id === 'cloudflare');
    expect(cf).toMatchObject({ status: 'operational', score: 1, emoji: '😊', activeIncidents: [] });
    expect(r.overall).toMatchObject({ status: 'operational', score: 1, label: 'Operational' });
  });

  test('provider status becomes the worst remaining incident', () => {
    const res = { ...RESULT, providers: [prov('aws', 'outage', [inc('x', 'outage'), inc('y', 'degraded')])] };
    const r = excludeHidden(res, new Map([[incidentKey('aws', 'x'), 1]]));
    expect(r.providers[0].status).toBe('degraded');
  });

  test('unknown providers stay unknown', () => {
    const res = { ...RESULT, providers: [prov('aws', 'unknown', [inc('x')])] };
    const r = excludeHidden(res, new Map([[incidentKey('aws', 'x'), 1]]));
    expect(r.providers[0].status).toBe('unknown');
  });

  test('does not mutate the cached input', () => {
    const snapshot = JSON.stringify(RESULT);
    excludeHidden(RESULT, new Map([[incidentKey('cloudflare', 'a'), 1]]));
    expect(JSON.stringify(RESULT)).toBe(snapshot);
  });

  test('lists the hidden active incidents with their provider and hide time', () => {
    const r = excludeHidden(RESULT, new Map([[incidentKey('cloudflare', 'a'), 999]]));
    expect(r.hiddenIncidents).toEqual([
      expect.objectContaining({ id: 'a', provider: 'cloudflare', providerName: 'cloudflare', hiddenAt: 999 }),
    ]);
  });

  test('hiddenIncidents is empty when nothing is hidden', () => {
    expect(excludeHidden(RESULT).hiddenIncidents).toEqual([]);
  });
});

describe('excludeHidden: incidents with no vendor update in 10 days', () => {
  const NOW = Date.UTC(2026, 11, 17);
  const DAY = 24 * 60 * 60 * 1000;
  const withUpdate = (id, daysAgo) => ({ ...inc(id), updatedAt: NOW - daysAgo * DAY });
  const result = (incidents) => ({
    overall: null,
    polledAt: 1,
    providers: [prov('aws', 'operational'), prov('cloudflare', 'degraded', incidents)],
  });

  test('a stale incident stays listed, labelled, but is not counted', () => {
    const r = excludeHidden(result([withUpdate('old', 36)]), new Map(), NOW);
    const cf = r.providers.find((p) => p.id === 'cloudflare');
    expect(cf.activeIncidents).toHaveLength(1);
    expect(cf.activeIncidents[0]).toMatchObject({ stale: true, daysSinceUpdate: 36 });
    expect(cf.status).toBe('operational');
    expect(r.overall).toMatchObject({ status: 'operational', score: 1 });
    expect(r.staleCount).toBe(1);
  });

  test('an incident updated within 10 days still counts', () => {
    const r = excludeHidden(result([withUpdate('fresh', 9), withUpdate('old', 36)]), new Map(), NOW);
    const cf = r.providers.find((p) => p.id === 'cloudflare');
    expect(cf.status).toBe('degraded');
    expect(cf.activeIncidents.find((i) => i.id === 'fresh').stale).toBeUndefined();
    expect(r.staleCount).toBe(1);
  });

  test('incidents without a vendor update time are never stale', () => {
    const r = excludeHidden(result([inc('x')]), new Map(), NOW);
    expect(r.providers[1].status).toBe('degraded');
    expect(r.staleCount).toBe(0);
  });
});
