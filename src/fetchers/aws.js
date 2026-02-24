'use strict';

const RSSParser = require('rss-parser');

const TIMEOUT_MS = 12000;
const JSON_URL = 'https://status.aws.amazon.com/data.json';
const RSS_URL = 'https://status.aws.amazon.com/rss/all.rss';
const STALE_DAYS = 7;

// AWS status codes: 0=operational, 1=informational, 2=degraded, 3=outage
function codeToStatus(code) {
  if (code >= 3) return 'outage';
  if (code >= 2) return 'degraded';
  return 'operational';
}

function worstStatus(statuses) {
  if (statuses.includes('outage')) return 'outage';
  if (statuses.includes('degraded')) return 'degraded';
  return 'operational';
}

// Service keys look like "ec2-us-east-1" or "s3-us-west-2"
const REGION_RE = /-((?:us|eu|ap|sa|ca|me|af|il)-[a-z]+-\d+|[a-z]+-\d+)$/;

function parseRegionsFromJSON(current) {
  const regionMap = {};
  for (const svc of current) {
    if (svc.status === 0) continue;
    const match = (svc.service_name || '').match(/\(([^)]+)\)$/);
    const region = match ? match[1] : 'global';
    if (!regionMap[region]) regionMap[region] = [];
    regionMap[region].push({ title: svc.summary, status: codeToStatus(svc.status) });
  }
  return regionMap;
}

async function fetchAWSStatus() {
  // --- Attempt JSON endpoint ---
  try {
    const res = await fetch(JSON_URL, {
      headers: { Accept: 'application/json', 'User-Agent': 'cloud-status-dashboard/1.0' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (res.ok) {
      const data = await res.json();
      const current = data.current || [];
      const issues = current.filter((s) => s.status > 0);
      const regionMap = parseRegionsFromJSON(current);

      return {
        raw: { issues, regionMap },
        source: 'json',
        fetchedAt: Date.now(),
      };
    }
  } catch (_) { /* fall through */ }

  // --- RSS fallback ---
  try {
    const parser = new RSSParser({
      timeout: TIMEOUT_MS,
      headers: { 'User-Agent': 'cloud-status-dashboard/1.0' },
    });
    const feed = await parser.parseURL(RSS_URL);
    const cutoff = Date.now() - STALE_DAYS * 24 * 60 * 60 * 1000;

    const issues = (feed.items || []).filter((item) => {
      const title = (item.title || '').toLowerCase();
      const ts = item.isoDate ? new Date(item.isoDate).getTime() : 0;
      return !title.includes('operating normally') && ts > cutoff;
    });

    return {
      raw: { issues, regionMap: {} },
      source: 'rss',
      fetchedAt: Date.now(),
    };
  } catch (err) {
    return { raw: null, source: 'error', error: err.message, fetchedAt: Date.now() };
  }
}

module.exports = fetchAWSStatus;
