// Incident history list with provider/status filters and load-more pagination.

import { el, clear, formatTime, showToast } from './ui.js';
import { fetchHistory } from './api.js';

const STATUS_EMOJI = { operational: '😊', degraded: '😐', outage: '😟', unknown: '❓' };

let currentPage = 1;
let currentParams = {};
let totalItems = 0;

function renderItem(incident) {
  const emoji = STATUS_EMOJI[incident.status] || '❓';
  return el('li', { class: `history-item ${incident.status}` },
    el('span', { class: 'history-emoji' }, emoji),
    el('div', { class: 'history-body' },
      el('div', { class: 'history-title' },
        incident.url
          ? el('a', { href: incident.url, target: '_blank', rel: 'noopener' }, incident.title)
          : incident.title
      ),
      el('div', { class: 'history-meta' },
        `${incident.provider.toUpperCase()} · ${incident.status}`,
        incident.startedAt   ? ` · Started ${formatTime(incident.startedAt)}`   : '',
        incident.resolvedAt  ? ` · Resolved ${formatTime(incident.resolvedAt)}` : ' · Ongoing',
      ),
    ),
  );
}

export async function load(params = {}, append = false) {
  currentParams = params;
  currentPage = append ? currentPage + 1 : 1;

  try {
    const data = await fetchHistory({ page: currentPage, limit: 25, ...params });
    totalItems = data.total;

    const list = document.getElementById('history-list');
    if (!append) clear(list);

    for (const inc of data.incidents) {
      list.appendChild(renderItem(inc));
    }

    const loadMoreBtn = document.getElementById('load-more-btn');
    if (loadMoreBtn) {
      const shown = (currentPage - 1) * 25 + data.incidents.length;
      loadMoreBtn.style.display = shown < totalItems ? 'block' : 'none';
    }
  } catch (err) {
    showToast('Failed to load history: ' + err.message, 'error');
  }
}

export function init() {
  const providerSel = document.getElementById('history-provider');
  const statusSel   = document.getElementById('history-status');
  const loadMoreBtn = document.getElementById('load-more-btn');

  function getFilters() {
    const params = {};
    if (providerSel.value) params.provider = providerSel.value;
    if (statusSel.value)   params.status   = statusSel.value;
    return params;
  }

  providerSel?.addEventListener('change', () => load(getFilters()));
  statusSel?.addEventListener('change',   () => load(getFilters()));
  loadMoreBtn?.addEventListener('click',  () => load(getFilters(), true));

  load();
}
