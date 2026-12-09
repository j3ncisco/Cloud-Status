// Renders a single provider card with incident list and collapsible region table.
// Incidents can be marked "doesn't affect me" (hidden) or unhidden; on change an
// `incidents-changed` event is dispatched on document so the app can refresh.

import { el, clear, formatTime, pillClass, showToast } from './ui.js';
import { hideIncident, unhideIncident } from './api.js';

function notifyChanged() {
  document.dispatchEvent(new CustomEvent('incidents-changed'));
}

async function onHide(providerName, providerId, inc, button) {
  const ok = window.confirm(
    `Confirm that this ${providerName} incident does not affect you?\n\n` +
    `"${inc.title}"\n\n` +
    'It will be excluded from your Overall Cloud Health Status, you won’t get alerts for it, ' +
    'and it will be marked as manually hidden in the incident history. You can unhide it at any time.'
  );
  if (!ok) return;
  button.disabled = true;
  try {
    await hideIncident(providerId, String(inc.id));
    showToast('Incident hidden — Overall Cloud Health updated.', 'success');
    notifyChanged();
  } catch (err) {
    button.disabled = false;
    showToast('Could not hide incident: ' + err.message, 'error');
  }
}

async function onUnhide(providerId, inc, button) {
  button.disabled = true;
  try {
    await unhideIncident(providerId, String(inc.id));
    showToast('Incident restored to your Overall Cloud Health.', 'success');
    notifyChanged();
  } catch (err) {
    button.disabled = false;
    showToast('Could not unhide incident: ' + err.message, 'error');
  }
}

function renderIncident(provider, inc) {
  const actionBtn = el('button', {
    class: inc.hidden ? 'incident-action unhide' : 'incident-action hide',
    type: 'button',
  }, inc.hidden ? 'Unhide' : 'Doesn’t affect me');
  actionBtn.addEventListener('click', () =>
    inc.hidden ? onUnhide(provider.id, inc, actionBtn) : onHide(provider.name, provider.id, inc, actionBtn)
  );

  return el('li', { class: `incident-item ${inc.status}${inc.hidden ? ' is-hidden' : ''}` },
    el('div', { class: 'incident-title' },
      inc.hidden ? el('span', { class: 'badge-hidden' }, 'Hidden') : null,
      inc.title,
    ),
    el('div', { class: 'incident-meta' },
      inc.affectedRegions?.length ? inc.affectedRegions.join(', ') : '',
      inc.startedAt ? ` · ${formatTime(inc.startedAt)}` : '',
      inc.hidden && inc.hiddenAt ? ` · hidden ${formatTime(inc.hiddenAt)}` : '',
    ),
    el('div', { class: 'incident-actions' }, actionBtn),
  );
}

export function render(provider) {
  const { id, name, status, activeIncidents, regions, lastChecked } = provider;
  // Header reflects the user's personal view; note the provider's own status if different.
  const personal = provider.personal || { status, emoji: provider.emoji };

  const header = el('div', { class: 'card-header' },
    el('span', { class: 'card-emoji' }, personal.emoji),
    el('span', { class: 'card-title' }, name),
    el('span', { class: pillClass(personal.status) }, personal.status),
  );

  const reportedNote = personal.status !== status
    ? el('div', { class: 'card-reported' }, `Provider reports: ${status} (hidden incidents excluded)`)
    : null;

  let body;
  if (!activeIncidents || activeIncidents.length === 0) {
    body = el('div', { class: 'card-body' }, el('p', { class: 'no-incidents' }, 'No active incidents.'));
  } else {
    // Visible incidents first, hidden ones after.
    const sorted = [...activeIncidents].sort((a, b) => Number(!!a.hidden) - Number(!!b.hidden));
    body = el('div', { class: 'card-body' },
      el('ul', { class: 'incident-list' }, ...sorted.map((inc) => renderIncident(provider, inc))),
    );
  }

  // Collapsible regions
  let regionsSection = null;
  if (regions && regions.length > 0) {
    const table = el('table', { class: 'regions-table' },
      ...regions.map((r) =>
        el('tr', {},
          el('td', {}, `${r.emoji} ${r.label || r.id}`),
          el('td', {}, r.status),
        )
      )
    );

    const toggle = el('button', {
      class: 'regions-toggle',
      'aria-expanded': 'false',
    },
      `${regions.length} region${regions.length !== 1 ? 's' : ''}`,
      el('span', { class: 'arrow' }, '▾'),
    );

    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      table.classList.toggle('open', !expanded);
    });

    regionsSection = el('div', {}, toggle, table);
  }

  const footer = el('div', { class: 'card-footer' },
    `Last checked: ${formatTime(lastChecked)}`
  );

  return el('div', { class: 'provider-card', id: `card-${id}` },
    header, reportedNote, body, regionsSection, footer,
  );
}

export function renderAll(providers) {
  const grid = document.getElementById('providers');
  clear(grid);
  for (const p of providers) {
    grid.appendChild(render(p));
  }
}
