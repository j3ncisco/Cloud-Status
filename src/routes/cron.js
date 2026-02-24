'use strict';

const express = require('express');
const { poll } = require('../poller');
const config = require('../config');

const router = express.Router();

// Vercel sends Authorization: Bearer <CRON_SECRET> with cron requests.
// Also callable manually for testing.
router.post('/poll', async (req, res) => {
  if (config.nodeEnv === 'production' && config.cronSecret) {
    const auth = req.headers.authorization || '';
    if (auth !== `Bearer ${config.cronSecret}`) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
  }

  try {
    await poll();
    res.json({ ok: true, polledAt: new Date().toISOString() });
  } catch (err) {
    console.error('[routes/cron] Poll error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
