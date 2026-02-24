'use strict';

const fetchAWSStatus = require('./aws');
const fetchGCPStatus = require('./gcp');
const fetchAzureStatus = require('./azure');
const fetchCloudflareStatus = require('./cloudflare');

const FETCHERS = [
  { id: 'aws', fn: fetchAWSStatus },
  { id: 'gcp', fn: fetchGCPStatus },
  { id: 'azure', fn: fetchAzureStatus },
  { id: 'cloudflare', fn: fetchCloudflareStatus },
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

module.exports = { fetchAll };
