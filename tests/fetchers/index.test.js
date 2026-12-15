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

test('every provider is fetched, and Xactus once for all three bureaus', async () => {
  const out = await fetchAll();
  expect(Object.keys(out).sort()).toEqual([...PROVIDER_IDS].sort());
  const xactusCalls = fetchStatuspage.mock.calls.filter(([u]) => u === 'https://status.xactus.com');
  expect(xactusCalls).toHaveLength(1);
  for (const id of ['equifax', 'experian', 'transunion']) {
    expect(out[id].raw.url).toBe('https://status.xactus.com');
  }
});
