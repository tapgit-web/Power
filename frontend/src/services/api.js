// API Service for Custom Backend (Node.js + Express + MongoDB Atlas)
const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:5000';
const TOKEN_KEY = 'power_monitor_jwt_token';

export const getAuthToken = () => localStorage.getItem(TOKEN_KEY);
export const setAuthToken = (token) => {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
};

const request = async (endpoint, options = {}) => {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  try {
    const res = await fetch(`${BACKEND_URL}${endpoint}`, {
      ...options,
      headers,
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      throw new Error(data.error || `HTTP ${res.status}: ${res.statusText}`);
    }

    return { success: true, data };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

export const api = {
  // Auth
  login: async (email, password) => {
    const result = await request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (result.success && result.data?.token) {
      setAuthToken(result.data.token);
    }
    return result;
  },

  register: async (email, password) => {
    const result = await request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    if (result.success && result.data?.token) {
      setAuthToken(result.data.token);
    }
    return result;
  },

  getMe: async () => request('/api/auth/me'),

  logoutRequest: async () =>
    request('/api/auth/logout', {
      method: 'POST',
    }),

  logout: () => {
    setAuthToken(null);
  },

  // User Management & Audit Logs (Admin)
  listUsers: async () => request('/api/admin/users'),

  getUserLogs: async (email = '', action = 'ALL', limit = 100) => {
    const params = new URLSearchParams();
    if (email) params.append('email', email);
    if (action && action !== 'ALL') params.append('action', action);
    if (limit) params.append('limit', limit);
    return request(`/api/admin/users/logs?${params.toString()}`);
  },

  createUser: async ({ email, password, role, assignedMachines, allMachines }) =>
    request('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify({ email, password, role, assignedMachines, allMachines }),
    }),

  updateUser: async (id, { role, assignedMachines, allMachines }) =>
    request(`/api/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ role, assignedMachines, allMachines }),
    }),

  deleteUser: async (id) =>
    request(`/api/admin/users/${id}`, {
      method: 'DELETE',
    }),

  // Machine Management
  listMachines: async () => request('/api/machines'),

  getMachine: async (machineId) => request(`/api/machines/${machineId}`),

  createMachine: async ({ machineId, displayName, category, deviceId }) =>
    request('/api/machines', {
      method: 'POST',
      body: JSON.stringify({ machineId, displayName, category, deviceId }),
    }),

  updateMachine: async (machineId, { displayName, category, deviceId }) =>
    request(`/api/machines/${machineId}`, {
      method: 'PUT',
      body: JSON.stringify({ displayName, category, deviceId }),
    }),

  deleteMachine: async (machineId) =>
    request(`/api/machines/${machineId}`, {
      method: 'DELETE',
    }),

  updateCustomLabels: async (machineId, customLabels) =>
    request(`/api/machines/${machineId}/labels`, {
      method: 'PUT',
      body: JSON.stringify({ customLabels }),
    }),

  // Alert Threshold Rules & Notifications
  updateAlertRules: async (machineId, alertRules) =>
    request(`/api/machines/${machineId}/alerts`, {
      method: 'PUT',
      body: JSON.stringify({ alertRules }),
    }),

  getRecentAlerts: async (limit = 100) =>
    request(`/api/machines/alerts/recent?limit=${limit}`),

  acknowledgeAlert: async (alertId) =>
    request(`/api/machines/alerts/${alertId}/ack`, {
      method: 'PUT',
    }),

  acknowledgeAllAlerts: async () =>
    request('/api/machines/alerts/ack-all', {
      method: 'PUT',
    }),

  // Logging Controls
  toggleMachineLogging: async (machineId, isLoggingEnabled, loggingIntervalSec) =>
    request(`/api/machines/${machineId}/logging`, {
      method: 'PUT',
      body: JSON.stringify({ isLoggingEnabled, loggingIntervalSec }),
    }),

  getSystemSettings: async () => request('/api/machines/config/settings'),

  updateSystemSettings: async (settings) =>
    request('/api/machines/config/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  // Modbus Write Control
  dispatchModbusWrite: async (machineId, { startingRegAddr, data, requestType, writeList }) =>
    request(`/api/machines/${machineId}/write`, {
      method: 'POST',
      body: JSON.stringify({ startingRegAddr, data, requestType, writeList }),
    }),

  // Logs & CSV
  getLogs: async (machineId, from, to, limit) => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    if (limit) params.append('limit', limit);
    return request(`/api/machines/${machineId}/logs?${params.toString()}`);
  },

  getExportLogsUrl: (machineId, from, to) => {
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    return `${BACKEND_URL}/api/machines/${machineId}/logs/export?${params.toString()}`;
  },

  downloadLogsCsv: async (machineId, from, to) => {
    const token = getAuthToken();
    const params = new URLSearchParams();
    if (from) params.append('from', from);
    if (to) params.append('to', to);
    const url = `${BACKEND_URL}/api/machines/${machineId}/logs/export?${params.toString()}`;
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(text || `Export failed (HTTP ${res.status})`);
    }
    const blob = await res.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = blobUrl;
    a.download = `${machineId}_logs_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(blobUrl);
    return { success: true };
  },
};

export default api;
