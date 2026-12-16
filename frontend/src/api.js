import { localFallbackApi } from './localFallback';

export const API_BASE = (import.meta.env.VITE_API_BASE || '').replace(/\/$/, '');

export function apiUrl(path) {
  return `${API_BASE}${path}`;
}

export function buildHeaders(extra = {}) {
  const headers = { ...extra };
  const sessionGeminiKey = sessionStorage.getItem('civicverify_gemini_key') || '';
  if (sessionGeminiKey.trim()) {
    headers['x-gemini-api-key'] = sessionGeminiKey.trim();
  }
  return headers;
}

let backendModePromise = null;

async function parseJsonSafe(res) {
  const contentType = res.headers.get('content-type') || '';
  const text = await res.text();
  if (!contentType.includes('application/json') || text.trim().startsWith('<')) {
    const err = new Error('Server returned HTML instead of JSON.');
    err.code = 'NON_JSON_RESPONSE';
    throw err;
  }
  return JSON.parse(text);
}

export async function isBackendAvailable() {
  if (!backendModePromise) {
    backendModePromise = (async () => {
      try {
        const res = await fetch(apiUrl('/api/invoices/health'));
        if (!res.ok) return false;
        const data = await parseJsonSafe(res);
        return Boolean(data && data.ok);
      } catch {
        return false;
      }
    })();
  }
  return backendModePromise;
}

export async function fetchHealth() {
  if (!(await isBackendAvailable())) {
    return localFallbackApi.getHealth();
  }
  const res = await fetch(apiUrl('/api/invoices/health'));
  return parseJsonSafe(res);
}

export async function fetchInvoices(filters = {}) {
  if (!(await isBackendAvailable())) {
    return localFallbackApi.listInvoices(filters);
  }
  const params = new URLSearchParams();
  if (filters.triage_status && filters.triage_status !== 'ALL') {
    params.set('triage_status', filters.triage_status);
  }
  if (filters.workflow_status && filters.workflow_status !== 'ALL') {
    params.set('workflow_status', filters.workflow_status);
  }
  if (filters.search) {
    params.set('search', filters.search);
  }
  const qs = params.toString();
  const res = await fetch(apiUrl(`/api/invoices${qs ? `?${qs}` : ''}`));
  if (!res.ok) throw new Error('Failed to load invoices.');
  return parseJsonSafe(res);
}

export async function fetchSampleList() {
  if (!(await isBackendAvailable())) {
    return localFallbackApi.listSamples();
  }
  const res = await fetch(apiUrl('/api/invoices/samples'));
  if (!res.ok) throw new Error('Failed to load sample invoice list.');
  return parseJsonSafe(res);
}

export async function ingestSampleInvoice(filename) {
  if (!(await isBackendAvailable())) {
    return localFallbackApi.ingestSample(filename);
  }
  const res = await fetch(apiUrl(`/api/invoices/samples/${encodeURIComponent(filename)}`), {
    method: 'POST',
    headers: buildHeaders(),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) throw new Error(data.error || 'Failed to ingest sample invoice.');
  return data;
}

export async function uploadInvoiceFile(file) {
  if (!(await isBackendAvailable())) {
    return localFallbackApi.uploadFile(file);
  }
  const formData = new FormData();
  formData.append('invoice', file);
  const res = await fetch(apiUrl('/api/invoices/upload'), {
    method: 'POST',
    headers: buildHeaders(),
    body: formData,
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) throw new Error(data.error || 'Upload failed.');
  return data;
}

export async function saveInvoiceEdits(id, payload) {
  if (!(await isBackendAvailable())) {
    return localFallbackApi.saveEdits(id, payload);
  }
  const res = await fetch(apiUrl(`/api/invoices/${encodeURIComponent(id)}`), {
    method: 'PUT',
    headers: buildHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) throw new Error(data.error || 'Failed to save changes.');
  return data;
}

export async function reextractInvoiceById(id) {
  if (!(await isBackendAvailable())) {
    throw new Error('Re-extraction of existing files requires the Node.js backend; upload the file again or edit fields directly.');
  }
  const res = await fetch(apiUrl(`/api/invoices/${encodeURIComponent(id)}/reextract`), {
    method: 'POST',
    headers: buildHeaders(),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) throw new Error(data.error || 'Failed to re-extract invoice.');
  return data;
}

export async function submitInvoiceDecision(id, payload) {
  if (!(await isBackendAvailable())) {
    return localFallbackApi.submitDecision(id, payload);
  }
  const res = await fetch(apiUrl(`/api/invoices/${encodeURIComponent(id)}/decision`), {
    method: 'POST',
    headers: buildHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) throw new Error(data.error || 'Failed to record decision.');
  return data;
}

export async function deleteInvoiceById(id) {
  if (!(await isBackendAvailable())) {
    return localFallbackApi.deleteById(id);
  }
  const res = await fetch(apiUrl(`/api/invoices/${encodeURIComponent(id)}`), {
    method: 'DELETE',
  });
  const data = await parseJsonSafe(res);
  if (!res.ok) throw new Error(data.error || 'Failed to delete invoice.');
  return data;
}
