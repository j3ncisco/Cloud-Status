// Scheduled maintenance, shown in its own section below the provider cards.
// Only upcoming or in-progress windows arrive from the API.

import { el, clear, formatTime } from './ui.js';

const startOf = (m) => (m.starts ? new Date(m.starts).getTime() : Infinity);

function windowText(m) {
  if (!m.starts) return '';
  const from = formatTime(m.starts);
  return m.ends ? `${from} – ${formatTime(m.ends)}` : from;
}

export function render(providers) {
  const section = document.getElementById('maintenance');
  if (!section) return;
  clear(section);

  const rows = providers
    .flatMap((p) => (p.maintenance || []).map((m) => ({ ...m, provider: p.name })))
    .sort((a, b) => startOf(a) - startOf(b));

  section.appendChild(el('h2', {}, '🔧 Scheduled Maintenance'));

  if (rows.length === 0) {
    section.appendChild(el('p', { class: 'maint-empty' }, 'No upcoming maintenance.'));
    return;
  }

  section.appendChild(
    el('ul', { class: 'maint-list' },
      ...rows.map((m) =>
        el('li', { class: 'maint-item' },
          el('span', { class: 'maint-provider' }, m.provider),
          el('span', { class: 'maint-title' }, m.title),
          el('span', { class: 'maint-when' }, windowText(m)),
        )
      ),
    ),
  );
}
