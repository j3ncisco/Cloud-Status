// Scheduled maintenance, in a collapsed section below Incident History.
// Only upcoming or in-progress windows arrive from the API. Shows 10 per page.

import { el, clear, formatTime } from './ui.js';

const PAGE_SIZE = 10;
let rows = [];
let page = 1;

const startOf = (m) => (m.starts ? new Date(m.starts).getTime() : Infinity);

function windowText(m) {
  if (!m.starts) return '';
  const from = formatTime(m.starts);
  return m.ends ? `${from} – ${formatTime(m.ends)}` : from;
}

function draw() {
  const body = document.getElementById('maintenance-body');
  if (!body) return;
  clear(body);

  if (rows.length === 0) {
    body.appendChild(el('p', { class: 'maint-empty' }, 'No upcoming maintenance.'));
    return;
  }

  const totalPages = Math.ceil(rows.length / PAGE_SIZE);
  const start = (page - 1) * PAGE_SIZE;

  body.appendChild(
    el('ul', { class: 'maint-list' },
      ...rows.slice(start, start + PAGE_SIZE).map((m) =>
        el('li', { class: 'maint-item' },
          el('span', { class: 'maint-provider' }, m.provider),
          el('span', { class: 'maint-title' }, m.title),
          el('span', { class: 'maint-when' }, windowText(m)),
        )
      ),
    ),
  );

  if (totalPages > 1) {
    const prev = el('button', { class: 'load-more-btn', type: 'button' }, '← Earlier');
    const next = el('button', { class: 'load-more-btn', type: 'button' }, 'Later →');
    prev.disabled = page <= 1;
    next.disabled = page >= totalPages;
    prev.addEventListener('click', () => { page -= 1; draw(); });
    next.addEventListener('click', () => { page += 1; draw(); });
    body.appendChild(el('nav', { class: 'pager', 'aria-label': 'Maintenance pages' },
      prev, el('span', { class: 'pager-info' }, `Page ${page} of ${totalPages}`), next));
  }
}

export function render(providers) {
  const count = document.getElementById('maintenance-count');

  rows = providers
    .flatMap((p) => (p.maintenance || []).map((m) => ({ ...m, provider: p.name })))
    .sort((a, b) => startOf(a) - startOf(b));

  if (count) count.textContent = rows.length ? `(${rows.length} upcoming)` : '';
  if (page > Math.max(1, Math.ceil(rows.length / PAGE_SIZE))) page = 1;
  draw();
}
