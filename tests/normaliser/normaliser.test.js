'use strict';

const { normalise, worstOf, STATUS_EMOJI } = require('../../src/normaliser');

// ── worstOf ──────────────────────────────────────────────────────────────────

describe('worstOf', () => {
  test('returns outage when any status is outage', () => {
    expect(worstOf(['operational', 'outage', 'degraded'])).toBe('outage');
  });
  test('returns degraded when no outage but degraded present', () => {
    expect(worstOf(['operational', 'degraded'])).toBe('degraded');
  });
  test('returns operational when all operational', () => {
    expect(worstOf(['operational', 'operational'])).toBe('operational');
  });
});

// ── STATUS_EMOJI ──────────────────────────────────────────────────────────────

describe('STATUS_EMOJI', () => {
  test('operational maps to happy face', () => {
    expect(STATUS_EMOJI.operational).toBe('😊');
  });
  test('degraded maps to neutral face', () => {
    expect(STATUS_EMOJI.degraded).toBe('😐');
  });
  test('outage maps to worried face', () => {
    expect(STATUS_EMOJI.outage).toBe('😟');
  });
  test('unknown maps to question mark', () => {
    expect(STATUS_EMOJI.unknown).toBe('❓');
  });
});

// ── normalise ─────────────────────────────────────────────────────────────────

describe('normalise', () => {
  const allErrorInput = {
    aws:        { raw: null, error: 'timeout', fetchedAt: Date.now() },
    gcp:        { raw: null, error: 'timeout', fetchedAt: Date.now() },
    azure:      { raw: null, error: 'timeout', fetchedAt: Date.now() },
    cloudflare: { raw: null, error: 'timeout', fetchedAt: Date.now() },
  };

  test('returns all twelve providers even when all fetches fail', () => {
    const result = normalise(allErrorInput);
    expect(result.providers).toHaveLength(12);
    expect(result.providers.map((p) => p.id).sort()).toEqual(
      ['aws', 'azure', 'blend', 'cloudflare', 'cotality', 'equifax', 'experian', 'gcp', 'ice', 'm365', 'snapdocs', 'transunion']
    );
  });

  test('all unknown when all fetches fail', () => {
    const result = normalise(allErrorInput);
    for (const p of result.providers) {
      expect(p.status).toBe('unknown');
      expect(p.emoji).toBe('❓');
    }
  });

  test('overall reflects worst provider status', () => {
    const input = {
      aws:        { raw: { issues: [{ service_name: 'EC2 (us-east-1)', summary: 'Outage', status: 3 }], regionMap: {} }, source: 'json', fetchedAt: Date.now() },
      gcp:        { raw: { active: [] }, fetchedAt: Date.now() },
      azure:      { raw: { active: [] }, fetchedAt: Date.now() },
      cloudflare: { raw: { components: [], incidents: [] }, fetchedAt: Date.now() },
    };
    const result = normalise(input);
    expect(result.overall.status).toBe('outage');
    expect(result.overall.emoji).toBe('😟');
  });

  test('each provider has required shape fields', () => {
    const result = normalise(allErrorInput);
    for (const p of result.providers) {
      expect(p).toHaveProperty('id');
      expect(p).toHaveProperty('name');
      expect(p).toHaveProperty('status');
      expect(p).toHaveProperty('emoji');
      expect(p).toHaveProperty('score');
      expect(p).toHaveProperty('regions');
      expect(p).toHaveProperty('activeIncidents');
      expect(p).toHaveProperty('lastChecked');
    }
  });

  test('overall includes score, status, label, and emoji', () => {
    const result = normalise(allErrorInput);
    expect(result.overall).toHaveProperty('score');
    expect(result.overall).toHaveProperty('status');
    expect(result.overall).toHaveProperty('label');
    expect(result.overall).toHaveProperty('emoji');
  });

  test('polledAt is a recent timestamp', () => {
    const before = Date.now();
    const result = normalise(allErrorInput);
    expect(result.polledAt).toBeGreaterThanOrEqual(before);
  });
});

// ── AWS normalisation ─────────────────────────────────────────────────────────

describe('normalise — AWS', () => {
  const quiet = {
    gcp:        { raw: { active: [] }, fetchedAt: Date.now() },
    azure:      { raw: { active: [] }, fetchedAt: Date.now() },
    cloudflare: { raw: { components: [], incidents: [] }, fetchedAt: Date.now() },
  };
  const awsOf = (aws) => normalise({ ...quiet, aws }).providers.find((p) => p.id === 'aws');

  test('JSON issues without a region still drive status and appear as incidents', () => {
    const aws = awsOf({
      raw: { issues: [{ service_name: 'Route 53', summary: 'Elevated errors', status: 2 }], regionMap: {} },
      source: 'json', fetchedAt: Date.now(),
    });
    expect(aws.status).toBe('degraded');
    expect(aws.activeIncidents).toHaveLength(1);
    expect(aws.activeIncidents[0].title).toBe('Elevated errors');
  });

  test('JSON informational-only issues stay operational with no incidents', () => {
    const aws = awsOf({
      raw: { issues: [{ service_name: 'EC2 (us-east-1)', summary: 'FYI', status: 1 }], regionMap: {} },
      source: 'json', fetchedAt: Date.now(),
    });
    expect(aws.status).toBe('operational');
    expect(aws.activeIncidents).toHaveLength(0);
  });

  test('RSS issues mark AWS degraded', () => {
    const aws = awsOf({
      raw: { issues: [{ title: 'Increased latency', isoDate: new Date().toISOString() }], regionMap: {} },
      source: 'rss', fetchedAt: Date.now(),
    });
    expect(aws.status).toBe('degraded');
    expect(aws.activeIncidents).toHaveLength(1);
  });
});

// ── Provider isolation ────────────────────────────────────────────────────────

describe('normalise — provider isolation', () => {
  test('malformed payload from one provider marks only that provider unknown', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const result = normalise({
      aws:        { raw: { issues: [], regionMap: {} }, source: 'json', fetchedAt: Date.now() },
      gcp:        { raw: { active: 'not-an-array' }, fetchedAt: Date.now() }, // would throw
      azure:      { raw: { active: [] }, fetchedAt: Date.now() },
      cloudflare: { raw: { components: [], incidents: [] }, fetchedAt: Date.now() },
    });
    const byId = Object.fromEntries(result.providers.map((p) => [p.id, p.status]));
    expect(byId).toMatchObject({ aws: 'operational', gcp: 'unknown', azure: 'operational', cloudflare: 'operational' });
  });
});
