'use strict';

const express = require('express');
const path = require('path');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

const statusRouter   = require('./routes/status');
const historyRouter  = require('./routes/history');
const settingsRouter = require('./routes/settings');
const pushRouter     = require('./routes/push');
const cronRouter     = require('./routes/cron');
const healthRouter   = require('./routes/health');
const incidentsRouter = require('./routes/incidents');
const { configureWebPush } = require('./config/vapid');

// Configure here (not only in server.js) so serverless functions, which load
// app.js directly, can send push notifications too.
configureWebPush();

const app = express();

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc:  ["'self'"],
      styleSrc:   ["'self'", "'unsafe-inline'"],
      connectSrc: ["'self'"],
      workerSrc:  ["'self'"],
    },
  },
}));
app.use(cors());
app.use(morgan('dev'));
app.use(express.json());

app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/api/status',   statusRouter);
app.use('/api/history',  historyRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/push',     pushRouter);
app.use('/api/cron',     cronRouter);
app.use('/api/incidents', incidentsRouter);
app.use('/healthz',      healthRouter);

// Catch-all: serve the SPA for any unmatched route
app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// Centralised error handler
app.use((err, _req, res, _next) => {
  console.error('[app] Unhandled error:', err.message);
  res.status(500).json({ error: 'Internal server error.' });
});

module.exports = app;
