'use strict';

const { sendEmailAlerts } = require('./email');
const { sendPushAlerts } = require('./push');
const { sendWebhookAlerts } = require('./webhook');

async function notify(events) {
  if (!events || events.length === 0) return;
  await Promise.allSettled([
    sendEmailAlerts(events),
    sendPushAlerts(events),
    sendWebhookAlerts(events),
  ]);
}

module.exports = { notify };
