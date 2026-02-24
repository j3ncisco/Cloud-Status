'use strict';

const TIMEOUT_MS = 12000;
const SUMMARY_URL = 'https://www.cloudflarestatus.com/api/v2/summary.json';

// Statuspage status → canonical
const STATUS_MAP = {
  operational: 'operational',
  degraded_performance: 'degraded',
  partial_outage: 'degraded',
  major_outage: 'outage',
  under_maintenance: 'degraded',
};

async function fetchCloudflareStatus() {
  try {
    const res = await fetch(SUMMARY_URL, {
      headers: { 'User-Agent': 'cloud-status-dashboard/1.0' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();

    // Build group name map
    const groupNames = {};
    for (const g of data.component_groups || []) {
      groupNames[g.id] = g.name;
    }

    const components = (data.components || []).map((c) => ({
      id: c.id,
      name: c.name,
      group: groupNames[c.group_id] || null,
      status: STATUS_MAP[c.status] || 'unknown',
    }));

    const incidents = (data.incidents || []).filter((i) => i.status !== 'resolved');

    return { raw: { components, incidents, status: data.status }, fetchedAt: Date.now() };
  } catch (err) {
    return { raw: null, error: err.message, fetchedAt: Date.now() };
  }
}

module.exports = fetchCloudflareStatus;
