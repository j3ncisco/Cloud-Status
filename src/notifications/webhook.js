'use strict';

const db = require('../db');

const TIMEOUT_MS = 5000;

async function sendWebhookAlerts(events) {
  const { rows } = await db.query('SELECT url FROM webhooks WHERE enabled = TRUE');
  if (rows.length === 0) return;

  for (const event of events) {
    const emoji = event.status === 'outage' ? '😟' : event.status === 'degraded' ? '😐' : '😊';
    const actionVerb = event.type === 'NEW' ? 'New incident' : event.type === 'RESOLVED' ? 'Resolved' : 'Status update';

    const payload = {
      // Slack-compatible top-level text
      text: `${emoji} *${event.provider.toUpperCase()} — ${actionVerb}*: ${event.title} (${event.status})`,
      event,
    };

    for (const { url } of rows) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok) {
          console.warn(`[notifications/webhook] ${url} responded ${res.status}`);
        }
      } catch (err) {
        console.error('[notifications/webhook] Failed to POST:', err.message);
      }
    }
  }
}

module.exports = { sendWebhookAlerts };
