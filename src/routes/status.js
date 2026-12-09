'use strict';

const express = require('express');
const { getStatus } = require('../poller');
const { excludeHidden } = require('../normaliser');
const { loadHiddenMap } = require('../db/hiddenIncidents');

const router = express.Router();

const UNAVAILABLE = { error: 'Status not yet available. Try again shortly.' };

// Current status with the user's hidden incidents removed. If the DB is
// unreachable, nothing is treated as hidden so status still loads.
async function getVisibleStatus() {
  const result = await getStatus();
  if (!result) return null;

  let hidden = new Map();
  try {
    hidden = await loadHiddenMap();
  } catch (err) {
    console.error('[routes/status] Could not load hidden incidents:', err.message);
  }
  return excludeHidden(result, hidden);
}

router.get('/', async (req, res, next) => {
  try {
    const result = await getVisibleStatus();
    if (!result) return res.status(503).json(UNAVAILABLE);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:provider', async (req, res, next) => {
  try {
    const result = await getVisibleStatus();
    if (!result) return res.status(503).json(UNAVAILABLE);

    const provider = result.providers.find((p) => p.id === req.params.provider);
    if (!provider) return res.status(404).json({ error: `Unknown provider: ${req.params.provider}` });

    res.json(provider);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
