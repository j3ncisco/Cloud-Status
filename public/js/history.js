// Resolved Incidents: a collapsed section of past incidents, newest
// resolution first, with a provider filter and 10 per page. Severity is still
// stored and the API still accepts ?status=, but the page no longer offers it.

import { el, clear, showToast, formatTime } from './ui.js';
import { fetchHistory } from './api.js';
import { renderIncidentTable } from './incidentItem.js';
import { toCsv, csvFileName, downloadCsv } from './csvExport.js';

const PAGE_SIZE = 10;

let currentPage = 1;
let currentParams = {};
let totalPages = 1;
let names = null;

// Provider display names, taken from the filter's options so both lists match.
function providerNames() {
  if (!names) {
    names = {};
    for (const opt of document.querySelectorAll('#resolved-provider option')) {
      if (opt.value) names[opt.value] = opt.textContent.trim();
    }
  }
  return names;
}

function renderPager() {
  const pager = document.getElementById('resolved-pager');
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
    const data = await fetchHistory({ state: 'resolved', page, limit: PAGE_SIZE, ...currentParams });
    currentPage = page;
    totalPages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));

    const count = document.getElementById('resolved-count');
    const filtered = Object.keys(currentParams).length > 0;
    if (count) count.textContent = `(${data.total}${filtered ? ' matching' : ''})`;

    const updated = document.getElementById('resolved-updated');
    if (updated) {
      updated.textContent = data.lastCheckedAt ? `Last updated ${formatTime(data.lastCheckedAt)}. ` : '';
    }

    const list = document.getElementById('resolved-list');
    clear(list);
    if (data.incidents.length === 0) {
      list.appendChild(el('p', { class: 'maint-empty' },
        filtered ? 'No resolved incidents match these filters.' : 'No resolved incidents yet.'));
    } else {
      const names = providerNames();
      list.appendChild(renderIncidentTable(
        data.incidents.map((inc) => ({ ...inc, providerName: names[inc.provider] })),
        { affects: true },
      ));
    }
    renderPager();
  } catch (err) {
    showToast('Failed to load resolved incidents: ' + err.message, 'error');
  }
}

function goToPage(page) {
  if (page < 1 || page > totalPages) return;
  fetchPage(page);
  document.getElementById('resolved')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// Every incident the current filters match, all pages, for the CSV.
async function fetchAllMatching(params) {
  const all = [];
  for (let page = 1; ; page++) {
    const data = await fetchHistory({ state: 'resolved', page, limit: 100, ...params });
    all.push(...data.incidents);
    if (data.incidents.length < 100 || all.length >= data.total) return all;
  }
}

async function exportCsv(button) {
  button.disabled = true;
  try {
    const params = { ...currentParams };
    const incidents = await fetchAllMatching(params);
    downloadCsv(toCsv(incidents, providerNames()), csvFileName(params));
  } catch (err) {
    showToast('Export failed: ' + err.message, 'error');
  } finally {
    button.disabled = false;
  }
}

/** Reload the current page with the current filters. */
export function reload() {
  return fetchPage(currentPage);
}

/** Apply new filters and show the first page. */
export function load(params = {}) {
  currentParams = params;
  return fetchPage(1);
}

export function init() {
  const providerSel = document.getElementById('resolved-provider');
  const affectsSel = document.getElementById('resolved-affects');

  function getFilters() {
    const params = {};
    if (providerSel.value) params.provider = providerSel.value;
    if (affectsSel?.value) params.affects = affectsSel.value;
    return params;
  }

  providerSel?.addEventListener('change', () => load(getFilters()));
  affectsSel?.addEventListener('change', () => load(getFilters()));
  const exportBtn = document.getElementById('resolved-export');
  exportBtn?.addEventListener('click', () => exportCsv(exportBtn));

  load();
}
