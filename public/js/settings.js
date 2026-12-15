// Settings drawer: email recipients, webhooks, push subscriptions.

import { el, clear, showToast } from './ui.js';
import * as api from './api.js';
import * as push from './push.js';

// ── Helpers ───────────────────────────────────────────────────────────────────

function renderList(container, items, renderItem) {
  clear(container);
  if (items.length === 0) {
    container.appendChild(el('li', { class: 'settings-list-item' }, el('span', {}, 'None added yet.')));
  } else {
    for (const item of items) container.appendChild(renderItem(item));
  }
}

// ── Email section ─────────────────────────────────────────────────────────────

async function loadEmails(listEl) {
  try {
    const items = await api.fetchEmails();
    renderList(listEl, items, (item) => {
      const li = el('li', { class: 'settings-list-item' },
        el('span', {}, item.address),
        el('button', { class: 'btn-delete', title: 'Remove', onclick: async () => {
          await api.deleteEmail(item.id);
          showToast('Email removed.', 'info');
          loadEmails(listEl);
        }}, '✕'),
      );
      return li;
    });
  } catch (err) { showToast(err.message, 'error'); }
}

// ── Webhook section ───────────────────────────────────────────────────────────

async function loadWebhooks(listEl) {
  try {
    const items = await api.fetchWebhooks();
    renderList(listEl, items, (item) => {
      return el('li', { class: 'settings-list-item' },
        el('span', {}, `${item.label}: ${item.url}`),
        el('button', { class: 'btn-delete', title: 'Remove', onclick: async () => {
          await api.deleteWebhook(item.id);
          showToast('Webhook removed.', 'info');
          loadWebhooks(listEl);
        }}, '✕'),
      );
    });
  } catch (err) { showToast(err.message, 'error'); }
}

// ── Push section ──────────────────────────────────────────────────────────────

async function initPushButton(btn) {
  const sub = await push.getCurrentSubscription();
  if (sub) {
    btn.textContent = '🔔 Push notifications enabled';
    btn.classList.add('subscribed');
  } else {
    btn.textContent = '🔕 Enable push notifications';
    btn.classList.remove('subscribed');
  }

  btn.onclick = async () => {
    if (btn.classList.contains('subscribed')) {
      await push.unsubscribe(btn);
    } else {
      await push.subscribe(btn);
    }
  };
}

// ── Open / close ──────────────────────────────────────────────────────────────

// ── Admin sign-in ─────────────────────────────────────────────────────────────

function renderAdminState() {
  const signedIn = Boolean(api.getAdminToken());
  document.getElementById('admin-form').hidden = signedIn;
  document.getElementById('admin-signed-in').hidden = !signedIn;
  return signedIn;
}

function signedOutList(listEl) {
  clear(listEl);
  listEl.appendChild(el('li', { class: 'settings-list-item' }, el('span', {}, 'Sign in to view.')));
}

export function init() {
  const overlay = document.getElementById('settings-overlay');
  const panel   = document.getElementById('settings-panel');

  const emailList   = document.getElementById('email-list');
  const webhookList = document.getElementById('webhook-list');
  const pushBtn     = document.getElementById('push-btn');

  document.getElementById('settings-btn')?.addEventListener('click', openPanel);
  document.getElementById('settings-close')?.addEventListener('click', closePanel);
  overlay?.addEventListener('click', closePanel);

  // Email form
  document.getElementById('email-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('email-input');
    try {
      await api.addEmail(input.value.trim());
      input.value = '';
      showToast('Email added.', 'success');
      loadEmails(emailList);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Webhook form
  document.getElementById('webhook-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const labelInput = document.getElementById('webhook-label');
    const urlInput   = document.getElementById('webhook-url');
    try {
      await api.addWebhook(labelInput.value.trim(), urlInput.value.trim());
      labelInput.value = ''; urlInput.value = '';
      showToast('Webhook added.', 'success');
      loadWebhooks(webhookList);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  function loadLists() {
    if (renderAdminState()) {
      loadEmails(emailList);
      loadWebhooks(webhookList);
    } else {
      signedOutList(emailList);
      signedOutList(webhookList);
    }
  }

  document.getElementById('admin-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('admin-token');
    const token = input.value.trim();
    try {
      if (!(await api.checkAdminToken(token))) {
        showToast('That token was not accepted.', 'error');
        return;
      }
      api.setAdminToken(token);
      input.value = '';
      showToast('Signed in.', 'success');
      loadLists();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('admin-signout')?.addEventListener('click', () => {
    api.clearAdminToken();
    showToast('Signed out.', 'info');
    loadLists();
  });

  function openPanel() {
    overlay.classList.add('open');
    panel.classList.add('open');
    loadLists();
    if (pushBtn) initPushButton(pushBtn);
  }

  function closePanel() {
    overlay.classList.remove('open');
    panel.classList.remove('open');
  }
}
