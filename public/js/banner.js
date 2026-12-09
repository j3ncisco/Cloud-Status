// Renders the two health banners:
//  - Overall Cloud Health Status: personal, excludes incidents the user hid.
//  - Global Cloud Health Status: everything the providers report.

import { el, clear } from './ui.js';

function card({ health, title, sub, variant }) {
  const score  = health ? Math.round(health.score * 100) : 0;
  const status = health?.status || 'unknown';
  const label  = health?.label  || 'Unknown';
  const emoji  = health?.emoji  || '❓';

  return el('div', { class: `banner-card banner-${variant} status-${status}` },
    el('div', { class: 'banner-emoji' }, emoji),
    el('div', { class: 'banner-text' },
      el('div', { class: 'banner-title' }, title),
      el('div', { class: 'banner-label' }, `${label} — ${score}%`),
      el('div', { class: 'banner-sub' }, sub),
    ),
  );
}

export function render(data) {
  const container = document.getElementById('banner');
  clear(container);

  const hidden = data?.hiddenCount || 0;
  let overallSub;
  if (data?.personalAvailable === false) {
    overallSub = 'Hidden incidents unavailable right now — showing all incidents';
  } else if (hidden > 0) {
    overallSub = `Excludes ${hidden} incident${hidden === 1 ? '' : 's'} you marked as not affecting you`;
  } else {
    overallSub = 'Your view — hide incidents that don’t affect you to tailor it';
  }

  container.append(
    card({ health: data?.overall, title: 'Overall Cloud Health Status', sub: overallSub, variant: 'overall' }),
    card({ health: data?.global,  title: 'Global Cloud Health Status',  sub: 'All incidents as reported by the providers', variant: 'global' }),
  );
}
