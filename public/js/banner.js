// Renders the Overall Cloud Health Status banner.
// Incidents the user hid are already excluded by the API.

import { el, clear } from './ui.js';
import { isEnabled, isDown, sceneHTML } from './thisIsFine.js';

export function render(data) {
  const container = document.getElementById('banner');
  clear(container);

  const overall = data?.overall;
  // Unknown providers are left out of the score; null means nothing is known.
  const score  = overall && overall.score != null ? Math.round(overall.score * 100) : null;
  const status = overall?.status || 'unknown';
  const label  = overall?.label  || 'Unknown';
  const emoji  = overall?.emoji  || '❓';

  const hidden = data?.hiddenCount || 0;
  const unknown = overall?.unknownCount || 0;
  const stale = data?.staleCount || 0;
  const notes = [];
  if (unknown > 0) notes.push(`${unknown} provider${unknown === 1 ? '' : 's'} with unknown status not counted`);
  if (stale > 0) notes.push(`${stale} incident${stale === 1 ? '' : 's'} with no vendor update in 10+ days not counted`);
  if (hidden > 0) notes.push(`Excludes ${hidden} hidden incident${hidden === 1 ? '' : 's'} — unhide them in Current Incidents`);
  const sub = notes.length ? notes.join(' · ') : 'Across all monitored providers';

  let visual;
  let headline = score == null ? label : `${label} — ${score}%`;
  if (isEnabled() && score != null) {
    const wrap = document.createElement('div');
    wrap.innerHTML = sceneHTML(score);
    visual = wrap.firstElementChild;
    if (isDown(score)) headline = `All systems down — ${score}%`;
  } else {
    visual = el('div', { class: 'banner-emoji' }, emoji);
  }

  container.appendChild(
    el('div', { class: `banner-card status-${status}` },
      visual,
      el('div', { class: 'banner-text' },
        el('div', { class: 'banner-title' }, 'Overall Cloud Health Status'),
        el('div', { class: 'banner-label' }, headline),
        el('div', { class: 'banner-sub' }, sub),
      ),
    ),
  );
}
