'use strict';

const express = require('express');
const db = require('../db');

const router = express.Router();

const { PROVIDER_IDS: VALID_PROVIDERS } = require('../normaliser');
const VALID_STATUSES  = ['operational', 'degraded', 'outage', 'unknown'];
// state=resolved: incidents with a resolved date, newest resolution first.
// state=active: still-open incidents. Omitted: everything, newest start first.
const STATES = {
  resolved: { where: 'resolved_at IS NOT NULL', order: 'resolved_at DESC' },
  active:   { where: 'resolved_at IS NULL',     order: 'started_at DESC NULLS LAST' },
};

router.get('/', async (req, res) => {
  const page     = Math.max(1, parseInt(req.query.page  || '1',  10));
  const limit    = Math.min(100, Math.max(1, parseInt(req.query.limit || '50', 10)));
  const provider = VALID_PROVIDERS.includes(req.query.provider) ? req.query.provider : null;
  const status   = VALID_STATUSES.includes(req.query.status)   ? req.query.status   : null;
  const state    = Object.hasOwn(STATES, req.query.state || '') ? STATES[req.query.state] : null;
  const offset   = (page - 1) * limit;

  const conditions = [];
  const params     = [];

  if (provider) { params.push(provider); conditions.push(`provider = $${params.length}`); }
  if (status)   { params.push(status);   conditions.push(`status   = $${params.length}`); }
  if (state)    conditions.push(state.where);
  // ?affects=me: only incidents not marked "doesn't affect me".
  if (req.query.affects === 'me') conditions.push('hidden_at IS NULL');
  const orderBy = state ? state.order : 'started_at DESC NULLS LAST';

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const [{ rows: countRows }, { rows: incidents }] = await Promise.all([
      db.query(`SELECT COUNT(*) AS total FROM incidents ${where}`, params),
      db.query(
        `SELECT * FROM incidents ${where} ORDER BY ${orderBy}, id DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
    ]);

    // When the poller last wrote to the database, for the "Last updated" note.
    // Never fails the request: the note just omits the time.
    let lastCheckedAt = null;
    try {
      const { rows: lastRows } = await db.query('SELECT MAX(fetched_at) AS last FROM snapshots');
      lastCheckedAt = lastRows[0]?.last ? Number(lastRows[0].last) : null;
    } catch (err) {
      console.warn('[routes/history] Could not read last check time:', err.message);
    }

    res.json({
      total: parseInt(countRows[0].total, 10),
      lastCheckedAt,
      page,
      limit,
      incidents: incidents.map((row) => ({
        id: row.id,
        provider: row.provider,
        incidentId: row.incident_id,
        title: row.title,
        status: row.status,
        affectedRegions: row.affected_regions || [],
        startedAt: row.started_at,
        resolvedAt: row.resolved_at,
        lastUpdatedAt: row.last_updated_at,
        url: row.url,
        // Kept after resolution: Resolved Incidents shows it as "Affects me".
        hiddenAt: row.hidden_at ? Number(row.hidden_at) : null,
      })),
    });
  } catch (err) {
    console.error('[routes/history] Error:', err.message);
    res.status(500).json({ error: 'Failed to retrieve incident history.' });
  }
});

module.exports = router;
