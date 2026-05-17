// Minimal axios wrapper that injects the JWT token and handles 401s.
import axios from 'axios';

const api = axios.create({ baseURL: '/api' });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('auditly_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (r) => r,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem('auditly_token');
      localStorage.removeItem('auditly_user');
      // Only redirect if we're not already on a login page
      if (!/\/login/.test(window.location.pathname)) {
        window.location.href = '/login/faculty';
      }
    }
    return Promise.reject(err);
  }
);

export default api;
