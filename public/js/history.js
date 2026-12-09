// Incident history list with provider/status filters and 10-per-page pagination.

import { el, clear, formatTime, showToast } from './ui.js';
import { fetchHistory, unhideIncident } from './api.js';

const PAGE_SIZE = 10;
const STATUS_EMOJI = { operational: '😊', degraded: '😐', outage: '😟', unknown: '❓' };

let currentPage = 1;
let currentParams = {};
let totalPages = 1;

async function onUnhide(incident, button) {
  button.disabled = true;
  try {
    await unhideIncident(incident.provider, String(incident.incidentId));
    showToast('Incident unhidden — included in Overall Cloud Health again.', 'success');
    document.dispatchEvent(new CustomEvent('incidents-changed'));
  } catch (err) {
    button.disabled = false;
    showToast('Could not unhide incident: ' + err.message, 'error');
  }
}

function renderItem(incident) {
  const emoji = STATUS_EMOJI[incident.status] || '❓';
  const hidden = !!incident.hiddenAt;

  let unhideBtn = null;
  if (hidden) {
    unhideBtn = el('button', { class: 'incident-action', type: 'button' }, 'Unhide');
    unhideBtn.addEventListener('click', () => onUnhide(incident, unhideBtn));
  }

  return el('li', { class: `history-item ${incident.status}${hidden ? ' is-hidden' : ''}` },
    el('span', { class: 'history-emoji' }, emoji),
    el('div', { class: 'history-body' },
      el('div', { class: 'history-title' },
        hidden ? el('span', { class: 'badge-hidden' }, 'Hidden') : null,
        el('span', { class: 'history-title-text' },
          incident.url
            ? el('a', { href: incident.url, target: '_blank', rel: 'noopener' }, incident.title)
            : incident.title
        ),
      ),
      el('div', { class: 'history-meta' },
        `${incident.provider.toUpperCase()} · ${incident.status}`,
        incident.startedAt   ? ` · Started ${formatTime(Number(incident.startedAt))}`   : '',
        incident.resolvedAt  ? ` · Resolved ${formatTime(Number(incident.resolvedAt))}` : ' · Ongoing',
        hidden ? ` · Hidden ${formatTime(incident.hiddenAt)}` : '',
      ),
    ),
    unhideBtn,
  );
}

function renderPager() {
  const pager = document.getElementById('history-pager');
  if (!pager) return;
  clear(pager);
  if (totalPages <= 1) return;

  const prev = el('button', { class: 'load-more-btn', type: 'button' }, '← Newer');
  const next = el('button', { class: 'load-more-btn', type: 'button' }, 'Older →');
  prev.disabled = currentPage <= 1;
  next.disabled = currentPage >= totalPages;
  prev.addEventListener('click', () => goToPage(currentPage - 1));
  next.addEventListener('click', () => goToPage(currentPage + 1));

  pager.appendChild(prev);
  pager.appendChild(el('span', { class: 'pager-info' }, `Page ${currentPage} of ${totalPages}`));
  pager.appendChild(next);
}

async function fetchPage(page) {
  try {
    const data = await fetchHistory({ page, limit: PAGE_SIZE, ...currentParams });
    currentPage = page;
    totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

    const list = document.getElementById('history-list');
    clear(list);
    if (data.incidents.length === 0) {
      list.appendChild(el('li', { class: 'maint-empty' }, 'No incidents match these filters.'));
    }
    for (const inc of data.incidents) {
      list.appendChild(renderItem(inc));
    }
    renderPager();
  } catch (err) {
    showToast('Failed to load history: ' + err.message, 'error');
  }
}

function goToPage(page) {
  if (page < 1 || page > totalPages) return;
  fetchPage(page);
  document.getElementById('history')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/** Reload the current page with the current filters (e.g. after hiding an incident). */
export function reload() {
  return fetchPage(currentPage);
}

/** Apply new filters and show the first page. */
export function load(params = {}) {
  currentParams = params;
  return fetchPage(1);
}

export function init() {
  const providerSel = document.getElementById('history-provider');
  const statusSel   = document.getElementById('history-status');

  function getFilters() {
    const params = {};
    if (providerSel.value) params.provider = providerSel.value;
    if (statusSel.value)   params.status   = statusSel.value;
    return params;
  }

  providerSel?.addEventListener('change', () => load(getFilters()));
  statusSel?.addEventListener('change',   () => load(getFilters()));

  load();
}
