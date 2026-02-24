// Renders a single provider card with incident list and collapsible region table.

import { el, clear, formatTime, pillClass } from './ui.js';

export function render(provider) {
  const { id, name, status, emoji, activeIncidents, regions, lastChecked } = provider;

  // Header
  const header = el('div', { class: 'card-header' },
    el('span', { class: 'card-emoji' }, emoji),
    el('span', { class: 'card-title' }, name),
    el('span', { class: pillClass(status) }, status),
  );

  // Incidents body
  let body;
  if (!activeIncidents || activeIncidents.length === 0) {
    body = el('div', { class: 'card-body' }, el('p', { class: 'no-incidents' }, 'No active incidents.'));
  } else {
    const items = activeIncidents.map((inc) =>
      el('li', { class: `incident-item ${status}` },
        el('div', { class: 'incident-title' }, inc.title),
        el('div', { class: 'incident-meta' },
          inc.affectedRegions?.length ? inc.affectedRegions.join(', ') : '',
          inc.startedAt ? ` · ${formatTime(inc.startedAt)}` : '',
        ),
      )
    );
    body = el('div', { class: 'card-body' }, el('ul', { class: 'incident-list' }, ...items));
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

  // Footer
  const footer = el('div', { class: 'card-footer' },
    `Last checked: ${formatTime(lastChecked)}`
  );

  const card = el('div', { class: 'provider-card', id: `card-${id}` },
    header, body,
    ...(regionsSection ? [regionsSection] : []),
    footer,
  );

  return card;
}

export function renderAll(providers) {
  const grid = document.getElementById('providers');
  clear(grid);
  for (const p of providers) {
    grid.appendChild(render(p));
  }
}
