// Dark mode: respects system preference, stores manual override in localStorage.

const STORAGE_KEY = 'cloud-status-theme';

function applyTheme(dark) {
  document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
  const btn = document.getElementById('dark-toggle');
  if (btn) btn.textContent = dark ? '☀ Light' : '☾ Dark';
}

export function init() {
  const stored = localStorage.getItem(STORAGE_KEY);
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  applyTheme(stored === 'dark' || (stored === null && prefersDark));

  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    if (!localStorage.getItem(STORAGE_KEY)) applyTheme(e.matches);
  });

  document.getElementById('dark-toggle')?.addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    localStorage.setItem(STORAGE_KEY, isDark ? 'light' : 'dark');
    applyTheme(!isDark);
  });
}
