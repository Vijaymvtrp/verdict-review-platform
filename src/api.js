async function request(url, options = {}) {
  const res = await fetch(url, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  getConfig: () => request('/api/config'),
  getMe: () => request('/api/auth/me'),
  googleAuth: (credential) =>
    request('/api/auth/google', { method: 'POST', body: JSON.stringify({ credential }) }),
  demoAuth: (role) =>
    request('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role }) }),
  adminLogin: (username, password) =>
    request('/api/auth/admin-login', { method: 'POST', body: JSON.stringify({ username, password }) }),
  setUsername: (username) =>
    request('/api/auth/username', { method: 'POST', body: JSON.stringify({ username }) }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),

  getFeedReviews: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/reviews${qs ? `?${qs}` : ''}`);
  },
  getItems: (params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/items${qs ? `?${qs}` : ''}`);
  },
  createItem: (payload) =>
    request('/api/items', { method: 'POST', body: JSON.stringify(payload) }),
  getItem: (id, params = {}) => {
    const qs = new URLSearchParams(params).toString();
    return request(`/api/items/${id}${qs ? `?${qs}` : ''}`);
  },

  getReview: (id) => request(`/api/reviews/${id}`),
  createReview: (payload) =>
    request('/api/reviews', { method: 'POST', body: JSON.stringify(payload) }),
  updateReview: (id, payload) =>
    request(`/api/reviews/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  deleteReview: (id) => request(`/api/reviews/${id}`, { method: 'DELETE' }),
  viewReview: (id) => request(`/api/reviews/${id}/view`, { method: 'POST' }),
  voteReview: (id, vote) =>
    request(`/api/reviews/${id}/vote`, { method: 'POST', body: JSON.stringify({ vote }) }),
  reportReview: (id, payload) =>
    request(`/api/reviews/${id}/report`, { method: 'POST', body: JSON.stringify(payload) }),

  getProfile: (username) => request(`/api/users/${encodeURIComponent(username)}`),
  updateMe: (payload) =>
    request('/api/users/me', { method: 'PATCH', body: JSON.stringify(payload) }),
  toggleFollow: (username) =>
    request(`/api/users/${encodeURIComponent(username)}/follow`, { method: 'POST' }),

  getDashboard: () => request('/api/dashboard'),

  adminOverview: () => request('/api/admin/overview'),
  adminUsers: () => request('/api/admin/users'),
  adminUpdateUser: (id, payload) =>
    request(`/api/admin/users/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  adminReviews: () => request('/api/admin/reviews'),
  adminToggleReview: (id, isHidden) =>
    request(`/api/admin/reviews/${id}`, { method: 'PATCH', body: JSON.stringify({ isHidden }) }),
  adminDeleteReview: (id) => request(`/api/admin/reviews/${id}`, { method: 'DELETE' }),
  adminReports: () => request('/api/admin/reports'),
  adminResolveReport: (id, payload) =>
    request(`/api/admin/reports/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  adminCreateItem: (payload) =>
    request('/api/admin/items', { method: 'POST', body: JSON.stringify(payload) }),
  adminUpdateItem: (id, payload) =>
    request(`/api/admin/items/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  adminDeleteItem: (id) => request(`/api/admin/items/${id}`, { method: 'DELETE' }),
};
