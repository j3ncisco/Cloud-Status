'use strict';

const { normalise } = require('../../src/normaliser');

const component = (name, status = 'operational') => ({ id: name, name, status });

function xactus({ components, incidents = [], maintenances = [] } = {}) {
  return {
    raw: {
      indicator: 'none',
      components: components || [
        component('Xactus360 Website'),
        component('Credit - Equifax'),
        component('Credit - Experian'),
        component('Credit - Transunion'),
        component('Credit ReportX'),
      ],
      incidents,
      maintenances,
    },
    fetchedAt: 1,
  };
}

function bureaus(fetched) {
  const r = normalise({ equifax: fetched, experian: fetched, transunion: fetched });
  const byId = Object.fromEntries(r.providers.map((p) => [p.id, p]));
  return { equifax: byId.equifax, experian: byId.experian, transunion: byId.transunion };
}

describe('credit bureaus via Xactus', () => {
  test('all operational, named as coming from Xactus', () => {
    const b = bureaus(xactus());
    expect(b.equifax).toMatchObject({ name: 'Equifax (via Xactus)', status: 'operational' });
    expect(b.experian).toMatchObject({ name: 'Experian (via Xactus)', status: 'operational' });
    expect(b.transunion).toMatchObject({ name: 'TransUnion (via Xactus)', status: 'operational' });
  });

  test('a bureau component status affects only that bureau', () => {
    const b = bureaus(xactus({ components: [
      component('Credit - Equifax'),
      component('Credit - Experian', 'major_outage'),
      component('Credit - Transunion', 'degraded_performance'),
    ] }));
    expect(b.equifax.status).toBe('operational');
    expect(b.experian.status).toBe('outage');
    expect(b.transunion.status).toBe('degraded');
  });

  test('incidents go to the bureau they are tagged with or name', () => {
    const b = bureaus(xactus({ incidents: [
      { id: 'i1', name: 'TransUnion credit request errors', impact: 'minor', components: [], url: 'https://stspg.io/x', created: '2026-12-15T15:00:00Z' },
      { id: 'i2', name: 'Delays pulling credit', impact: 'major', components: ['Credit - Equifax', 'Credit ReportX'] },
      { id: 'i3', name: 'Xactus360 login issues', impact: 'minor', components: ['Xactus360 Website'] },
    ] }));
    expect(b.transunion.activeIncidents.map((i) => i.title)).toEqual(['TransUnion credit request errors']);
    expect(b.transunion.activeIncidents[0]).toMatchObject({ status: 'degraded', url: 'https://stspg.io/x' });
    expect(b.transunion.status).toBe('degraded');
    expect(b.equifax.activeIncidents).toHaveLength(1);
    expect(b.equifax.activeIncidents[0].affectedRegions).toEqual(['Credit - Equifax']);
    expect(b.equifax.status).toBe('outage');
    expect(b.experian.activeIncidents).toEqual([]);
    expect(b.experian.status).toBe('operational');
  });

  test('maintenance goes to the bureau it names and does not change health', () => {
    const b = bureaus(xactus({ maintenances: [
      { id: 'm1', name: 'Experian scheduled maintenance', starts: '2026-12-20T05:00:00Z', ends: '2026-12-20T07:00:00Z', url: null, components: [] },
    ] }));
    expect(b.experian.maintenance).toHaveLength(1);
    expect(b.experian.status).toBe('operational');
    expect(b.equifax.maintenance).toEqual([]);
  });

  test('unknown when Xactus is unreachable or no longer lists the bureau', () => {
    expect(bureaus({ raw: null, error: 'timeout' }).equifax.status).toBe('unknown');
    const b = bureaus(xactus({ components: [component('Credit - Equifax')] }));
    expect(b.equifax.status).toBe('operational');
    expect(b.experian.status).toBe('unknown');
  });
});
