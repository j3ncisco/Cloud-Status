'use strict';

jest.mock('../../src/fetchers/aws', () => jest.fn(async () => ({ raw: null })));
jest.mock('../../src/fetchers/gcp', () => jest.fn(async () => ({ raw: null })));
jest.mock('../../src/fetchers/azure', () => jest.fn(async () => ({ raw: null })));
jest.mock('../../src/fetchers/m365', () => jest.fn(async () => ({ raw: null })));
jest.mock('../../src/fetchers/cloudflare', () => jest.fn(async () => ({ raw: null })));
jest.mock('../../src/fetchers/cotality', () => jest.fn(async () => ({ raw: null })));
jest.mock('../../src/fetchers/ice', () => jest.fn(async () => ({ raw: null })));
jest.mock('../../src/fetchers/statuspage', () => jest.fn(async (url) => ({ raw: { url } })));

const fetchStatuspage = require('../../src/fetchers/statuspage');
const { fetchAll } = require('../../src/fetchers');
const { PROVIDER_IDS } = require('../../src/normaliser');

test('every provider is fetched, Xactus once', async () => {
  const out = await fetchAll();
  expect(Object.keys(out).sort()).toEqual([...PROVIDER_IDS].sort());
  expect(fetchStatuspage.mock.calls.filter(([u]) => u === 'https://status.xactus.com')).toHaveLength(1);
  expect(out.xactus.raw.url).toBe('https://status.xactus.com');
});

test('one failing provider does not stop the others', async () => {
  fetchStatuspage.mockRejectedValueOnce(new Error('boom'));
  const out = await fetchAll();
  expect(Object.values(out).filter((r) => r.raw === null && r.error === 'boom')).toHaveLength(1);
  expect(Object.keys(out)).toHaveLength(PROVIDER_IDS.length);
});
