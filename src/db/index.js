'use strict';

const { Pool } = require('pg');
const config = require('../config');
const { connectionString, sslOption } = require('./connection');

const pool = new Pool({
  connectionString: connectionString(config.databaseUrl, config.nodeEnv),
  ssl: sslOption(config.nodeEnv),
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('[db] Unexpected pool error:', err.message);
});

module.exports = pool;
