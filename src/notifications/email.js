'use strict';

const nodemailer = require('nodemailer');
const config = require('../config');
const db = require('../db');

let transporter = null;

function getTransporter() {
  if (!transporter && config.smtp.host) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
    });
  }
  return transporter;
}

// Alert emails are sent by the server, which can't know the reader's time
// zone, so times are written in the team's local (Pacific) time, with no label.
const LOCAL_TIME_ZONE = 'America/Los_Angeles';

function formatLocalTime(ts) {
  return new Date(ts).toLocaleString('en-US', {
    timeZone: LOCAL_TIME_ZONE,
    month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).replace(' at ', ' ');
}

const TYPE_LABEL = { NEW: 'New Incident', CHANGED: 'Status Update', RESOLVED: 'Resolved' };

async function sendEmailAlerts(events) {
  const transport = getTransporter();
  if (!transport) return; // SMTP not configured

  const { rows } = await db.query(
    'SELECT address FROM email_recipients WHERE enabled = TRUE'
  );
  if (rows.length === 0) return;

  for (const event of events) {
    const emoji = event.status === 'outage' ? '😟' : event.status === 'degraded' ? '😐' : '😊';
    const subject = `[${emoji} ${event.provider.toUpperCase()}] ${TYPE_LABEL[event.type]}: ${event.title}`;
    const text = [
      `Provider: ${event.provider.toUpperCase()}`,
      `Type: ${TYPE_LABEL[event.type]}`,
      `Status: ${event.status}`,
      event.previousStatus ? `Previous status: ${event.previousStatus}` : null,
      `Affected regions: ${event.affectedRegions.join(', ') || 'Unknown'}`,
      event.url ? `Details: ${event.url}` : null,
      `Detected at: ${formatLocalTime(event.detectedAt)}`,
    ].filter(Boolean).join('\n');

    const to = rows.map((r) => r.address).join(', ');
    try {
      await transport.sendMail({ from: config.smtp.from, to, subject, text });
    } catch (err) {
      console.error('[notifications/email] Failed to send:', err.message);
    }
  }
}

module.exports = { sendEmailAlerts, formatLocalTime };
