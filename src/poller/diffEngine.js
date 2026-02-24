'use strict';

// In-memory previous state: Map<"provider:incidentId" → { status, title, ... }>
let previousMap = new Map();

/**
 * Compare a new set of normalised providers against the previous state.
 * Returns an array of diff events: { type, provider, incidentId, title, status, previousStatus?, ... }
 */
function computeDiff(providers) {
  const currentMap = new Map();
  const events = [];

  for (const provider of providers) {
    for (const incident of provider.activeIncidents) {
      const key = `${provider.id}:${incident.id}`;
      const entry = {
        provider: provider.id,
        incidentId: incident.id,
        title: incident.title,
        status: incident.status,
        affectedRegions: incident.affectedRegions || [],
        url: incident.url || null,
        detectedAt: Date.now(),
      };
      currentMap.set(key, entry);
    }
  }

  // NEW incidents
  for (const [key, entry] of currentMap) {
    if (!previousMap.has(key)) {
      events.push({ type: 'NEW', ...entry });
    } else {
      const prev = previousMap.get(key);
      if (prev.status !== entry.status) {
        events.push({ type: 'CHANGED', previousStatus: prev.status, ...entry });
      }
    }
  }

  // RESOLVED incidents
  for (const [key, prev] of previousMap) {
    if (!currentMap.has(key)) {
      events.push({ type: 'RESOLVED', ...prev, detectedAt: Date.now() });
    }
  }

  previousMap = currentMap;
  return events;
}

/** Seed previousMap from DB on startup to avoid false NEW events after restart. */
function seedFromDB(incidents) {
  previousMap = new Map();
  for (const row of incidents) {
    const key = `${row.provider}:${row.incident_id}`;
    previousMap.set(key, {
      provider: row.provider,
      incidentId: row.incident_id,
      title: row.title,
      status: row.status,
      affectedRegions: row.affected_regions || [],
      url: row.url || null,
    });
  }
}

/** Reset state — used in tests. */
function reset() {
  previousMap = new Map();
}

module.exports = { computeDiff, seedFromDB, reset };
