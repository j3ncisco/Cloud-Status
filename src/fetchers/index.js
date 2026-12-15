'use strict';

const fetchAWSStatus = require('./aws');
const fetchGCPStatus = require('./gcp');
const fetchAzureStatus = require('./azure');
const fetchM365 = require('./m365');
const fetchCloudflareStatus = require('./cloudflare');
const fetchStatuspage = require('./statuspage');
const fetchCotality = require('./cotality');
const fetchICE = require('./ice');

const FETCHERS = [
  { id: 'aws', fn: fetchAWSStatus },
  { id: 'gcp', fn: fetchGCPStatus },
  { id: 'azure', fn: fetchAzureStatus },
  { id: 'm365', fn: fetchM365 },
  { id: 'cloudflare', fn: fetchCloudflareStatus },
  { id: 'snapdocs', fn: () => fetchStatuspage('https://status.snapdocs.com') },
  { id: 'cotality', fn: fetchCotality },
  { id: 'blend', fn: () => fetchStatuspage('https://status.blend.com') },
  { id: 'ice', fn: fetchICE },
  { id: 'xactus', fn: () => fetchStatuspage('https://status.xactus.com') },
];

async function fetchAll() {
  const results = await Promise.allSettled(FETCHERS.map(({ fn }) => fn()));

  const output = {};
  for (let i = 0; i < FETCHERS.length; i++) {
    const { id } = FETCHERS[i];
    const result = results[i];
    output[id] = result.status === 'fulfilled'
      ? result.value
      : { raw: null, error: result.reason?.message || 'Unknown error', fetchedAt: Date.now() };
  }
  return output;
}

module.exports = { fetchAll, FETCHERS };
