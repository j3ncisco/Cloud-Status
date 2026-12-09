// Typed API wrappers — no DOM code here.

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new ApiError(data.error || `HTTP ${res.status}`, res.status);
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
export { ApiError };
