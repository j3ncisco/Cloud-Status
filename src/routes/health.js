'use strict';

const express = require('express');

const router = express.Router();

router.get('/', (_req, res) => {
  res.json({ status: 'ok', uptime: Math.floor(process.uptime()) });
});

module.exports = router;
