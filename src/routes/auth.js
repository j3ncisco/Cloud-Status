'use strict';

// Lets the dashboard check a token before storing it.

const express = require('express');
const requireAdmin = require('../middleware/requireAdmin');

const router = express.Router();

router.get('/check', requireAdmin, (_req, res) => res.json({ ok: true }));

module.exports = router;
