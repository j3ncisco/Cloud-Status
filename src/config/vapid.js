'use strict';

const webpush = require('web-push');
const config = require('./index');

function getVapidKeys() {
  const { publicKey, privateKey, subject } = config.vapid;
  if (!publicKey || !privateKey) {
    console.warn('[vapid] VAPID keys not set. Push notifications are disabled. Run: npm run vapid:generate');
    return null;
  }
  return { publicKey, privateKey, subject };
}

function configureWebPush() {
  const keys = getVapidKeys();
  if (!keys) return false;
  try {
    webpush.setVapidDetails(keys.subject, keys.publicKey, keys.privateKey);
    return true;
  } catch (err) {
    // Malformed keys must not take the whole app down; push just stays off.
    console.error('[vapid] Invalid VAPID configuration, push disabled:', err.message);
    return false;
  }
}

// Generate new VAPID keys when called directly: node src/config/vapid.js --generate
if (require.main === module && process.argv.includes('--generate')) {
  const keys = webpush.generateVAPIDKeys();
  console.log('Add these to your .env file:\n');
  console.log(`VAPID_PUBLIC_KEY=${keys.publicKey}`);
  console.log(`VAPID_PRIVATE_KEY=${keys.privateKey}`);
}

module.exports = { getVapidKeys, configureWebPush };
