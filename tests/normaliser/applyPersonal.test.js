'use strict';

const { applyPersonal, incidentKey } = require('../../src/normaliser');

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

describe('applyPersonal', () => {
  test('with nothing hidden, overall equals global', () => {
    const r = applyPersonal(RESULT);
    expect(r.overall).toEqual(r.global);
    expect(r.global).toMatchObject({ status: 'degraded', score: 0.88 });
    expect(r.hiddenCount).toBe(0);
    expect(r.providers[3].activeIncidents.every((i) => i.hidden === false)).toBe(true);
  });

  test('hiding some incidents keeps provider degraded while others remain', () => {
    const r = applyPersonal(RESULT, new Map([[incidentKey('cloudflare', 'a'), 999]]));
    const cf = r.providers.find((p) => p.id === 'cloudflare');
    expect(cf.personal.status).toBe('degraded');
    expect(cf.activeIncidents.find((i) => i.id === 'a')).toMatchObject({ hidden: true, hiddenAt: 999 });
    expect(r.hiddenCount).toBe(1);
  });

  test('hiding all incidents makes personal health operational; global unchanged', () => {
    const hidden = new Map([[incidentKey('cloudflare', 'a'), 1], [incidentKey('cloudflare', 'b'), 2]]);
    const r = applyPersonal(RESULT, hidden);
    const cf = r.providers.find((p) => p.id === 'cloudflare');
    expect(cf.status).toBe('degraded');           // global provider status untouched
    expect(cf.personal.status).toBe('operational');
    expect(r.overall).toMatchObject({ status: 'operational', score: 1, label: 'Operational' });
    expect(r.global).toMatchObject({ status: 'degraded', score: 0.88 });
  });

  test('personal status is the worst remaining visible incident', () => {
    const res = { ...RESULT, providers: [prov('aws', 'outage', [inc('x', 'outage'), inc('y', 'degraded')])] };
    const r = applyPersonal(res, new Map([[incidentKey('aws', 'x'), 1]]));
    expect(r.providers[0].personal.status).toBe('degraded');
  });

  test('unknown providers stay unknown', () => {
    const res = { ...RESULT, providers: [prov('aws', 'unknown', [inc('x')])] };
    const r = applyPersonal(res, new Map([[incidentKey('aws', 'x'), 1]]));
    expect(r.providers[0].personal.status).toBe('unknown');
  });

  test('does not mutate the cached input', () => {
    const snapshot = JSON.stringify(RESULT);
    applyPersonal(RESULT, new Map([[incidentKey('cloudflare', 'a'), 1]]));
    expect(JSON.stringify(RESULT)).toBe(snapshot);
  });
});
