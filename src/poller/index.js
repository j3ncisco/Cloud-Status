'use strict';

const cron = require('node-cron');
const { fetchAll } = require('../fetchers');
const { normalise, incidentKey } = require('../normaliser');
const { loadHiddenMap } = require('../db/hiddenIncidents');
const { computeDiff, seedFromDB } = require('./diffEngine');
const { notify } = require('../notifications');
const db = require('../db');
const config = require('../config');

let lastResult = null;

async function poll() {
  try {
    const raw = await fetchAll();
    const normalised = normalise(raw);
    lastResult = normalised;

    // Detect changes and fire notifications
    const events = computeDiff(normalised.providers);
    if (events.length > 0) {
      await notify(await withoutHidden(events));
      await persistEvents(normalised, events);
    } else {
      await persistSnapshot(normalised);
    }
  } catch (err) {
    console.error('[poller] Poll cycle error:', err.message);
  }
}

// Don't alert on incidents the user marked as not affecting them.
async function withoutHidden(events) {
  try {
    const hidden = await loadHiddenMap();
    return events.filter((e) => !hidden.has(incidentKey(e.provider, e.incidentId)));
  } catch (err) {
    console.warn('[poller] Could not load hidden incidents; notifying for all:', err.message);
    return events;
  }
}

async function persistSnapshot(normalised) {
  const promises = normalised.providers.map((p) =>
    db.query(
      'INSERT INTO snapshots(provider, fetched_at, raw_json, health_score) VALUES($1,$2,$3,$4)',
      [p.id, normalised.polledAt, JSON.stringify(p), p.score]
    ).catch((e) => console.error('[poller] Snapshot insert error:', e.message))
  );
  await Promise.all(promises);
}

async function persistEvents(normalised, events) {
  await persistSnapshot(normalised);

  for (const event of events) {
    const resolvedAt = event.type === 'RESOLVED' ? Date.now() : null;
    await db.query(
      `INSERT INTO incidents(provider, incident_id, title, status, affected_regions, started_at, resolved_at, last_updated_at, url)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT(provider, incident_id) DO UPDATE SET
         status=EXCLUDED.status,
         affected_regions=EXCLUDED.affected_regions,
         resolved_at=EXCLUDED.resolved_at,
         last_updated_at=EXCLUDED.last_updated_at,
         hidden_at=CASE WHEN EXCLUDED.resolved_at IS NULL THEN incidents.hidden_at END`,
      [
        event.provider,
        event.incidentId,
        event.title,
        event.status,
        JSON.stringify(event.affectedRegions || []),
        event.type === 'NEW' ? event.detectedAt : undefined,
        resolvedAt,
        Date.now(),
        event.url,
      ]
    ).catch((e) => console.error('[poller] Incident upsert error:', e.message));
  }

  await clearResolvedHidden();
}

// Hiding only matters while an incident is open (it is left out of Overall
// Cloud Health). Once resolved, drop the flag. Also tidies rows that resolved
// before this rule existed.
async function clearResolvedHidden() {
  await db.query(
    'UPDATE incidents SET hidden_at = NULL WHERE resolved_at IS NOT NULL AND hidden_at IS NOT NULL'
  ).catch((e) => console.error('[poller] Clear resolved hidden error:', e.message));
}

// Seed the diff engine from open incidents in the DB so a fresh process
// (server restart, or every serverless cron invocation) doesn't re-announce
// already-known incidents as NEW. Returns false if the DB is unreachable.
async function seedOpenIncidents() {
  try {
    const { rows } = await db.query('SELECT * FROM incidents WHERE resolved_at IS NULL');
    seedFromDB(rows);
    return true;
  } catch (e) {
    console.warn('[poller] Could not seed from DB:', e.message);
    return false;
  }
}

async function start() {
  await seedOpenIncidents();

  // Run immediately on startup, then on schedule
  await poll();

  const schedule = `*/${config.pollIntervalSeconds} * * * * *`;
  // node-cron supports seconds in 6-part cron; use minutes if interval >= 60
  const cronExpr = config.pollIntervalSeconds >= 60
    ? `*/${Math.floor(config.pollIntervalSeconds / 60)} * * * *`
    : `*/${config.pollIntervalSeconds} * * * * *`;

  cron.schedule(cronExpr, poll);
  console.log(`[poller] Polling every ${config.pollIntervalSeconds}s`);
}

function getLastResult() {
  return lastResult;
}

// On serverless (Vercel) each instance starts with an empty cache and the
// cron runs rarely, so fetch on demand when the cached result is missing or
// stale. Concurrent callers share one in-flight fetch. This path only
// fetches + normalises; notifications and persistence stay in poll().
//
// A fresh check waits on the slowest provider (sometimes 10s+), so a result
// that is past its TTL but under STALE_MAX_MS old is returned at once while a
// refresh runs in the background. Vercel's waitUntil keeps the function alive
// for that refresh; without it a paused refresh could time out on resume.
const STATUS_TTL_MS = 60 * 1000;
const STALE_MAX_MS = 10 * 60 * 1000;
let inflight = null;

function keepAlive(promise) {
  try {
    require('@vercel/functions').waitUntil(promise);
  } catch {
    // Not on Vercel or helper unavailable: the refresh simply runs in-process.
  }
}

function refresh() {
  if (!inflight) {
    inflight = fetchAll()
      .then((raw) => {
        lastResult = normalise(raw);
        return lastResult;
      })
      .catch((err) => {
        console.error('[poller] On-demand fetch error:', err.message);
        return lastResult; // serve stale data (or null) rather than fail
      })
      .finally(() => { inflight = null; });
  }
  return inflight;
}

async function getStatus() {
  const age = lastResult ? Date.now() - lastResult.polledAt : Infinity;
  if (age < STATUS_TTL_MS) return lastResult;
  if (age < STALE_MAX_MS) {
    keepAlive(refresh());
    return lastResult;
  }
  return refresh();
}

module.exports = { start, poll, seedOpenIncidents, getLastResult, getStatus, STATUS_TTL_MS, STALE_MAX_MS };
