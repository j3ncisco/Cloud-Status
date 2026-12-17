'use strict';

const { normalise, excludeHidden, incidentKey } = require('../../src/normaliser');

const ok = { raw: null };
const empty = (extra = {}) => ({ raw: { indicator: 'none', components: [], incidents: [], maintenances: [], ...extra }, fetchedAt: 1 });

function fixture(overrides = {}) {
  return {
    aws: ok, gcp: ok, azure: ok, cloudflare: ok,
    snapdocs: empty(),
    cotality: { raw: { overall: 'operational', components: [], maintenances: [] }, fetchedAt: 1 },
    blend: empty(),
    ice: { raw: { incidents: [], maintenances: [] }, fetchedAt: 1 },
    ...overrides,
  };
}

const byId = (result, id) => result.providers.find((p) => p.id === id);

describe('new providers', () => {
  test('all clear is operational with 100% overall score', () => {
    const r = normalise(fixture());
    expect(byId(r, 'snapdocs').status).toBe('operational');
    expect(byId(r, 'ice').status).toBe('operational');
    // AWS/GCP/Azure/Cloudflare and others are unknown in this fixture and don't count.
    expect(r.overall).toMatchObject({ status: 'operational', score: 1 });
    expect(r.overall.unknownCount).toBeGreaterThan(0);
  });

  test('Statuspage incident impact maps to degraded or outage', () => {
    const r = normalise(fixture({
      snapdocs: empty({ incidents: [{ id: 's1', name: 'Closings slow', impact: 'minor', components: ['Closings'] }] }),
      blend: empty({ incidents: [{ id: 'b1', name: 'API down', impact: 'critical', components: ['Public API'] }] }),
    }));
    expect(byId(r, 'snapdocs').status).toBe('degraded');
    expect(byId(r, 'blend').status).toBe('outage');
  });

  test('ICE maintenance is kept out of incidents and status', () => {
    const r = normalise(fixture({
      ice: {
        raw: {
          incidents: [],
          maintenances: [
            { id: 'x', title: 'Customer Acquisition: Scheduled Maintenance', starts: '2030-01-01T06:00:00Z', ends: '2030-01-01T10:00:00Z', affected: ['A'] },
            { id: 'y', title: 'Loan Manufacturing: Scheduled Maintenance', starts: '2030-01-01T06:00:00Z', ends: '2030-01-01T10:00:00Z', affected: ['B'] },
          ],
        },
        fetchedAt: 1,
      },
    }));
    const ice = byId(r, 'ice');
    expect(ice.status).toBe('operational');
    expect(ice.activeIncidents).toHaveLength(0);
    expect(ice.maintenance).toHaveLength(1); // two segments, one window
    expect(ice.maintenance[0].title).toBe('Customer Acquisition · Loan Manufacturing: Scheduled Maintenance');
    expect(ice.maintenance[0].affected).toEqual(['A', 'B']);
  });

  test('ICE notices are listed newest first and never affect status', () => {
    const r = normalise(fixture({
      ice: {
        raw: {
          incidents: [],
          maintenances: [],
          notices: [
            { id: 'a', title: 'Older tip', posted: 'Wed, 16 Dec 2026 15:07:52 GMT', url: null },
            { id: 'b', title: 'Newer tip', posted: 'Wed, 16 Dec 2026 18:26:48 GMT', url: 'https://x' },
          ],
        },
        fetchedAt: 1,
      },
    }));
    const ice = byId(r, 'ice');
    expect(ice.status).toBe('operational');
    expect(ice.activeIncidents).toHaveLength(0);
    expect(ice.notices.map((n) => n.title)).toEqual(['Newer tip', 'Older tip']);
    expect(ice.notices[0]).toMatchObject({ posted: Date.parse('Wed, 16 Dec 2026 18:26:48 GMT'), url: 'https://x' });
  });

  test('hiding an ICE incident recomputes its status and the overall score', () => {
    const incident = { id: 'p|Gateway pricing unavailable', title: 'Gateway pricing unavailable', severity: 'degraded', services: ['PPE'], updated: null, detail: null, url: null };
    const r = normalise(fixture({ ice: { raw: { incidents: [incident], maintenances: [] }, fetchedAt: 1 } }));
    expect(byId(r, 'ice').status).toBe('degraded');

    const hidden = new Map([[incidentKey('ice', incident.id), Date.now()]]);
    const after = excludeHidden(r, hidden);
    expect(after.hiddenCount).toBe(1);
    expect(byId(after, 'ice').status).toBe('operational');
    expect(after.overall.score).toBeGreaterThan(r.overall.score);
  });
});
