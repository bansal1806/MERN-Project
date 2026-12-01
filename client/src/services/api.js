const DEFAULT_BASE = import.meta.env.PROD ? '/api/v1' : 'http://localhost:5000/api/v1';

export const API_BASE = (import.meta.env.VITE_API_URL || DEFAULT_BASE).replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message, { status, code, details } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

function buildUrl(endpoint, query) {
  const url = `${API_BASE}${endpoint}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') params.set(key, value);
  }
  const qs = params.toString();
  return qs ? `${url}?${qs}` : url;
}

async function send(endpoint, { method = 'GET', body, query, headers } = {}) {
  const isFormData = body instanceof FormData;
  return fetch(buildUrl(endpoint, query), {
    method,
    credentials: 'include',
    headers: {
      ...(body && !isFormData ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : isFormData ? body : JSON.stringify(body),
  });
}

const NO_REFRESH = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'];

let refreshing = null;

async function refreshSession() {
  refreshing ??= send('/auth/refresh', { method: 'POST' })
    .then((res) => res.ok)
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export async function apiRequest(endpoint, options = {}) {
  let res = await send(endpoint, options);
  const canRetry = res.status === 401 && !NO_REFRESH.includes(endpoint);
  if (canRetry && (await refreshSession())) res = await send(endpoint, options);

  const json = await res.json().catch(() => ({}));
  if (!res.ok || json.success === false) {
    throw new ApiError(json.error?.message || json.message || `Request failed (${res.status})`, {
      status: res.status,
      code: json.error?.code,
      details: json.error?.details,
    });
  }
  return json;
}

export async function apiFetch(endpoint, options) {
  const json = await apiRequest(endpoint, options);
  return json.data;
}

export async function apiList(endpoint, options) {
  const json = await apiRequest(endpoint, options);
  return { items: json.data ?? [], meta: json.meta ?? {} };
}

export const api = {
  get: (endpoint, query) => apiFetch(endpoint, { query }),
  list: (endpoint, query) => apiList(endpoint, { query }),
  post: (endpoint, body) => apiFetch(endpoint, { method: 'POST', body: body ?? {} }),
  put: (endpoint, body) => apiFetch(endpoint, { method: 'PUT', body: body ?? {} }),
  patch: (endpoint, body) => apiFetch(endpoint, { method: 'PATCH', body: body ?? {} }),
  delete: (endpoint) => apiFetch(endpoint, { method: 'DELETE' }),
  upload: async (files, purpose) => {
    const form = new FormData();
    for (const file of files) form.append('files', file);
    const data = await apiFetch('/uploads', {
      method: 'POST',
      body: form,
      query: { purpose },
    });
    return data.files;
  },
};

export function fileUrl(endpoint) {
  return `${API_BASE}${endpoint}`;
}
