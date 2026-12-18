let onUnauthorized = null;

export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

async function request(method, url, body) {
  const res = await fetch(`/api${url}`, {
    method,
    credentials: 'same-origin',
    headers: {
      'X-Requested-With': 'expo-app',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = {};
  try {
    data = await res.json();
  } catch {
    // empty or non-JSON response
  }
  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/auth/')) onUnauthorized?.();
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

const query = (params = {}) => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v));
  return q.toString() ? `?${q}` : '';
};

export const api = {
  me: () => request('GET', '/auth/me'),
  login: (staffName, password) => request('POST', '/auth/login', { staffName, password }),
  logout: () => request('POST', '/auth/logout', {}),

  listLeads: (params) => request('GET', `/leads${query(params)}`),
  stats: (params) => request('GET', `/leads/stats${query(params)}`),
  events: () => request('GET', '/leads/events'),
  createLead: (lead) => request('POST', '/leads', lead),
  updateLead: (id, lead) => request('PUT', `/leads/${id}`, lead),
  deleteLead: (id) => request('DELETE', `/leads/${id}`),

  scanStatus: () => request('GET', '/scan/status'),
  scanCard: (image) => request('POST', '/scan/card', { image }),

  imageUrl: (lead) => `/api/leads/${lead.id}/image?v=${encodeURIComponent(lead.updatedAt)}`,
  exportUrl: (params) => `/api/leads/export.csv${query(params)}`,
};
