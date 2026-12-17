// Low-level DOM helpers.

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const child of children.flat()) {
    if (child == null) continue;
    node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function showToast(message, level = 'info') {
  const container = document.getElementById('toast-container');
  const toast = el('div', { class: `toast ${level}` }, message);
  container.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

export function formatTime(ts) {
  if (!ts) return '—';
  return new Date(ts).toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

export function pillClass(status) {
  return `status-pill pill-${status}`;
}

// Label for an open incident the vendor hasn't updated in 10+ days. It is
// still listed but left out of Overall Cloud Health.
export function staleBadge(inc) {
  if (!inc?.stale) return null;
  const days = inc.daysSinceUpdate;
  const badge = el('span', { class: 'badge-stale' }, `No vendor update in ${days} day${days === 1 ? '' : 's'}`);
  badge.title = 'The vendor has not updated this incident in over 10 days, so it is not counted in Overall Cloud Health.';
  return badge;
}
