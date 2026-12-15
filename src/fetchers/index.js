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

// A feed sometimes fails for a moment (seen with Snapdocs from Vercel), which
// showed the provider as unknown until the next check. A failed fetch gets one
// more try after a short pause, unless the first try was already slow (a
// timeout), so a feed that is truly down doesn't double the wait. Each
// failure is logged so the reason shows in Vercel's runtime logs.
const RETRY = { delayMs: 500, skipIfSlowerThanMs: 8000 };

async function attempt(fn) {
  try {
    return await fn();
  } catch (err) {
    return { raw: null, error: err?.message || 'Unknown error', fetchedAt: Date.now() };
  }
}

async function fetchWithRetry({ id, fn }) {
  const started = Date.now();
  const first = await attempt(fn);
  if (first.raw) return first;

  const elapsed = Date.now() - started;
  if (elapsed >= RETRY.skipIfSlowerThanMs) {
    console.warn(`[fetchers] ${id} failed after ${elapsed}ms, not retried: ${first.error}`);
    return first;
  }

  await new Promise((resolve) => setTimeout(resolve, RETRY.delayMs));
  const second = await attempt(fn);
  if (second.raw) {
    console.warn(`[fetchers] ${id} failed once (${first.error}); retry succeeded`);
    return second;
  }
  console.warn(`[fetchers] ${id} failed twice: ${first.error} / ${second.error}`);
  return second;
}

async function fetchAll() {
  const results = await Promise.all(FETCHERS.map(fetchWithRetry));
  return Object.fromEntries(FETCHERS.map(({ id }, i) => [id, results[i]]));
}

module.exports = { fetchAll, FETCHERS, RETRY };
