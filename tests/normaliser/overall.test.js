'use strict';

const { excludeHidden } = require('../../src/normaliser');

const provider = (id, status, score) => ({ id, name: id, status, score, emoji: '', activeIncidents: [] });
const overallOf = (providers) => excludeHidden({ providers, polledAt: 1 }, new Map()).overall;

describe('overall health with unknown providers', () => {
  test('an unknown provider does not lower the score or the status', () => {
    const o = overallOf([provider('a', 'operational', 1), provider('b', 'operational', 1), provider('c', 'unknown', 0.5)]);
    expect(o).toMatchObject({ score: 1, status: 'operational', label: 'Operational', unknownCount: 1 });
  });

  test('the score averages only known providers', () => {
    const o = overallOf([provider('a', 'operational', 1), provider('b', 'degraded', 0.5), provider('c', 'unknown', 0.5), provider('d', 'unknown', 0.5)]);
    expect(o).toMatchObject({ score: 0.75, status: 'degraded', unknownCount: 2 });
  });

  test('an outage still shows next to unknowns', () => {
    expect(overallOf([provider('a', 'outage', 0), provider('b', 'unknown', 0.5)])).toMatchObject({ score: 0, status: 'outage' });
  });

  test('with nothing known, the status is unknown and there is no score', () => {
    expect(overallOf([provider('a', 'unknown', 0.5), provider('b', 'unknown', 0.5)]))
      .toMatchObject({ score: null, status: 'unknown', label: 'Unknown', unknownCount: 2 });
  });

  test('nothing unknown gives unknownCount 0', () => {
    expect(overallOf([provider('a', 'operational', 1)]).unknownCount).toBe(0);
  });
});

describe('unknown provider reason', () => {
  const { normalise } = require('../../src/normaliser');
  test('an unknown provider carries a short error reason', () => {
    const r = normalise({ snapdocs: { raw: null, error: 'The operation was aborted due to timeout' } });
    expect(r.providers.find((p) => p.id === 'snapdocs')).toMatchObject({ status: 'unknown', error: 'The operation was aborted due to timeout' });
  });
  test('a working provider has no error field', () => {
    const r = normalise({ snapdocs: { raw: { indicator: 'none', components: [], incidents: [], maintenances: [] } } });
    expect(r.providers.find((p) => p.id === 'snapdocs').error).toBeUndefined();
  });
});
