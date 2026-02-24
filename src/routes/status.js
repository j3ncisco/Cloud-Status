'use strict';

const express = require('express');
const { getLastResult } = require('../poller');

const router = express.Router();

router.get('/', (req, res) => {
  const result = getLastResult();
  if (!result) return res.status(503).json({ error: 'Status not yet available. Try again shortly.' });
  res.json(result);
});

router.get('/:provider', (req, res) => {
  const result = getLastResult();
  if (!result) return res.status(503).json({ error: 'Status not yet available. Try again shortly.' });

  const provider = result.providers.find((p) => p.id === req.params.provider);
  if (!provider) return res.status(404).json({ error: `Unknown provider: ${req.params.provider}` });

  res.json(provider);
});

module.exports = router;
