'use strict';

const express = require('express');
const db = require('../db');

const router = express.Router();

const { PROVIDER_IDS: VALID_PROVIDERS } = require('../normaliser');
const VALID_STATUSES  = ['operational', 'degraded', 'outage', 'unknown'];

router.get('/', async (req, res) => {
  const page     = Math.max(1, parseInt(req.query.page  || '1',  10));
  const limit    = Math.min(100, Math.max(1, parseInt(req.query.limit || '50', 10)));
  const provider = VALID_PROVIDERS.includes(req.query.provider) ? req.query.provider : null;
  const status   = VALID_STATUSES.includes(req.query.status)   ? req.query.status   : null;
  const offset   = (page - 1) * limit;

  const conditions = [];
  const params     = [];

  if (provider) { params.push(provider); conditions.push(`provider = $${params.length}`); }
  if (status)   { params.push(status);   conditions.push(`status   = $${params.length}`); }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  try {
    const [{ rows: countRows }, { rows: incidents }] = await Promise.all([
      db.query(`SELECT COUNT(*) AS total FROM incidents ${where}`, params),
      db.query(
        `SELECT * FROM incidents ${where} ORDER BY started_at DESC NULLS LAST LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, offset]
      ),
    ]);

    res.json({
      total: parseInt(countRows[0].total, 10),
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
        hiddenAt: row.hidden_at ? Number(row.hidden_at) : null,
      })),
    });
  } catch (err) {
    console.error('[routes/history] Error:', err.message);
    res.status(500).json({ error: 'Failed to retrieve incident history.' });
  }
});

module.exports = router;
