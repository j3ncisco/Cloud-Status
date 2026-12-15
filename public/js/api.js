// Typed API wrappers — no DOM code here.

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

// Admin token for settings changes. Kept in this browser only.
const TOKEN_KEY = 'adminToken';
export const getAdminToken   = ()      => localStorage.getItem(TOKEN_KEY) || '';
export const setAdminToken   = (token) => localStorage.setItem(TOKEN_KEY, token);
export const clearAdminToken = ()      => localStorage.removeItem(TOKEN_KEY);

async function request(path, options = {}) {
  const token = getAdminToken();
  const auth = token ? { Authorization: `Bearer ${token}` } : {};
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...auth, ...(options.headers || {}) },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const message = res.status === 401
      ? 'Sign in under ⚙ Settings to make changes.'
      : data.error || `HTTP ${res.status}`;
    throw new ApiError(message, res.status);
  }
  return res.status === 204 ? null : res.json();
}

export const fetchStatus   = ()        => request('/api/status');
export const fetchHistory  = (params)  => request('/api/history?' + new URLSearchParams(params).toString());
export const fetchEmails   = ()        => request('/api/settings/emails');
export const addEmail      = (address) => request('/api/settings/emails', { method: 'POST', body: { address } });
export const deleteEmail   = (id)      => request(`/api/settings/emails/${id}`, { method: 'DELETE' });
export const fetchWebhooks = ()        => request('/api/settings/webhooks');
export const addWebhook    = (label, url) => request('/api/settings/webhooks', { method: 'POST', body: { label, url } });
export const toggleWebhook = (id, enabled) => request(`/api/settings/webhooks/${id}`, { method: 'PATCH', body: { enabled } });
export const deleteWebhook = (id)      => request(`/api/settings/webhooks/${id}`, { method: 'DELETE' });
export const getVapidKey   = ()        => request('/api/push/vapid-public-key');
export const subscribePush = (sub)     => request('/api/push/subscribe', { method: 'POST', body: sub });
export const unsubscribePush = (endpoint) => request('/api/push/subscribe', { method: 'DELETE', body: { endpoint } });
export const hideIncident   = (provider, incidentId) => request('/api/incidents/hide',   { method: 'POST', body: { provider, incidentId } });
export const unhideIncident = (provider, incidentId) => request('/api/incidents/unhide', { method: 'POST', body: { provider, incidentId } });
// Check a token without storing it: resolves true if the server accepts it.
export async function checkAdminToken(token) {
  const res = await fetch('/api/auth/check', { headers: { Authorization: `Bearer ${token}` } });
  return res.ok;
}
export { ApiError };
