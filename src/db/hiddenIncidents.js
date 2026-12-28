'use strict';

// Persistence for incidents the user marked as "doesn't affect me".
// The flag lives on the incidents row (hidden_at) so history can show it.

const db = require('./index');
const { incidentKey } = require('../normaliser');

/** Map of incidentKey → hiddenAt for every hidden, still-open incident. */
async function loadHiddenMap() {
  const { rows } = await db.query(
    'SELECT provider, incident_id, hidden_at FROM incidents WHERE hidden_at IS NOT NULL AND resolved_at IS NULL'
  );
  return new Map(rows.map((r) => [incidentKey(r.provider, r.incident_id), Number(r.hidden_at)]));
}

/**
 * Mark an incident hidden. `incident` is the live incident from /api/status
 * (used to create the history row if the poller hasn't stored it yet).
 * The incident is live, so a stored row marked resolved (it dropped out of a
 * feed and came back before the next poll) is reopened; otherwise the hide
 * would be ignored.
 */
async function hideIncident(provider, incident) {
  const now = Date.now();
  await db.query(
    `INSERT INTO incidents(provider, incident_id, title, status, affected_regions, started_at, last_updated_at, url, hidden_at)
     VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
     ON CONFLICT(provider, incident_id) DO UPDATE SET hidden_at = EXCLUDED.hidden_at, resolved_at = NULL`,
    [
      provider,
      incident.id,
      incident.title,
      incident.status,
      JSON.stringify(incident.affectedRegions || []),
      incident.startedAt || now,
      now,
      incident.url || null,
      now,
    ]
  );
  return now;
}

/** Clear the hidden flag. Returns true if a row was updated. */
async function unhideIncident(provider, incidentId) {
  const { rowCount } = await db.query(
    'UPDATE incidents SET hidden_at = NULL WHERE provider = $1 AND incident_id = $2 AND hidden_at IS NOT NULL',
    [provider, incidentId]
  );
  return rowCount > 0;
}

module.exports = { loadHiddenMap, hideIncident, unhideIncident };
