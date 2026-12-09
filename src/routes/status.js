'use strict';

const express = require('express');
const { getStatus } = require('../poller');

const router = express.Router();

const UNAVAILABLE = { error: 'Status not yet available. Try again shortly.' };

router.get('/', async (req, res, next) => {
  try {
    const result = await getStatus();
    if (!result) return res.status(503).json(UNAVAILABLE);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.get('/:provider', async (req, res, next) => {
  try {
    const result = await getStatus();
    if (!result) return res.status(503).json(UNAVAILABLE);

    const provider = result.providers.find((p) => p.id === req.params.provider);
    if (!provider) return res.status(404).json({ error: `Unknown provider: ${req.params.provider}` });

    res.json(provider);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
