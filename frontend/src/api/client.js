import axios from 'axios';

const TOKEN_KEY = 'pulseops_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const data = error.response?.data;
    let message = data?.error || error.message || 'Request failed';

    // Show the first field error from validation details
    if (data?.details && typeof data.details === 'object') {
      const first = Object.values(data.details)[0];
      if (Array.isArray(first) && first.length) message = first[0];
    }

    if (status === 401 && tokenStore.get()) {
      tokenStore.clear();
      window.dispatchEvent(new Event('pulseops:unauthorized'));
    }

    return Promise.reject(Object.assign(new Error(message), { status, details: data?.details }));
  }
);

export default api;
