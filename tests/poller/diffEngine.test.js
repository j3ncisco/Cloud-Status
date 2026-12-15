'use strict';

const { computeDiff, seedFromDB, reset } = require('../../src/poller/diffEngine');

function makeProvider(id, incidents, status = 'degraded') {
  return { id, status, activeIncidents: incidents };
}

function makeIncident(id, status = 'degraded', title = 'Test incident') {
  return { id, title, status, affectedRegions: [], url: null };
}

beforeEach(() => reset());

describe('computeDiff', () => {
  test('emits NEW events for incidents not seen before', () => {
    const providers = [makeProvider('aws', [makeIncident('inc-1', 'degraded')])];
    const events = computeDiff(providers);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('NEW');
    expect(events[0].incidentId).toBe('inc-1');
    expect(events[0].provider).toBe('aws');
  });

  test('emits no events when state is identical', () => {
    const providers = [makeProvider('aws', [makeIncident('inc-1', 'degraded')])];
    computeDiff(providers); // first cycle
    const events = computeDiff(providers); // second cycle, same state
    expect(events).toHaveLength(0);
  });

  test('emits CHANGED event when status changes', () => {
    const v1 = [makeProvider('aws', [makeIncident('inc-1', 'degraded')])];
    const v2 = [makeProvider('aws', [makeIncident('inc-1', 'outage')])];
    computeDiff(v1);
    const events = computeDiff(v2);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('CHANGED');
    expect(events[0].previousStatus).toBe('degraded');
    expect(events[0].status).toBe('outage');
  });

  test('emits RESOLVED event when incident disappears', () => {
    const v1 = [makeProvider('aws', [makeIncident('inc-1')])];
    const v2 = [makeProvider('aws', [])];
    computeDiff(v1);
    const events = computeDiff(v2);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('RESOLVED');
    expect(events[0].incidentId).toBe('inc-1');
  });

  test('handles multiple simultaneous changes', () => {
    const v1 = [makeProvider('aws', [makeIncident('inc-1'), makeIncident('inc-2')])];
    const v2 = [makeProvider('aws', [makeIncident('inc-1', 'outage')])]; // inc-2 resolved
    computeDiff(v1);
    const events = computeDiff(v2);
    expect(events).toHaveLength(2);
    const types = events.map((e) => e.type).sort();
    expect(types).toEqual(['CHANGED', 'RESOLVED']);
  });

  test('tracks incidents across multiple providers independently', () => {
    const providers = [
      makeProvider('aws', [makeIncident('inc-a')]),
      makeProvider('gcp', [makeIncident('inc-a')]), // same ID, different provider
    ];
    const events = computeDiff(providers);
    expect(events).toHaveLength(2);
    expect(events.map((e) => e.provider).sort()).toEqual(['aws', 'gcp']);
  });
});

describe('seedFromDB', () => {
  test('seeded incidents are not re-emitted as NEW', () => {
    seedFromDB([
      { provider: 'aws', incident_id: 'inc-1', title: 'Test', status: 'degraded', affected_regions: [], url: null },
    ]);
    const providers = [makeProvider('aws', [makeIncident('inc-1', 'degraded')])];
    const events = computeDiff(providers);
    expect(events).toHaveLength(0);
  });
});

describe('a provider whose feed failed (unknown)', () => {
  const failed = (id) => makeProvider(id, [], 'unknown');

  test('keeps its open incidents instead of resolving them', () => {
    computeDiff([makeProvider('snapdocs', [makeIncident('s1')]), makeProvider('aws', [makeIncident('a1')])]);
    const events = computeDiff([failed('snapdocs'), makeProvider('aws', [])]);
    expect(events).toEqual([expect.objectContaining({ type: 'RESOLVED', provider: 'aws', incidentId: 'a1' })]);
  });

  test('does not re-announce them as new when the feed comes back', () => {
    computeDiff([makeProvider('snapdocs', [makeIncident('s1')])]);
    computeDiff([failed('snapdocs')]);
    expect(computeDiff([makeProvider('snapdocs', [makeIncident('s1')])])).toEqual([]);
  });

  test('resolves them normally once the feed works and they are gone', () => {
    computeDiff([makeProvider('snapdocs', [makeIncident('s1')])]);
    computeDiff([failed('snapdocs')]);
    const events = computeDiff([makeProvider('snapdocs', [], 'operational')]);
    expect(events).toEqual([expect.objectContaining({ type: 'RESOLVED', incidentId: 's1' })]);
  });

  test('works for incidents loaded from the database on a fresh start', () => {
    seedFromDB([{ provider: 'snapdocs', incident_id: 's1', title: 'T', status: 'degraded', affected_regions: [], url: null }]);
    expect(computeDiff([failed('snapdocs')])).toEqual([]);
  });
});
