'use strict';

const express = require('express');
const db = require('../db');
const config = require('../config');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

router.get('/vapid-public-key', (_req, res) => {
  const key = config.vapid.publicKey;
  if (!key) return res.status(503).json({ error: 'Push notifications not configured.' });
  res.json({ publicKey: key });
});

// The public key stays open (browsers need it); storing subscriptions is admin-only.
router.post('/subscribe', requireAdmin, async (req, res) => {
  const { endpoint, keys } = req.body || {};
  if (!endpoint || !keys?.p256dh || !keys?.auth) {
    return res.status(400).json({ error: 'endpoint and keys (p256dh, auth) are required.' });
  }
  try {
    await db.query(
      'INSERT INTO push_subscriptions(endpoint, p256dh, auth, created_at) VALUES($1,$2,$3,$4) ON CONFLICT(endpoint) DO NOTHING',
      [endpoint, keys.p256dh, keys.auth, Date.now()]
    );
    res.status(201).json({ subscribed: true });
  } catch (err) {
    console.error('[routes/push] Subscribe error:', err.message);
    res.status(500).json({ error: 'Failed to save subscription.' });
  }
});

router.delete('/subscribe', requireAdmin, async (req, res) => {
  const { endpoint } = req.body || {};
  if (!endpoint) return res.status(400).json({ error: 'endpoint required.' });
  await db.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [endpoint]);
  res.status(204).send();
});

module.exports = router;
