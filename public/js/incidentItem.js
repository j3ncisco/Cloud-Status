// One incident row, shared by Current Incidents and Resolved Incidents.

import { el, formatTime, showToast } from './ui.js';
import { unhideIncident } from './api.js';

const STATUS_EMOJI = { operational: '😊', degraded: '😐', outage: '😟', unknown: '❓' };

// Times arrive as milliseconds, sometimes as numeric strings from the database.
const toMs = (v) => (v == null || v === '' ? null : Number(v) || null);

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

/**
 * incident: { provider, providerName?, incidentId, title, status, url,
 *             startedAt, resolvedAt, hiddenAt }
 */
export function renderIncident(incident) {
  const emoji = STATUS_EMOJI[incident.status] || '❓';
  const hidden = Boolean(incident.hiddenAt) && !incident.resolvedAt;
  const started = toMs(incident.startedAt);
  const resolved = toMs(incident.resolvedAt);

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
        `${incident.providerName || incident.provider.toUpperCase()} · ${incident.status}`,
        started ? ` · Started ${formatTime(started)}` : '',
        resolved ? ` · Resolved ${formatTime(resolved)}` : '',
        hidden ? ` · Hidden ${formatTime(toMs(incident.hiddenAt))}` : '',
      ),
    ),
    unhideBtn,
  );
}
