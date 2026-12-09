// Renders the Overall Cloud Health Status banner.
// Incidents the user hid are already excluded by the API.

import { el, clear } from './ui.js';

export function render(data) {
  const container = document.getElementById('banner');
  clear(container);

  const overall = data?.overall;
  const score  = overall ? Math.round(overall.score * 100) : 0;
  const status = overall?.status || 'unknown';
  const label  = overall?.label  || 'Unknown';
  const emoji  = overall?.emoji  || '❓';

  const hidden = data?.hiddenCount || 0;
  const sub = hidden > 0
    ? `Excludes ${hidden} hidden incident${hidden === 1 ? '' : 's'} — unhide them in Incident History`
    : 'Across all monitored providers';

  container.appendChild(
    el('div', { class: `banner-card status-${status}` },
      el('div', { class: 'banner-emoji' }, emoji),
      el('div', { class: 'banner-text' },
        el('div', { class: 'banner-title' }, 'Overall Cloud Health Status'),
        el('div', { class: 'banner-label' }, `${label} — ${score}%`),
        el('div', { class: 'banner-sub' }, sub),
      ),
    ),
  );
}
