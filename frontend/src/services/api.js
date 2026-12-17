const API_BASE = import.meta.env.VITE_API_URL || '/api';

export function getToken() {
  return localStorage.getItem('optifactory_token');
}

export function setToken(token) {
  if (token) {
    localStorage.setItem('optifactory_token', token);
  } else {
    localStorage.removeItem('optifactory_token');
  }
}

async function request(path, { method = 'GET', body = null, rawResponse = false } = {}) {
  const token = getToken();
  const headers = {};
  if (body !== null) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body !== null ? JSON.stringify(body) : undefined,
  });

  if (rawResponse) {
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(errText || `HTTP ${res.status}`);
    }
    return res;
  }

  const text = await res.text();
  let data = {};
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { error: text };
  }

  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login') {
      setToken(null);
    }
    const msg =
      data.details && Array.isArray(data.details)
        ? `${data.error}: ${data.details.join(' ')}`
        : data.error || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

export const api = {
  health: () => request('/health'),
  login: (email, password) =>
    request('/auth/login', { method: 'POST', body: { email, password } }),
  register: (payload) =>
    request('/auth/register', { method: 'POST', body: payload }),
  me: () => request('/auth/me'),
  updateSettings: (payload) =>
    request('/auth/settings', { method: 'PUT', body: payload }),
  reseedSystem: () => request('/system/reseed', { method: 'POST' }),

  getDashboard: () => request('/dashboard'),

  getOrders: (params = {}) => {
    const q = new URLSearchParams();
    if (params.search) q.set('search', params.search);
    if (params.priority && params.priority !== 'All') q.set('priority', params.priority);
    if (params.status && params.status !== 'All') q.set('status', params.status);
    const qs = q.toString();
    return request(`/orders${qs ? `?${qs}` : ''}`);
  },
  createOrder: (payload) => request('/orders', { method: 'POST', body: payload }),
  updateOrder: (id, payload) =>
    request(`/orders/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  deleteOrder: (id) =>
    request(`/orders/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getMachines: (params = {}) => {
    const q = new URLSearchParams();
    if (params.status && params.status !== 'All') q.set('status', params.status);
    if (params.type && params.type !== 'All') q.set('type', params.type);
    if (params.search) q.set('search', params.search);
    const qs = q.toString();
    return request(`/machines${qs ? `?${qs}` : ''}`);
  },
  createMachine: (payload) => request('/machines', { method: 'POST', body: payload }),
  updateMachine: (id, payload) =>
    request(`/machines/${encodeURIComponent(id)}`, { method: 'PUT', body: payload }),
  updateMachineStatus: (id, status, notes) =>
    request(`/machines/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: { status, notes },
    }),
  deleteMachine: (id) =>
    request(`/machines/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getModelInfo: () => request('/predictions/model-info'),
  getPredictions: () => request('/predictions'),
  runPrediction: (payload) =>
    request('/predictions/predict', { method: 'POST', body: payload }),

  getLatestOptimization: () => request('/optimization/latest'),
  getOptimizationHistory: () => request('/optimization/history'),
  runBaselineSchedule: (strategy) =>
    request('/optimization/baseline', { method: 'POST', body: { strategy } }),
  runOptimization: (payload) =>
    request('/optimization/run', { method: 'POST', body: payload }),

  runSimulation: (payload) =>
    request('/simulation/run', { method: 'POST', body: payload }),
  getSimulationHistory: () => request('/simulation/history'),

  getReports: (params = {}) => {
    const q = new URLSearchParams();
    if (params.startDate) q.set('startDate', params.startDate);
    if (params.endDate) q.set('endDate', params.endDate);
    const qs = q.toString();
    return request(`/reports${qs ? `?${qs}` : ''}`);
  },
  downloadReportCsv: async (reportType, params = {}) => {
    const q = new URLSearchParams({ reportType });
    if (params.startDate) q.set('startDate', params.startDate);
    if (params.endDate) q.set('endDate', params.endDate);
    const res = await request(`/reports/export?${q.toString()}`, {
      rawResponse: true,
    });
    return res.blob();
  },

  getNotifications: (refresh = false) =>
    request(`/notifications${refresh ? '?refresh=true' : ''}`),
  evaluateNotifications: () =>
    request('/notifications/evaluate', { method: 'POST' }),
  markNotificationRead: (id) =>
    request(`/notifications/${id}/read`, { method: 'PATCH' }),
  markAllNotificationsRead: () =>
    request('/notifications/read-all', { method: 'PATCH' }),
};
