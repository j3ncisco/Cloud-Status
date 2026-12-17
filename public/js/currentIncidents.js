// Current Incidents: every incident that is active right now, from the live
// status (the same data as the provider cards), so it is never behind the
// database. Hidden incidents are listed too, greyed out, with Unhide.

import { el, clear } from './ui.js';
import { renderIncidentTable } from './incidentItem.js';

const startOf = (i) => Number(i.startedAt) || 0;

export function render(data) {
  const list = document.getElementById('current-list');
  const count = document.getElementById('current-count');
  if (!list) return;

  const visible = (data?.providers || []).flatMap((p) =>
    (p.activeIncidents || []).map((inc) => ({
      ...inc, provider: p.id, providerName: p.name, incidentId: inc.id, hiddenAt: null,
      checkedAt: p.lastChecked,
    }))
  );
  const checkedAt = Object.fromEntries((data?.providers || []).map((p) => [p.id, p.lastChecked]));
  const hidden = (data?.hiddenIncidents || []).map((inc) => ({
    ...inc, incidentId: inc.id, checkedAt: checkedAt[inc.provider],
  }));

  // Visible first, newest first; hidden ones after them.
  const rows = [
    ...visible.sort((a, b) => startOf(b) - startOf(a)),
    ...hidden.sort((a, b) => startOf(b) - startOf(a)),
  ];

  if (count) {
    count.textContent = rows.length
      ? `(${visible.length} active${hidden.length ? `, ${hidden.length} hidden` : ''})`
      : '';
  }

  clear(list);
  if (rows.length === 0) {
    list.appendChild(el('p', { class: 'maint-empty' }, 'No active incidents. 🎉'));
    return;
  }
  list.appendChild(renderIncidentTable(rows, { actions: true }));
}
