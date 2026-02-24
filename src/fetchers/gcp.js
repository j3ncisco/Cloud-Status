'use strict';

const TIMEOUT_MS = 12000;
const INCIDENTS_URL = 'https://status.cloud.google.com/incidents.json';

async function fetchGCPStatus() {
  try {
    const res = await fetch(INCIDENTS_URL, {
      headers: { 'User-Agent': 'cloud-status-dashboard/1.0' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const incidents = await res.json();
    const active = incidents.filter((i) => !i.end);

    return { raw: { active }, fetchedAt: Date.now() };
  } catch (err) {
    return { raw: null, error: err.message, fetchedAt: Date.now() };
  }
}

module.exports = fetchGCPStatus;
