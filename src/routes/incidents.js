'use strict';

// Mark incidents as "doesn't affect me" (hidden) or undo it.
// Body: { provider, incidentId } — in the body because incident IDs can be URLs.

const express = require('express');
const { getStatus } = require('../poller');
const { hideIncident, unhideIncident } = require('../db/hiddenIncidents');

const router = express.Router();

const { PROVIDER_IDS: VALID_PROVIDERS } = require('../normaliser');

function parseBody(req, res) {
  const { provider, incidentId } = req.body || {};
  if (!VALID_PROVIDERS.includes(provider) || typeof incidentId !== 'string' || !incidentId) {
    res.status(400).json({ error: 'provider and incidentId are required.' });
    return null;
  }
  return { provider, incidentId };
}

router.post('/hide', async (req, res) => {
  const args = parseBody(req, res);
  if (!args) return;

  try {
    // Only active incidents can be hidden; take their details from live status.
    const status = await getStatus();
    const incident = status?.providers
      .find((p) => p.id === args.provider)
      ?.activeIncidents.find((i) => String(i.id) === args.incidentId);
    if (!incident) return res.status(404).json({ error: 'Incident is not currently active.' });

    const hiddenAt = await hideIncident(args.provider, incident);
    res.json({ hidden: true, hiddenAt });
  } catch (err) {
    console.error('[routes/incidents] Hide error:', err.message);
    res.status(500).json({ error: 'Failed to hide incident.' });
  }
});

router.post('/unhide', async (req, res) => {
  const args = parseBody(req, res);
  if (!args) return;

  try {
    const updated = await unhideIncident(args.provider, args.incidentId);
    if (!updated) return res.status(404).json({ error: 'Incident is not hidden.' });
    res.json({ hidden: false });
  } catch (err) {
    console.error('[routes/incidents] Unhide error:', err.message);
    res.status(500).json({ error: 'Failed to unhide incident.' });
  }
});

module.exports = router;
