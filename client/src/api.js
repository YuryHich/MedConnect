import axios from 'axios';

// В Docker Nginx проксирует /api на backend, в разработке то же делает Vite (vite.config.js)
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 15000,
});

export const TOKEN_KEY = 'medconnect.token';
export const USER_KEY = 'medconnect.user';

export const getToken = () => localStorage.getItem(TOKEN_KEY);

export function saveSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function saveUser(user) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Ошибка приводится к виду { message, status, code, details, current }
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isCancel(error)) return Promise.reject(error);
    const data = error.response?.data || {};
    if (error.response?.status === 401 && getToken()) {
      clearSession();
      window.dispatchEvent(new CustomEvent('medconnect:unauthorized', { detail: data.error }));
    }
    const message = data.error
      || (error.code === 'ECONNABORTED' ? 'Сервер долго не отвечает, попробуйте ещё раз' : null)
      || (error.response ? `Ошибка сервера: ${error.response.status}` : 'Нет связи с сервером');
    return Promise.reject(Object.assign(new Error(message), {
      status: error.response?.status ?? 0,
      code: data.code,
      details: data.details,
      current: data.current,
    }));
  }
);

const data = (request) => request.then((response) => response.data);

// --- справочные данные ------------------------------------------------------
export const fetchConfig = () => data(api.get('/config/validation'));
export const fetchHolidays = (year) => data(api.get('/holidays', { params: { year } }));

// --- аутентификация ---------------------------------------------------------
export const login = (body) => data(api.post('/auth/login', body));
export const register = (body) => data(api.post('/auth/register', body));
export const verifyEmail = (token) => data(api.post('/auth/verify-email', { token }));
export const resendVerification = (email) => data(api.post('/auth/resend-verification', { email }));
export const forgotPassword = (email) => data(api.post('/auth/forgot-password', { email }));
export const resetPassword = (body) => data(api.post('/auth/reset-password', body));
export const fetchMe = () => data(api.get('/auth/me'));
export const updateMe = (body) => data(api.patch('/auth/me', body));
export const changePassword = (body) => data(api.post('/auth/change-password', body));
export const deleteMe = (password) => data(api.delete('/auth/me', { data: { password } }));

// --- врачи и отзывы ---------------------------------------------------------
export const fetchDoctors = (params, signal) => data(api.get('/doctors', { params, signal }));
export const fetchSpecialties = () => data(api.get('/doctors/specialties'));
export const fetchUnlinkedDoctors = () => data(api.get('/doctors/unlinked'));
export const fetchDoctor = (id, signal) => data(api.get(`/doctors/${id}`, { signal }));
export const updateDoctor = (id, body) => data(api.patch(`/doctors/${id}`, body));
export const fetchSlots = (id, date, signal) => data(api.get(`/doctors/${id}/slots`, { params: { date }, signal }));
export const fetchWeather = (id) => data(api.get(`/doctors/${id}/weather`));
export const fetchReviews = (id) => data(api.get(`/doctors/${id}/reviews`));
export const addReview = (id, body) => data(api.post(`/doctors/${id}/reviews`, body));
export const deleteReview = (id, reviewId) => data(api.delete(`/doctors/${id}/reviews/${reviewId}`));

// --- консультации -----------------------------------------------------------
export const fetchConsultations = (params, signal) => data(api.get('/consultations', { params, signal }));
export const fetchConsultation = (id, signal) => data(api.get(`/consultations/${id}`, { signal }));
export const bookConsultation = (body) => data(api.post('/consultations', body));
export const setConsultationStatus = (id, body) => data(api.patch(`/consultations/${id}/status`, body));

// --- администрирование ------------------------------------------------------
export const fetchUsers = (params, signal) => data(api.get('/users', { params, signal }));
export const changeUserRole = (id, body) => data(api.patch(`/users/${id}/role`, body));
export const deleteUser = (id) => data(api.delete(`/users/${id}`));
export const fetchStats = () => data(api.get('/stats'));

export default api;
