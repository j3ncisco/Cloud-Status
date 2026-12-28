// Incident table shared by Current Incidents and Resolved Incidents.
// Columns: Provider · Incident (link, affected services) · Started ·
// Resolved · Duration, plus Actions (email, hide/unhide) for current ones.
// The bar left of Provider shows the state: green once resolved; while
// current, orange (degraded) or red (outage).
// Below 760px wide each row becomes a stacked card (see main.css).

import { el, formatTime, showToast, staleBadge } from './ui.js';
import { hideIncident, unhideIncident } from './api.js';
import { openEmailDialog } from './emailSummary.js';

// Times arrive as milliseconds, sometimes as numeric strings from the database.
const toMs = (v) => (v == null || v === '' ? null : Number(v) || null);

/** "45m", "3h 12m", "2d 4h", "35d". */
export function formatDuration(ms) {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return '—';
  const mins = Math.floor(ms / 60000);
  if (mins < 1) return '<1m';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return mins % 60 ? `${hours}h ${mins % 60}m` : `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days >= 7) return `${days}d`;
  return hours % 24 ? `${days}d ${hours % 24}h` : `${days}d`;
}

async function toggleHidden(incident, button) {
  const hiding = !incident.hiddenAt;
  button.disabled = true;
  try {
    if (hiding) await hideIncident(incident.provider, String(incident.incidentId));
    else await unhideIncident(incident.provider, String(incident.incidentId));
    showToast(hiding
      ? 'Incident hidden — left out of Overall Cloud Health.'
      : 'Incident unhidden — included in Overall Cloud Health again.', 'success');
    document.dispatchEvent(new CustomEvent('incidents-changed'));
  } catch (err) {
    button.disabled = false;
    showToast(`Could not ${hiding ? 'hide' : 'unhide'} incident: ${err.message}`, 'error');
  }
}

// A cell carries its column name so the stacked mobile layout can label it.
const cell = (label, cls, ...children) => el('td', { class: cls, 'data-label': label }, ...children);

function renderRow(incident, { actions, affects }) {
  const hidden = Boolean(incident.hiddenAt) && !incident.resolvedAt;
  const started = toMs(incident.startedAt);
  const resolved = toMs(incident.resolvedAt);
  const duration = started ? (resolved || Date.now()) - started : null;
  // Skip services the title already names, e.g. "Mercury Network: Degraded performance".
  const titleText = String(incident.title || '');
  const services = (incident.affectedRegions || []).filter((s) => s && !titleText.includes(s));

  const title = incident.url
    ? el('a', { href: incident.url, target: '_blank', rel: 'noopener' }, incident.title)
    : el('span', {}, incident.title);

  const cells = [
    cell('Provider', 'col-provider',
      el('span', { class: 'provider-name' }, incident.providerName || incident.provider.toUpperCase())),
    cell('Incident', 'col-incident',
      el('div', { class: 'incident-title-line' },
        hidden ? el('span', { class: 'badge-hidden' }, 'Hidden') : null,
        title,
      ),
      incident.detail ? el('div', { class: 'incident-detail' }, incident.detail) : null,
      services.length ? el('div', { class: 'incident-services' }, services.join(' · ')) : null,
      resolved ? null : staleBadge(incident),
    ),
    cell('Started', 'col-time', started ? formatTime(started) : '—'),
    cell('Resolved', 'col-time', resolved ? formatTime(resolved) : el('span', { class: 'ongoing' }, 'Ongoing')),
    cell('Duration', 'col-duration', duration != null ? formatDuration(duration) : '—'),
  ];

  if (affects) {
    // Resolved Incidents: ✓ when it counted, blank when marked "doesn't affect me".
    cells.push(cell('Affects me', 'col-affects',
      incident.hiddenAt ? '' : el('span', { class: 'affects-yes', title: 'Affects me', 'aria-label': 'Affects me' }, '✓')));
  } else if (!actions) {
    cells.push(cell('', 'col-actions'));
  } else {
    const btn = el('button', { class: 'incident-action', type: 'button' }, hidden ? 'Unhide' : 'Hide');
    btn.title = hidden ? 'Count this incident in Overall Cloud Health again' : 'Doesn’t affect me: leave it out of Overall Cloud Health';
    btn.addEventListener('click', () => toggleHidden(incident, btn));
    const email = el('button', { class: 'incident-action email-action', type: 'button' }, '✉ Email');
    email.title = 'Write a service interruption email about this incident';
    email.addEventListener('click', () => openEmailDialog(incident));
    cells.push(cell('', 'col-actions', email, btn));
  }

  const state = resolved ? 'is-resolved' : (incident.stale ? 'is-stale' : `sev-${incident.status}`);
  return el('tr', { class: `incident-row ${state}${hidden ? ' is-hidden' : ''}` }, ...cells);
}

/**
 * incidents: [{ provider, providerName?, incidentId, title, status, url,
 *               affectedRegions, startedAt, resolvedAt, hiddenAt }]
 * actions: show the Email and Hide/Unhide buttons (Current Incidents).
 * affects: show the "Affects me" column (Resolved Incidents).
 */
export function renderIncidentTable(incidents, { actions = false, affects = false } = {}) {
  const head = ['Provider', 'Incident', 'Started', 'Resolved', 'Duration', affects ? 'Affects me' : ''];
  const cols = ['provider', 'incident', 'time', 'time', 'duration', affects ? 'affects' : 'actions'];
  return el('table', { class: 'incident-table' },
    el('colgroup', {}, ...cols.map((c) => el('col', { class: `w-${c}` }))),
    el('thead', {}, el('tr', {}, ...head.map((h) => el('th', { scope: 'col' }, h)))),
    el('tbody', {}, ...incidents.map((inc) => renderRow(inc, { actions, affects }))),
  );
}
