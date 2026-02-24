'use strict';

const webpush = require('web-push');
const db = require('../db');

async function sendPushAlerts(events) {
  const { rows } = await db.query('SELECT id, endpoint, p256dh, auth FROM push_subscriptions');
  if (rows.length === 0) return;

  for (const event of events) {
    const payload = JSON.stringify({
      title: `${event.provider.toUpperCase()}: ${event.title}`,
      body: `Status: ${event.status}${event.previousStatus ? ` (was ${event.previousStatus})` : ''}`,
      url: event.url || '/',
      type: event.type,
    });

    for (const sub of rows) {
      const subscription = {
        endpoint: sub.endpoint,
        keys: { p256dh: sub.p256dh, auth: sub.auth },
      };
      try {
        await webpush.sendNotification(subscription, payload);
      } catch (err) {
        if (err.statusCode === 410) {
          // Subscription expired — remove it
          await db.query('DELETE FROM push_subscriptions WHERE id = $1', [sub.id]);
          console.log('[notifications/push] Removed expired subscription:', sub.endpoint.slice(0, 40));
        } else {
          console.error('[notifications/push] Failed to send:', err.message);
        }
      }
    }
  }
}

module.exports = { sendPushAlerts };
