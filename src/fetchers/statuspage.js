'use strict';

// Generic Atlassian Statuspage fetcher (public JSON API at /api/v2/summary.json).
// Used for Snapdocs, Blend and Xactus. Returns the raw summary; normalisation happens in
// src/normaliser.

const TIMEOUT_MS = 12000;

async function fetchStatuspage(baseUrl) {
  try {
    const res = await fetch(`${baseUrl}/api/v2/summary.json`, {
      headers: { Accept: 'application/json', 'User-Agent': 'cloud-status-dashboard/1.0' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = await res.json();
    const groupNames = Object.fromEntries(
      (data.components || []).filter((c) => c.group).map((c) => [c.id, c.name]));

    return {
      raw: {
        indicator: data.status?.indicator ?? 'none',
        components: (data.components || [])
          .filter((c) => !c.group)
          .map((c) => ({ id: c.id, name: c.name, status: c.status, group: groupNames[c.group_id] || null })),
        incidents: (data.incidents || []).map((i) => ({
          id: i.id,
          name: i.name,
          status: i.status,
          impact: i.impact,
          url: i.shortlink || null,
          created: i.created_at || null,
          updated: i.updated_at || null,
          components: (i.components || []).map((c) => c.name),
        })),
        maintenances: (data.scheduled_maintenances || [])
          .filter((m) => m.status !== 'completed')
          .map((m) => ({
            id: m.id,
            name: m.name,
            status: m.status,
            starts: m.scheduled_for || null,
            ends: m.scheduled_until || null,
            url: m.shortlink || null,
            components: (m.components || []).map((c) => c.name),
          })),
      },
      fetchedAt: Date.now(),
    };
  } catch (err) {
    return { raw: null, error: err.message, fetchedAt: Date.now() };
  }
}

module.exports = fetchStatuspage;
