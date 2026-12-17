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

async function fetchProtectedPdf(pdfId, download = false) {
  const token = getToken();
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  const url = `/api/students/pdfs/${pdfId}/view${download ? '?download=1' : ''}`;
  const res = await fetch(url, { method: 'GET', headers });
  if (res.status === 401) {
    setToken('');
    window.dispatchEvent(new Event('auth-expired'));
  }
  if (!res.ok) {
    let msg = 'No se pudo cargar el documento PDF.';
    try {
      const errData = await res.json();
      if (errData?.error) msg = errData.error;
    } catch {
      // mantener mensaje por defecto
    }
    throw new Error(msg);
  }
  return res.blob();
}

export const api = {
  get: (url) => request(url, { method: 'GET' }),
  post: (url, body) => request(url, { method: 'POST', body }),
  put: (url, body) => request(url, { method: 'PUT', body }),
  del: (url) => request(url, { method: 'DELETE' }),
  upload: (url, formData) => request(url, { method: 'POST', body: formData }),
  fetchPdfBlob: (pdfId, download = false) => fetchProtectedPdf(pdfId, download),
  downloadPdf: async (pdfId, filename = 'documento.pdf') => {
    const blob = await fetchProtectedPdf(pdfId, true);
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename || 'documento.pdf';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
  },
  pdfViewUrl: (pdfId, download = false) =>
    `/api/students/pdfs/${pdfId}/view?token=${encodeURIComponent(getToken())}${download ? '&download=1' : ''}`,
  exportUrl: (type, params = {}) => {
    const sp = new URLSearchParams({ ...params, token: getToken() });
    return `/api/reports/export/${type}?${sp.toString()}`;
  },
  backupUrl: () => `/api/reports/backup?token=${encodeURIComponent(getToken())}`
};
