'use strict';

const express = require('express');
const db = require('../db');

const router = express.Router();

// Simple RFC-5322-ish email validation
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ── Email recipients ──────────────────────────────────────────────────────────

router.get('/emails', async (_req, res) => {
  const { rows } = await db.query('SELECT id, address, enabled, created_at FROM email_recipients ORDER BY created_at DESC');
  res.json(rows);
});

router.post('/emails', async (req, res) => {
  const { address } = req.body || {};
  if (!address || !EMAIL_RE.test(address)) {
    return res.status(400).json({ error: 'Valid email address required.' });
  }
  try {
    const { rows } = await db.query(
      'INSERT INTO email_recipients(address, created_at) VALUES($1,$2) RETURNING *',
      [address.toLowerCase(), Date.now()]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Email already registered.' });
    throw err;
  }
});

router.delete('/emails/:id', async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM email_recipients WHERE id = $1', [req.params.id]);
  if (rowCount === 0) return res.status(404).json({ error: 'Not found.' });
  res.status(204).send();
});

// ── Webhooks ──────────────────────────────────────────────────────────────────

router.get('/webhooks', async (_req, res) => {
  const { rows } = await db.query('SELECT id, label, url, enabled, created_at FROM webhooks ORDER BY created_at DESC');
  res.json(rows);
});

router.post('/webhooks', async (req, res) => {
  const { label, url } = req.body || {};
  if (!label || !url) return res.status(400).json({ error: 'label and url are required.' });
  if (!url.startsWith('https://')) return res.status(400).json({ error: 'Webhook URL must start with https://.' });

  try {
    const { rows } = await db.query(
      'INSERT INTO webhooks(label, url, created_at) VALUES($1,$2,$3) RETURNING *',
      [label, url, Date.now()]
    );
    res.status(201).json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ error: 'Webhook URL already registered.' });
    throw err;
  }
});

router.patch('/webhooks/:id', async (req, res) => {
  const { enabled } = req.body || {};
  if (typeof enabled !== 'boolean') return res.status(400).json({ error: 'enabled (boolean) required.' });
  const { rows, rowCount } = await db.query(
    'UPDATE webhooks SET enabled=$1 WHERE id=$2 RETURNING *',
    [enabled, req.params.id]
  );
  if (rowCount === 0) return res.status(404).json({ error: 'Not found.' });
  res.json(rows[0]);
});

router.delete('/webhooks/:id', async (req, res) => {
  const { rowCount } = await db.query('DELETE FROM webhooks WHERE id = $1', [req.params.id]);
  if (rowCount === 0) return res.status(404).json({ error: 'Not found.' });
  res.status(204).send();
});

module.exports = router;
