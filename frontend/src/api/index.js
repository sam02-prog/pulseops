import api from './client.js';

export const authApi = {
  signup: (payload) => api.post('/auth/signup', payload).then((r) => r.data.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data.data),
  me: () => api.get('/auth/me').then((r) => r.data.data),
};

export const monitorsApi = {
  list: () => api.get('/monitors').then((r) => r.data),
  create: (payload) => api.post('/monitors', payload).then((r) => r.data.data),
  update: (id, payload) => api.patch(`/monitors/${id}`, payload).then((r) => r.data.data),
  remove: (id) => api.delete(`/monitors/${id}`).then((r) => r.data),
  check: (id) => api.post(`/monitors/${id}/check`).then((r) => r.data.data),
  logs: (id, limit = 50) =>
    api.get(`/monitors/${id}/logs`, { params: { limit } }).then((r) => r.data.data),
};

export const incidentsApi = {
  list: (status) =>
    api
      .get('/incidents', { params: status ? { status } : {} })
      .then((r) => r.data.data),
  update: (id, payload) =>
    api.patch(`/incidents/${id}`, payload).then((r) => r.data.data),
};
