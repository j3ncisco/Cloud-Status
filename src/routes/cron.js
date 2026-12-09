'use strict';

const express = require('express');
const { poll, seedOpenIncidents } = require('../poller');
const config = require('../config');

const router = express.Router();

// Vercel Cron calls the path with GET and sends Authorization: Bearer <CRON_SECRET>.
// POST is kept for manual triggering.
async function handlePoll(req, res) {
  if (config.cronSecret) {
    if ((req.headers.authorization || '') !== `Bearer ${config.cronSecret}`) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  } else if (config.nodeEnv === 'production') {
    // Fail closed: never leave the poll endpoint open in production.
    return res.status(503).json({ error: 'CRON_SECRET is not configured.' });
  }

  try {
    // Each serverless invocation starts cold: load known open incidents first
    // so they aren't re-announced as NEW.
    const seeded = await seedOpenIncidents();
    if (!seeded) {
      return res.status(503).json({ error: 'Database unavailable; poll skipped to avoid duplicate alerts.' });
    }
    await poll();
    res.json({ ok: true, polledAt: new Date().toISOString() });
  } catch (err) {
    console.error('[routes/cron] Poll error:', err.message);
    res.status(500).json({ error: 'Poll failed.' });
  }
}

router.get('/poll', handlePoll);
router.post('/poll', handlePoll);

module.exports = router;
