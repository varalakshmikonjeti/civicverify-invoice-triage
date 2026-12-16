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

export async function fetchHealth() {
  const res = await fetch(apiUrl('/api/invoices/health'));
  if (!res.ok) throw new Error('Backend health check failed.');
  return res.json();
}

export async function fetchInvoices(filters = {}) {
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
  return res.json();
}

export async function fetchSampleList() {
  const res = await fetch(apiUrl('/api/invoices/samples'));
  if (!res.ok) throw new Error('Failed to load sample invoice list.');
  return res.json();
}

export async function ingestSampleInvoice(filename) {
  const res = await fetch(apiUrl(`/api/invoices/samples/${encodeURIComponent(filename)}`), {
    method: 'POST',
    headers: buildHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to ingest sample invoice.');
  return data;
}

export async function uploadInvoiceFile(file) {
  const formData = new FormData();
  formData.append('invoice', file);
  const res = await fetch(apiUrl('/api/invoices/upload'), {
    method: 'POST',
    headers: buildHeaders(),
    body: formData,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Upload failed.');
  return data;
}

export async function saveInvoiceEdits(id, payload) {
  const res = await fetch(apiUrl(`/api/invoices/${encodeURIComponent(id)}`), {
    method: 'PUT',
    headers: buildHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to save changes.');
  return data;
}

export async function reextractInvoiceById(id) {
  const res = await fetch(apiUrl(`/api/invoices/${encodeURIComponent(id)}/reextract`), {
    method: 'POST',
    headers: buildHeaders(),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to re-extract invoice.');
  return data;
}

export async function submitInvoiceDecision(id, payload) {
  const res = await fetch(apiUrl(`/api/invoices/${encodeURIComponent(id)}/decision`), {
    method: 'POST',
    headers: buildHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to record decision.');
  return data;
}

export async function deleteInvoiceById(id) {
  const res = await fetch(apiUrl(`/api/invoices/${encodeURIComponent(id)}`), {
    method: 'DELETE',
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Failed to delete invoice.');
  return data;
}
