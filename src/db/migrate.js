'use strict';

const pool = require('./index');

const SQL = `
  CREATE TABLE IF NOT EXISTS snapshots (
    id           SERIAL PRIMARY KEY,
    provider     TEXT    NOT NULL,
    fetched_at   BIGINT  NOT NULL,
    raw_json     JSONB   NOT NULL,
    health_score REAL    NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_snapshots ON snapshots(provider, fetched_at DESC);

  CREATE TABLE IF NOT EXISTS incidents (
    id               SERIAL PRIMARY KEY,
    provider         TEXT   NOT NULL,
    incident_id      TEXT   NOT NULL,
    title            TEXT   NOT NULL,
    status           TEXT   NOT NULL,
    affected_regions JSONB  NOT NULL DEFAULT '[]',
    started_at       BIGINT,
    resolved_at      BIGINT,
    last_updated_at  BIGINT NOT NULL,
    url              TEXT,
    UNIQUE(provider, incident_id)
  );
  CREATE INDEX IF NOT EXISTS idx_incidents ON incidents(provider, started_at DESC);
  CREATE INDEX IF NOT EXISTS idx_incidents_open ON incidents(resolved_at) WHERE resolved_at IS NULL;

  -- Set when the user marks an incident as not affecting them.
  ALTER TABLE incidents ADD COLUMN IF NOT EXISTS hidden_at BIGINT;
  -- Hiding only applies to open incidents.
  UPDATE incidents SET hidden_at = NULL WHERE resolved_at IS NOT NULL AND hidden_at IS NOT NULL;
  CREATE INDEX IF NOT EXISTS idx_incidents_resolved ON incidents(resolved_at DESC) WHERE resolved_at IS NOT NULL;

  CREATE TABLE IF NOT EXISTS email_recipients (
    id         TEXT    PRIMARY KEY DEFAULT gen_random_uuid()::text,
    address    TEXT    NOT NULL UNIQUE,
    enabled    BOOLEAN NOT NULL DEFAULT TRUE,
    created_at BIGINT  NOT NULL
  );

  CREATE TABLE IF NOT EXISTS webhooks (
    id         TEXT    PRIMARY KEY DEFAULT gen_random_uuid()::text,
    label      TEXT    NOT NULL,
    url        TEXT    NOT NULL UNIQUE,
    enabled    BOOLEAN NOT NULL DEFAULT TRUE,
    created_at BIGINT  NOT NULL
  );

  CREATE TABLE IF NOT EXISTS push_subscriptions (
    id         TEXT   PRIMARY KEY DEFAULT gen_random_uuid()::text,
    endpoint   TEXT   NOT NULL UNIQUE,
    p256dh     TEXT   NOT NULL,
    auth       TEXT   NOT NULL,
    created_at BIGINT NOT NULL
  );
`;

async function migrate() {
  const client = await pool.connect();
  try {
    await client.query(SQL);
    console.log('[db] Migrations applied successfully.');
  } finally {
    client.release();
  }
}

module.exports = migrate;

// Allow running directly: node src/db/migrate.js
if (require.main === module) {
  migrate()
    .then(() => process.exit(0))
    .catch((err) => { console.error('[db] Migration failed:', err); process.exit(1); });
}
