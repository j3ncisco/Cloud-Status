// Renders the overall health summary banner.

import { el, clear } from './ui.js';

export function render(overall) {
  const container = document.getElementById('banner');
  clear(container);

  const score = overall ? Math.round(overall.score * 100) : 0;
  const status = overall?.status || 'unknown';
  const label = overall?.label || 'Unknown';
  const emoji = overall?.emoji || '❓';

  const card = el('div', { class: `banner-card status-${status}` },
    el('div', { class: 'banner-emoji' }, emoji),
    el('div', { class: 'banner-text' },
      el('div', { class: 'banner-label' }, `${label} — ${score}%`),
      el('div', { class: 'banner-sub' }, 'Overall cloud health across all monitored providers'),
    ),
  );

  container.appendChild(card);
}
