// "✉ Email" on a current incident: a dialog with the team's System Service
// Interruption template, filled in from the incident, ready to copy.
// Built in the browser from the incident's own fields: no AI, no outside
// service, and nothing is saved on the server, so anyone can use it.

import { el } from './ui.js';
import { fetchHistory } from './api.js';

const REPORTED_BY_KEY = 'rev-email-reported-by';
const DEFAULT_REPORTED_BY = 'System Admin Team';
const DEFAULT_ETA = 'No ETA provided';

// The template's sections, in order. The key is the field in buildEmail().
export const SECTIONS = [
  ['summary', 'Summary'],
  ['impact', 'Teammember/Member impact'],
  ['start', 'Incident start'],
  ['services', 'Services affected'],
  ['eta', 'Expected resolution'],
  ['reportedBy', 'Reported by'],
  ['application', 'Application'],
];

// House style for everything copied: "team member" is one word,
// "Teammember", and "member" always starts with a capital M.
export function houseStyle(text) {
  return String(text)
    .replace(/\bteam[\s-]*member(s?)\b/gi, 'Teammember$1')
    .replace(/\bmember(s?)\b/gi, 'Member$1');
}

const STATUS_PHRASE = { outage: 'an outage', degraded: 'degraded performance' };

/** "December 16, 2026 5:45 PM", in the viewer's own time zone, no label. */
export function formatStart(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit',
  }).replace(' at ', ' ');
}

// Some vendors title an incident "<Product>: <Status>", e.g. Cotality's
// "Mercury Network: Partial outage". Split that into its two parts.
function splitTitle(title) {
  const m = /^([^:]{2,60}):\s*(.{2,60})$/.exec(String(title || '').trim());
  return m ? { product: m[1].trim(), label: m[2].trim() } : null;
}

// Vendors whose name is always the email's Application and Services affected.
const VENDOR_IS_APPLICATION = new Set(['blend']);

const withArticle = (phrase) => (/^[aeiou]/i.test(phrase) ? `an ${phrase}` : `a ${phrase}`);

/**
 * The email's subject and sections for one incident.
 * incident: { providerName, title, status, affectedRegions, startedAt }
 */
export function buildEmail(incident, { startedAt, reportedBy } = {}) {
  const vendor = incident.providerName || String(incident.provider || '').toUpperCase();
  const split = splitTitle(incident.title);
  const services = (incident.affectedRegions || []).filter(Boolean);

  // Blend lists its platform areas ("Lending Platform", "Blend Close") as the
  // affected service; the email names Blend as both application and service.
  const vendorOnly = VENDOR_IS_APPLICATION.has(incident.provider);
  const application = vendorOnly ? vendor
    : split?.product || (services.length === 1 ? services[0] : vendor);
  const servicesText = !vendorOnly && services.length ? services.join(', ') : application;

  let opening;
  let subjectStatus;
  if (split) {
    const label = split.label.toLowerCase();
    opening = `We are aware that ${vendor} is reporting ${withArticle(label)} affecting ${split.product}.`;
    subjectStatus = label;
  } else {
    const affecting = services.length && services.length <= 3 ? ` affecting ${services.join(', ')}` : '';
    opening = `We are aware that ${vendor} is reporting an issue${affecting}: ${incident.title}.`;
    subjectStatus = STATUS_PHRASE[incident.status]?.replace(/^an? /, '') || 'service issue';
  }

  const summary = `${opening} The vendor has posted the issue on its status page and is working on it. `
    + 'We will share updates as more information becomes available. '
    + 'Thank you for your patience while the teams work to resolve this issue.';

  return {
    subject: `System Service Interruption: ${application} – ${subjectStatus}`,
    fields: {
      summary,
      impact: '',
      start: formatStart(startedAt ?? incident.startedAt),
      services: servicesText,
      eta: DEFAULT_ETA,
      reportedBy: reportedBy || DEFAULT_REPORTED_BY,
      application,
    },
  };
}

const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
));

// Pasted into Outlook or Gmail, the body is a one-column table: each
// section's description in its own bordered cell, in template order, with
// no titles. Inline styles only, since email programs drop the rest.
const FONT = 'font-family:Calibri,Arial,sans-serif;font-size:11pt;';
const VALUE_CELL = `${FONT}padding:6px 10px;text-align:left;vertical-align:top;border:1px solid #9ca3af;width:480px;`;

/** The body as plain text (one section per line) and as an HTML table. */
export function emailBody(fields) {
  const text = SECTIONS.map(([k]) => fields[k] || '').join('\n');
  const rows = SECTIONS.map(([k]) =>
    `<tr><td style="${VALUE_CELL}">${escapeHtml(fields[k] || '').replace(/\n/g, '<br>')}</td></tr>`
  ).join('');
  const html = `<table cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;${FONT}">${rows}</table>`;
  return { text, html };
}

async function copyText(text, html) {
  try {
    if (html && window.ClipboardItem && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({
        'text/plain': new Blob([text], { type: 'text/plain' }),
        'text/html': new Blob([html], { type: 'text/html' }),
      })]);
      return true;
    }
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, or clipboard access refused: copy via a hidden field.
    const area = el('textarea', { style: 'position:fixed;opacity:0' });
    area.value = text;
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

// Vendors such as Cotality give no start time. The database records when
// the dashboard first saw the incident, so use that instead.
async function firstSeen(incident) {
  try {
    const data = await fetchHistory({ provider: incident.provider, state: 'active', limit: 100 });
    const row = (data.incidents || []).find((r) => String(r.incidentId) === String(incident.incidentId));
    return row?.startedAt ? Number(row.startedAt) : null;
  } catch {
    return null;
  }
}

function readReportedBy() {
  try { return localStorage.getItem(REPORTED_BY_KEY) || ''; } catch { return ''; }
}

function saveReportedBy(value) {
  try {
    if (value && value !== DEFAULT_REPORTED_BY) localStorage.setItem(REPORTED_BY_KEY, value);
    else localStorage.removeItem(REPORTED_BY_KEY);
  } catch { /* private browsing: nothing to remember */ }
}

function field(key, label, value, { multiline = false, rows = 2, wide = false, placeholder = '', badge = null } = {}) {
  const id = `email-${key}`;
  const input = multiline
    ? el('textarea', { id, class: 'email-input', rows: String(rows), placeholder })
    : el('input', { id, class: 'email-input', type: 'text', placeholder });
  input.value = value || '';
  return el('div', { class: `email-field${wide ? ' wide' : ''}` },
    el('label', { class: 'email-label', for: id }, label, badge),
    input,
  );
}

export async function openEmailDialog(incident) {
  // The vendor's own start time when it gives one. Otherwise the time the
  // dashboard has for it: when it first recorded the incident, or else when it
  // last checked the vendor. Those are only a stand-in, so they stay flagged.
  const vendorStart = Number(incident.startedAt) || null;
  const startedAt = vendorStart || await firstSeen(incident) || Number(incident.checkedAt) || null;
  const startNeedsInput = !vendorStart;
  const { subject, fields } = buildEmail(incident, { startedAt, reportedBy: readReportedBy() });

  const impactBadge = el('span', { class: 'email-needs' }, 'needs your input');
  const impactField = field('impact', '2 · Teammember/Member impact', '', {
    multiline: true, wide: true, badge: impactBadge,
    placeholder: 'e.g. Teammembers may be unable to place or check orders while this is ongoing.',
  });

  const closeBtn = el('button', { class: 'email-close', type: 'button', 'aria-label': 'Close' }, '✕');
  const copySubjectBtn = el('button', { class: 'email-btn', type: 'button' }, 'Copy');
  const copyBtn = el('button', { class: 'email-btn primary', type: 'button' }, 'Copy email');
  // Page toasts sit behind an open dialog, so messages are shown in its footer.
  const status = el('span', { class: 'email-status', role: 'status' });
  const setStatus = (message, level) => { status.textContent = message; status.className = `email-status ${level}`; };

  const dialog = el('dialog', { class: 'email-dialog', 'aria-labelledby': 'email-dialog-title' },
    el('div', { class: 'email-head' },
      el('div', {},
        el('h3', { id: 'email-dialog-title' }, '✉ Service interruption email'),
        el('div', { class: 'email-sub' }, `${incident.providerName || incident.provider} · ${incident.title}`),
      ),
      closeBtn,
    ),
    el('div', { class: 'email-body' },
      el('div', { class: 'email-field wide' },
        el('label', { class: 'email-label', for: 'email-subject' }, 'Subject'),
        el('div', { class: 'email-subject-row' },
          Object.assign(el('input', { id: 'email-subject', class: 'email-input', type: 'text' }), { value: subject }),
          copySubjectBtn,
        ),
      ),
      field('summary', '1 · Summary', fields.summary, { multiline: true, rows: 4, wide: true }),
      impactField,
      el('div', { class: 'email-grid' },
        field('start', '3 · Incident start', fields.start, {
          placeholder: 'e.g. December 16, 2026 5:23 PM',
          // Not the vendor's own start time: ask for it to be checked.
          badge: startNeedsInput ? el('span', { class: 'email-needs' }, 'needs your input') : null,
        }),
        field('services', '4 · Services affected', fields.services),
        field('eta', '5 · Expected resolution', fields.eta),
        field('reportedBy', '6 · Reported by', fields.reportedBy),
        field('application', '7 · Application', fields.application),
      ),
    ),
    el('div', { class: 'email-foot' }, status, copyBtn),
  );

  const value = (key) => houseStyle(dialog.querySelector(`#email-${key}`).value.trim());
  // Show the house style as soon as someone finishes typing in a box.
  dialog.querySelectorAll('.email-input').forEach((input) => {
    input.addEventListener('change', () => { input.value = houseStyle(input.value); });
  });
  const impactInput = dialog.querySelector('#email-impact');
  const syncImpact = () => impactBadge.classList.toggle('done', Boolean(impactInput.value.trim()));
  impactInput.addEventListener('input', syncImpact);

  copySubjectBtn.addEventListener('click', async () => {
    const ok = await copyText(value('subject'));
    setStatus(ok ? '✓ Subject copied' : 'Could not copy — select the text and copy it instead.', ok ? 'success' : 'error');
  });

  copyBtn.addEventListener('click', async () => {
    const current = Object.fromEntries(SECTIONS.map(([k]) => [k, value(k)]));
    saveReportedBy(current.reportedBy);
    const { text, html } = emailBody(current);
    const ok = await copyText(text, html);
    if (!ok) setStatus('Could not copy — select the text and copy it instead.', 'error');
    else if (!current.impact) setStatus('✓ Email copied — Teammember/Member impact is blank', 'warn');
    else setStatus('✓ Email copied', 'success');
  });

  closeBtn.addEventListener('click', () => dialog.close());
  // A click on the dimmed backdrop (outside the dialog box) closes it.
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());

  document.body.appendChild(dialog);
  dialog.showModal();
  impactInput.focus();
}
