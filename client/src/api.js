const TOKEN_KEY = 'samanes_archivo_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || '';
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(url, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!(options.body instanceof FormData) && options.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(url, {
    ...options,
    headers,
    body:
      options.body && !(options.body instanceof FormData) && typeof options.body !== 'string'
        ? JSON.stringify(options.body)
        : options.body
  });

  if (res.status === 401 && !url.includes('/api/auth/login')) {
    setToken('');
    window.dispatchEvent(new Event('auth-expired'));
  }

  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    throw new Error((data && data.error) || 'Ocurrió un error al procesar la solicitud.');
  }
  return data;
}

export const api = {
  get: (url) => request(url, { method: 'GET' }),
  post: (url, body) => request(url, { method: 'POST', body }),
  put: (url, body) => request(url, { method: 'PUT', body }),
  del: (url) => request(url, { method: 'DELETE' }),
  upload: (url, formData) => request(url, { method: 'POST', body: formData }),
  pdfViewUrl: (pdfId, download = false) =>
    `/api/students/pdfs/${pdfId}/view?token=${encodeURIComponent(getToken())}${download ? '&download=1' : ''}`,
  exportUrl: (type, params = {}) => {
    const sp = new URLSearchParams({ ...params, token: getToken() });
    return `/api/reports/export/${type}?${sp.toString()}`;
  },
  backupUrl: () => `/api/reports/backup?token=${encodeURIComponent(getToken())}`
};
