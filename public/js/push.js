// Service worker registration and browser push subscription management.

import { getVapidKey, subscribePush, unsubscribePush } from './api.js';
import { showToast } from './ui.js';

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

let swRegistration = null;

export async function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  try {
    swRegistration = await navigator.serviceWorker.register('/sw.js');
  } catch (err) {
    console.warn('[push] SW registration failed:', err.message);
  }
}

export async function getCurrentSubscription() {
  if (!swRegistration) return null;
  return swRegistration.pushManager.getSubscription();
}

export async function subscribe(btn) {
  if (!swRegistration) { showToast('Push not supported in this browser.', 'error'); return; }

  try {
    const { publicKey } = await getVapidKey();
    const sub = await swRegistration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
    await subscribePush({ endpoint: sub.endpoint, keys: { p256dh: sub.toJSON().keys.p256dh, auth: sub.toJSON().keys.auth } });
    btn?.classList.add('subscribed');
    if (btn) btn.textContent = '🔔 Push notifications enabled';
    showToast('Push notifications enabled!', 'success');
  } catch (err) {
    showToast('Could not enable push: ' + err.message, 'error');
  }
}

export async function unsubscribe(btn) {
  const sub = await getCurrentSubscription();
  if (!sub) return;
  try {
    await unsubscribePush(sub.endpoint);
    await sub.unsubscribe();
    btn?.classList.remove('subscribed');
    if (btn) btn.textContent = '🔕 Enable push notifications';
    showToast('Push notifications disabled.', 'info');
  } catch (err) {
    showToast('Could not disable push: ' + err.message, 'error');
  }
}
