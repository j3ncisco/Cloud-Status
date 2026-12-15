'use strict';

const { normalise } = require('../../src/normaliser');

const c = (name, group, status = 'operational') => ({ id: name, name, status, group });

// The live Xactus layout, trimmed.
const COMPONENTS = [
  c('Xactus360 Website', 'Platform & Access'),
  c('API Platform', 'Platform & Access'),
  c('Credit - Equifax', 'Credit'),
  c('Credit - Experian', 'Credit'),
  c('Credit - Transunion', 'Credit'),
  c('Credit ReportX', 'Credit'),
  c('Undisclosed DebtX', 'Credit'),
  c('Employment VerificationX', 'Income'),
  c('Flood ReportX', 'Property'),
];

function xactus({ components = COMPONENTS, incidents = [], maintenances = [] } = {}) {
  const fetched = { raw: { indicator: 'none', components, incidents, maintenances }, fetchedAt: 1 };
  return normalise({ xactus: fetched }).providers.find((p) => p.id === 'xactus');
}

const withStatus = (name, status) => COMPONENTS.map((x) => (x.name === name ? { ...x, status } : x));

describe('Xactus (credit only)', () => {
  test('one card, operational when credit is fine', () => {
    expect(xactus()).toMatchObject({ name: 'Xactus (Credit)', status: 'operational', activeIncidents: [] });
  });

  test('a credit component problem shows, including a bureau connection', () => {
    expect(xactus({ components: withStatus('Credit - Experian', 'major_outage') }).status).toBe('outage');
    expect(xactus({ components: withStatus('Undisclosed DebtX', 'degraded_performance') }).status).toBe('degraded');
  });

  test('problems outside credit are ignored', () => {
    expect(xactus({ components: withStatus('Flood ReportX', 'major_outage') }).status).toBe('operational');
    expect(xactus({ components: withStatus('Xactus360 Website', 'major_outage') }).status).toBe('operational');
  });

  test('incidents count only when tagged with credit or, untagged, about credit', () => {
    const p = xactus({ incidents: [
      { id: 'i1', name: 'Delays returning reports', impact: 'major', components: ['Credit ReportX', 'API Platform'], url: 'https://stspg.io/a', created: '2026-12-15T15:00:00Z' },
      { id: 'i2', name: 'TransUnion credit request errors', impact: 'minor', components: [] },
      { id: 'i3', name: 'Flood report delays', impact: 'major', components: ['Flood ReportX'] },
      { id: 'i4', name: 'Website login issues', impact: 'minor', components: [] },
      { id: 'i5', name: 'Credit card payments page slow', impact: 'minor', components: ['Xactus360 Website'] },
    ] });
    expect(p.activeIncidents.map((i) => i.id)).toEqual(['i1', 'i2']);
    expect(p.activeIncidents[0]).toMatchObject({ status: 'outage', affectedRegions: ['Credit ReportX'], url: 'https://stspg.io/a' });
    expect(p.status).toBe('outage');
  });

  test('credit maintenance is listed and does not change health', () => {
    const p = xactus({ maintenances: [
      { id: 'm1', name: 'Experian maintenance', components: [] },
      { id: 'm2', name: 'Planned work', components: ['Credit - Equifax'] },
      { id: 'm3', name: 'Website upgrade', components: ['Xactus360 Website'] },
    ] });
    expect(p.maintenance.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(p.status).toBe('operational');
  });

  test('unknown when Xactus is unreachable or has no credit components', () => {
    expect(normalise({ xactus: { raw: null } }).providers.find((p) => p.id === 'xactus').status).toBe('unknown');
    expect(xactus({ components: [c('Xactus360 Website', 'Platform & Access')] }).status).toBe('unknown');
  });
});
