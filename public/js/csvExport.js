// Resolved Incidents → CSV. The file holds exactly the incidents the current
// filters match (every page of them), with the dashboard's names and times.

import { formatDuration } from './incidentItem.js';

export const CSV_COLUMNS = ['Provider', 'Incident', 'Services affected', 'Severity',
  'Started', 'Resolved', 'Duration', 'Affects me', 'Link'];

const SEVERITY = { degraded: 'Degraded', partial: 'Partial outage', outage: 'Outage', unknown: 'Unknown' };

const toMs = (v) => (v == null || v === '' ? null : Number(v) || null);

/** "2026-12-28 6:14 AM" in the viewer's own time zone, no label. */
export function csvTime(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, '0');
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${time}`;
}

// Quote every field; double any quotes inside. A leading = + - @ is
// prefixed with ' so a spreadsheet never runs a vendor's title as a formula.
function field(value) {
  let s = value == null ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** The CSV text for these incidents. names: provider id → display name. */
export function toCsv(incidents, names = {}) {
  const rows = incidents.map((inc) => {
    const started = toMs(inc.startedAt);
    const resolved = toMs(inc.resolvedAt);
    return [
      names[inc.provider] || inc.provider,
      inc.title,
      (inc.affectedRegions || []).filter(Boolean).join('; '),
      SEVERITY[inc.status] || inc.status || '',
      csvTime(started),
      csvTime(resolved),
      started && resolved ? formatDuration(resolved - started) : '',
      inc.hiddenAt ? 'No' : 'Yes',
      inc.url || '',
    ];
  });
  return [CSV_COLUMNS, ...rows].map((r) => r.map(field).join(',')).join('\r\n') + '\r\n';
}

/** "resolved-incidents-blend-affects-me-2026-12-30.csv" */
export function csvFileName(params = {}, now = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const parts = ['resolved-incidents'];
  if (params.provider) parts.push(params.provider);
  if (params.affects === 'me') parts.push('affects-me');
  parts.push(`${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`);
  return `${parts.join('-')}.csv`;
}

/** Start a download of `text` as `name`. The BOM makes Excel read UTF-8 (São Paulo). */
export function downloadCsv(text, name) {
  const url = URL.createObjectURL(new Blob(['\ufeff', text], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
