// Informational, a collapsed section below Resolved Incidents:
//  - Vendor notices: routine posts that aren't incidents (e.g. ICE tips,
//    new programs), newest first.
//  - Scheduled maintenance: upcoming or in-progress windows, 10 per page.

import { el, clear, formatTime } from './ui.js';

const PAGE_SIZE = 10;
let rows = [];
let notices = [];
let page = 1;

const startOf = (m) => (m.starts ? new Date(m.starts).getTime() : Infinity);

function windowText(m) {
  if (!m.starts) return '';
  const from = formatTime(m.starts);
  return m.ends ? `${from} – ${formatTime(m.ends)}` : from;
}

const tag = (kind, text) => el('span', { class: `maint-tag ${kind}` }, text);

function noticeItem(n) {
  const title = n.url
    ? el('a', { href: n.url, target: '_blank', rel: 'noopener', title: 'Open the vendor\u2019s status page' }, n.title, ' \u2197')
    : n.title;
  return el('li', { class: 'maint-item' },
    el('span', { class: 'maint-provider' }, n.provider),
    el('span', { class: 'maint-title' }, tag('notice', 'Notice'), title),
    el('span', { class: 'maint-when' }, n.posted ? `Posted ${formatTime(n.posted)}` : ''),
  );
}

function draw() {
  const body = document.getElementById('maintenance-body');
  if (!body) return;
  clear(body);

  if (rows.length === 0 && notices.length === 0) {
    body.appendChild(el('p', { class: 'maint-empty' }, 'No vendor notices or upcoming maintenance.'));
    return;
  }

  if (notices.length) {
    body.appendChild(el('div', { class: 'maint-group' }, 'Vendor notices'));
    body.appendChild(el('ul', { class: 'maint-list' }, ...notices.map(noticeItem)));
  }
  if (rows.length === 0) return;
  body.appendChild(el('div', { class: 'maint-group' }, 'Scheduled maintenance'));

  const totalPages = Math.ceil(rows.length / PAGE_SIZE);
  const start = (page - 1) * PAGE_SIZE;

  body.appendChild(
    el('ul', { class: 'maint-list' },
      ...rows.slice(start, start + PAGE_SIZE).map((m) =>
        el('li', { class: 'maint-item' },
          el('span', { class: 'maint-provider' }, m.provider),
          el('span', { class: 'maint-title' }, tag('maint', 'Maintenance'), m.title),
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

  notices = providers
    .flatMap((p) => (p.notices || []).map((n) => ({ ...n, provider: p.name })))
    .sort((a, b) => (b.posted || 0) - (a.posted || 0));

  if (count) {
    const parts = [];
    if (notices.length) parts.push(`${notices.length} notice${notices.length === 1 ? '' : 's'}`);
    if (rows.length) parts.push(`${rows.length} upcoming maintenance`);
    count.textContent = parts.length ? `(${parts.join(', ')})` : '';
  }
  if (page > Math.max(1, Math.ceil(rows.length / PAGE_SIZE))) page = 1;
  draw();
}
