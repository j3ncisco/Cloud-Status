// Renders a single provider card with incident list and collapsible region table.
// The API already excludes hidden incidents. Each incident can be hidden
// ("Doesn't affect me"); unhiding happens in Incident History. On change an
// `incidents-changed` event is dispatched on document so the app can refresh.

import { el, clear, formatTime, pillClass, showToast, staleBadge } from './ui.js';
import { hideIncident } from './api.js';
import { statusPageLink } from './sources.js';

async function onHide(providerId, inc, button) {
  button.disabled = true;
  try {
    await hideIncident(providerId, String(inc.id));
    showToast('Incident hidden. You can unhide it in Current Incidents.', 'success');
    document.dispatchEvent(new CustomEvent('incidents-changed'));
  } catch (err) {
    button.disabled = false;
    showToast('Could not hide incident: ' + err.message, 'error');
  }
}

function renderIncident(provider, inc) {
  const hideBtn = el('button', { class: 'incident-action', type: 'button' }, 'Doesn’t affect me');
  hideBtn.addEventListener('click', () => onHide(provider.id, inc, hideBtn));

  return el('li', { class: `incident-item ${inc.status}${inc.stale ? ' is-stale' : ''}` },
    el('div', { class: 'incident-title' }, inc.title),
    inc.detail ? el('div', { class: 'incident-detail' }, inc.detail) : null,
    staleBadge(inc),
    el('div', { class: 'incident-meta' },
      inc.affectedRegions?.length ? inc.affectedRegions.join(', ') : '',
      inc.startedAt ? ` · ${formatTime(inc.startedAt)}` : '',
    ),
    el('div', { class: 'incident-actions' }, hideBtn),
  );
}

export function render(provider) {
  const { id, name, status, emoji, activeIncidents, regions, lastChecked } = provider;

  const header = el('div', { class: 'card-header' },
    el('span', { class: 'card-emoji' }, emoji),
    el('span', { class: 'card-title' }, statusPageLink(id, name)),
    el('span', { class: pillClass(status) }, status),
  );

  let body;
  if (!activeIncidents || activeIncidents.length === 0) {
    body = el('div', { class: 'card-body' }, el('p', { class: 'no-incidents' }, 'No active incidents.'));
  } else {
    body = el('div', { class: 'card-body' },
      el('ul', { class: 'incident-list' }, ...activeIncidents.map((inc) => renderIncident(provider, inc))),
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
    header, body, regionsSection, footer,
  );
}

export function renderAll(providers) {
  const grid = document.getElementById('providers');
  clear(grid);
  for (const p of providers) {
    grid.appendChild(render(p));
  }
}
