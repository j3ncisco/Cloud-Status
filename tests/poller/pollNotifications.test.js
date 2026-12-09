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
