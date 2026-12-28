'use strict';

jest.mock('node-cron', () => ({ schedule: jest.fn() }));
jest.mock('../../src/db', () => ({ query: jest.fn(), on: jest.fn() }));
jest.mock('../../src/notifications', () => ({ notify: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../../src/fetchers', () => ({ fetchAll: jest.fn() }));

const db = require('../../src/db');
const { notify } = require('../../src/notifications');
const { fetchAll } = require('../../src/fetchers');
const { poll } = require('../../src/poller');

const incident = (id) => ({ id, name: 'X', status: 'degraded', updated_at: new Date().toISOString(), shortlink: null, components: [] });

test('poll does not notify about incidents the user hid', async () => {
  fetchAll.mockResolvedValue({
    aws:        { raw: { issues: [], regionMap: {} }, source: 'json', fetchedAt: Date.now() },
    gcp:        { raw: { active: [] }, fetchedAt: Date.now() },
    azure:      { raw: { active: [] }, fetchedAt: Date.now() },
    cloudflare: { raw: { components: [], incidents: [incident('keep'), incident('hide-me')] }, fetchedAt: Date.now() },
  });
  db.query.mockImplementation(async (sql) =>
    /hidden_at IS NOT NULL/.test(sql)
      ? { rows: [{ provider: 'cloudflare', incident_id: 'hide-me', hidden_at: '1' }] }
      : { rows: [], rowCount: 1 }
  );

  await poll();

  expect(notify).toHaveBeenCalledTimes(1);
  const ids = notify.mock.calls[0][0].map((e) => e.incidentId);
  expect(ids).toContain('keep');
  expect(ids).not.toContain('hide-me');
});

test('a resolved incident stops being hidden', async () => {
  const { seedOpenIncidents } = require('../../src/poller');
  const empty = {
    aws:        { raw: { issues: [], regionMap: {} }, source: 'json', fetchedAt: Date.now() },
    gcp:        { raw: { active: [] }, fetchedAt: Date.now() },
    azure:      { raw: { active: [] }, fetchedAt: Date.now() },
    cloudflare: { raw: { components: [], incidents: [] }, fetchedAt: Date.now() },
  };
  fetchAll.mockResolvedValue(empty);
  // The DB knows one open, hidden Cloudflare incident; the provider no longer lists it.
  db.query.mockReset();
  db.query.mockImplementation(async (sql) => {
    if (/WHERE resolved_at IS NULL/.test(sql)) {
      return { rows: [{ provider: 'cloudflare', incident_id: 'gone', title: 'Gone', status: 'degraded',
        affected_regions: [], started_at: '1', resolved_at: null, last_updated_at: '1', url: null, hidden_at: '5' }] };
    }
    return { rows: [], rowCount: 1 };
  });

  await seedOpenIncidents();
  await poll();

  const sqls = db.query.mock.calls.map((c) => c[0]);
  const upsert = db.query.mock.calls.find((c) => /INSERT INTO incidents/.test(c[0]));
  expect(upsert).toBeDefined();
  expect(upsert[1][6]).not.toBeNull(); // resolved_at set
  // The hidden mark is kept on resolution and only cleared if the incident reopens.
  expect(upsert[0]).toMatch(/hidden_at=CASE WHEN EXCLUDED\.resolved_at IS NULL AND incidents\.resolved_at IS NOT NULL THEN NULL ELSE incidents\.hidden_at END/);
  expect(sqls.some((s) => /UPDATE incidents SET hidden_at = NULL/.test(s))).toBe(false);
});
