import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE || '/api';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 30000,
});

// Request interceptor: add token
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor: handle 401
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

// ─── Auth ───
export const authAPI = {
  login: (username, password, remember_me = false) => api.post('/auth/login', { username, password, remember_me }).then(r => r.data),
  me: () => api.get('/auth/me').then(r => r.data),
  listUsers: () => api.get('/auth/users').then(r => r.data),
  createUser: (data) => api.post('/auth/users', data).then(r => r.data),
  changePassword: (old_password, new_password) =>
    api.put('/auth/password', { old_password, new_password }).then(r => r.data),
  deleteUser: (id) => api.delete('/auth/users/' + id).then(r => r.data),
  resetPassword: (id, new_password) =>
    api.put('/auth/users/' + id + '/password', { old_password: '', new_password }).then(r => r.data),
};

// ─── Options ───
export const optionsAPI = {
  list: (category, parentLabel) =>
    api.get('/crm/options/' + category, { params: { parent_label: parentLabel } }).then(r => r.data),
  create: (data) => api.post('/crm/options', data).then(r => r.data),
  delete: (id) => api.delete('/crm/options/' + id).then(r => r.data),
};

// ─── Customers ───
export const customerAPI = {
  list: (params) => api.get('/crm/customers', { params }).then(r => r.data),
  brief: (search) => api.get('/crm/customers/brief', { params: { search } }).then(r => r.data),
  get: (id) => api.get('/crm/customers/' + id).then(r => r.data),
  create: (data) => api.post('/crm/customers', data).then(r => r.data),
  update: (id, data) => api.put('/crm/customers/' + id, data).then(r => r.data),
  delete: (id) => api.delete('/crm/customers/' + id).then(r => r.data),
  batchDelete: (ids) => api.post('/crm/customers/batch-delete', ids).then(r => r.data),
  export: () => api.get('/crm/export/customers').then(r => r.data),
};

// ─── Orders ───
export const orderAPI = {
  list: (params) => api.get('/crm/orders', { params }).then(r => r.data),
  get: (id) => api.get('/crm/orders/' + id).then(r => r.data),
  create: (data) => api.post('/crm/orders', data).then(r => r.data),
  update: (id, data) => api.put('/crm/orders/' + id, data).then(r => r.data),
  delete: (id) => api.delete('/crm/orders/' + id).then(r => r.data),
  updateStatus: (id, status) => api.patch('/crm/orders/' + id + '/status', { status }).then(r => r.data),
  updateDeliveryNotes: (id, delivery_notes) =>
    api.patch('/crm/orders/' + id + '/delivery-notes', { delivery_notes }).then(r => r.data),
  batchDelete: (ids) => api.post('/crm/orders/batch-delete', ids).then(r => r.data),
  export: (params) => api.get('/crm/export/orders', { params }).then(r => r.data),
};

// ─── Notifications ───
export const notificationAPI = {
  list: (params) => api.get('/crm/notifications', { params }).then(r => r.data),
  markRead: (id) => api.patch('/crm/notifications/read/' + id).then(r => r.data),
  markAllRead: () => api.post('/crm/notifications/read-all').then(r => r.data),
};

// ─── 财务记账 ───
export const ledgerAPI = {
  options: (ledgerType) => api.get('/crm/ledger/options/' + ledgerType).then(r => r.data),
  list: (params) => api.get('/crm/ledger/records', { params }).then(r => r.data),
  create: (data) => api.post('/crm/ledger/records', data).then(r => r.data),
  update: (id, data) => api.put('/crm/ledger/records/' + id, data).then(r => r.data),
  delete: (id) => api.delete('/crm/ledger/records/' + id).then(r => r.data),
  batchDelete: (ids) => api.post('/crm/ledger/records/batch-delete', ids).then(r => r.data),
  yearlyStats: (ledgerType, year) =>
    api.get('/crm/ledger/stats/' + ledgerType + '/yearly', { params: { year } }).then(r => r.data),
  categoryStats: (ledgerType, recordType, year) =>
    api.get('/crm/ledger/stats/' + ledgerType + '/category', { params: { record_type: recordType, year } }).then(r => r.data),
};

// ─── Upload ───
export const uploadAPI = {
  upload: (file) => {
    const form = new FormData();
    form.append('file', file);
    return api.post('/crm/upload', form).then(r => r.data);
  },
};

export default api;
