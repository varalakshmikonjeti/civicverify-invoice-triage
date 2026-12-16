import { useEffect, useId, useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  OctagonAlert,
  History,
  Save,
  Trash2,
  FileSearch,
  RefreshCw,
} from 'lucide-react';
import { TriageBadge, WorkflowBadge } from './TriageBadge';
import { LineItemsTable } from './LineItemsTable';
import { apiUrl } from '../api';

function FieldConfidence({ meta }) {
  if (!meta || !meta.level) return null;
  return (
    <span className={`conf-pill conf-${meta.level}`} title={meta.note || ''}>
      {meta.level} conf.
    </span>
  );
}

function toFormState(invoice) {
  return {
    vendor_name: invoice.vendor_name ?? '',
    vendor_tax_id: invoice.vendor_tax_id ?? '',
    invoice_number: invoice.invoice_number ?? '',
    po_number: invoice.po_number ?? '',
    invoice_date: invoice.invoice_date ?? '',
    due_date: invoice.due_date ?? '',
    currency: invoice.currency || 'INR',
    subtotal: invoice.subtotal ?? '',
    tax_amount: invoice.tax_amount ?? '',
    total_amount: invoice.total_amount ?? '',
    clerk_notes: invoice.clerk_notes ?? '',
    line_items: Array.isArray(invoice.line_items) ? invoice.line_items : [],
  };
}

export function InvoiceWorkbench({
  invoice,
  onSaveEdits,
  onReextract,
  onDecision,
  onDelete,
  onOpenAudit,
  lastActionFeedback,
  busy,
}) {
  const formIdPrefix = useId();
  const [form, setForm] = useState(() => (invoice ? toFormState(invoice) : null));
  const [viewMode, setViewMode] = useState('preview');

  useEffect(() => {
    if (invoice) {
      setForm(toFormState(invoice));
      setViewMode(invoice.file_type === 'text/plain' ? 'text' : 'preview');
    } else {
      setForm(null);
    }
  }, [invoice]);

  if (!invoice || !form) {
    return (
      <section className="panel" aria-label="Invoice Review Workbench">
        <div className="empty-state">
          <FileSearch size={42} aria-hidden="true" style={{ opacity: 0.5, marginBottom: '0.6rem' }} />
          <h2 style={{ margin: '0 0 0.4rem', fontSize: '1.1rem', color: 'var(--text)' }}>
            Select or Upload an Invoice to Review
          </h2>
          <p style={{ margin: 0, maxWidth: 480, marginInline: 'auto' }}>
            Upload a supplier PDF, scanned image, or click one of the council test samples on the left to inspect extracted fields, duplicate alerts, and validation checks.
          </p>
        </div>
      </section>
    );
  }

  const conf = invoice.field_confidence || {};
  const isBlocked = invoice.triage_status === 'BLOCKED';
  const fileUrl = invoice.preview_url || apiUrl(`/api/invoices/${encodeURIComponent(invoice.id)}/file`);

  const handleField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmitEdits = (e) => {
    e.preventDefault();
    onSaveEdits(invoice.id, {
      ...form,
      markVerified: true,
    });
  };

  return (
    <section className="panel" aria-label="Invoice Review Workbench">
      <div className="panel-header" style={{ flexWrap: 'wrap' }}>
        <div>
          <h2 className="panel-title">
            {invoice.vendor_name || invoice.file_name} — {invoice.invoice_number || 'Unnumbered'}
          </h2>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginTop: 2 }}>
            File: <strong>{invoice.file_name}</strong> · Extractor: <code>{invoice.extraction_provider}</code>
          </div>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', alignItems: 'center' }}>
          <TriageBadge status={invoice.triage_status} />
          <WorkflowBadge status={invoice.workflow_status} />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={busy}
            onClick={() => onReextract(invoice.id)}
            title="Re-run OCR or Vision AI extraction on the uploaded document"
          >
            <RefreshCw size={14} aria-hidden="true" />
            Re-Run OCR / AI
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onOpenAudit}>
            <History size={14} aria-hidden="true" />
            Audit Log ({invoice.audit_logs?.length || 0})
          </button>
        </div>
      </div>

      <div className="workbench-body">
        {/* Left: Original Document & Raw Text */}
        <div className="source-pane">
          <div className="source-pane-bar">
            <span style={{ fontWeight: 700, fontSize: '0.84rem' }}>Source Document</span>
            <div style={{ display: 'flex', gap: '0.35rem' }}>
              {invoice.file_type !== 'text/plain' && (
                <button
                  type="button"
                  className={`btn btn-sm ${viewMode === 'preview' ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setViewMode('preview')}
                >
                  Document View
                </button>
              )}
              <button
                type="button"
                className={`btn btn-sm ${viewMode === 'text' ? 'btn-primary' : 'btn-secondary'}`}
                onClick={() => setViewMode('text')}
              >
                Extracted Text
              </button>
            </div>
          </div>

          {viewMode === 'preview' && invoice.file_type === 'application/pdf' ? (
            <iframe
              className="doc-frame"
              title={`PDF preview of ${invoice.file_name}`}
              src={fileUrl}
            />
          ) : viewMode === 'preview' && invoice.file_type?.startsWith('image/') ? (
            <img
              className="doc-image"
              src={fileUrl}
              alt={`Scanned invoice ${invoice.file_name}`}
            />
          ) : (
            <pre className="raw-text-box">{invoice.raw_text || 'No raw text extracted.'}</pre>
          )}
        </div>

        {/* Right: Trust Checks + Editable Fields */}
        <div>
          {invoice.duplicate_match && (
            <div
              className={`duplicate-banner${invoice.duplicate_match.severity === 'warn' ? ' warn' : ''}`}
              role="alert"
            >
              <div style={{ fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <OctagonAlert size={18} aria-hidden="true" />
                {invoice.duplicate_match.severity === 'fail'
                  ? 'DUPLICATE INVOICE BLOCKED — DO NOT PAY TWICE'
                  : 'POSSIBLE NEAR-DUPLICATE DETECTED — VERIFY'}
              </div>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.85rem' }}>
                {invoice.duplicate_match.reason}
              </p>
              <div style={{ marginTop: '0.35rem', fontSize: '0.78rem' }}>
                Matched Record: <strong>{invoice.duplicate_match.matchedFileName}</strong> (ID: <code>{invoice.duplicate_match.matchedInvoiceId}</code>, Status: <strong>{invoice.duplicate_match.matchedStatus}</strong>)
              </div>
            </div>
          )}

          <ul className="checks-list" aria-label="Automated Verification Checks">
            {(invoice.validation_checks || []).map((chk) => (
              <li key={chk.id} className={`check-row ${chk.status}`}>
                {chk.status === 'pass' && <CheckCircle2 size={17} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--safe-fg)', marginTop: 1 }} />}
                {chk.status === 'warn' && <AlertTriangle size={17} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--warn-fg)', marginTop: 1 }} />}
                {chk.status === 'fail' && <OctagonAlert size={17} aria-hidden="true" style={{ flexShrink: 0, color: 'var(--block-fg)', marginTop: 1 }} />}
                <div>
                  <strong>{chk.label}:</strong> {chk.detail}
                </div>
              </li>
            ))}
          </ul>

          <form onSubmit={handleSubmitEdits}>
            <fieldset className="fieldset-clean">
              <legend>Extracted Header &amp; Payment Fields</legend>
              <div className="form-grid">
                <div className="field-group">
                  <div className="field-label-row">
                    <label htmlFor={`${formIdPrefix}-vendor`}>Vendor Name *</label>
                    <FieldConfidence meta={conf.vendor_name} />
                  </div>
                  <input
                    id={`${formIdPrefix}-vendor`}
                    type="text"
                    className="input"
                    value={form.vendor_name}
                    onChange={(e) => handleField('vendor_name', e.target.value)}
                  />
                  {conf.vendor_name?.level !== 'high' && conf.vendor_name?.note && (
                    <span className="field-hint">{conf.vendor_name.note}</span>
                  )}
                </div>

                <div className="field-group">
                  <div className="field-label-row">
                    <label htmlFor={`${formIdPrefix}-vat`}>Vendor VAT / Tax ID</label>
                  </div>
                  <input
                    id={`${formIdPrefix}-vat`}
                    type="text"
                    className="input"
                    autocorrect="off"
                    autocapitalize="off"
                    spellCheck={false}
                    value={form.vendor_tax_id}
                    onChange={(e) => handleField('vendor_tax_id', e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <div className="field-label-row">
                    <label htmlFor={`${formIdPrefix}-invno`}>Invoice Number *</label>
                    <FieldConfidence meta={conf.invoice_number} />
                  </div>
                  <input
                    id={`${formIdPrefix}-invno`}
                    type="text"
                    className="input"
                    autocorrect="off"
                    autocapitalize="off"
                    spellCheck={false}
                    value={form.invoice_number}
                    onChange={(e) => handleField('invoice_number', e.target.value)}
                  />
                  {conf.invoice_number?.level !== 'high' && conf.invoice_number?.note && (
                    <span className="field-hint">{conf.invoice_number.note}</span>
                  )}
                </div>

                <div className="field-group">
                  <div className="field-label-row">
                    <label htmlFor={`${formIdPrefix}-po`}>Purchase Order (PO) #</label>
                    <FieldConfidence meta={conf.po_number} />
                  </div>
                  <input
                    id={`${formIdPrefix}-po`}
                    type="text"
                    className="input"
                    autocorrect="off"
                    autocapitalize="off"
                    spellCheck={false}
                    value={form.po_number}
                    onChange={(e) => handleField('po_number', e.target.value)}
                  />
                  {conf.po_number?.level !== 'high' && conf.po_number?.note && (
                    <span className="field-hint">{conf.po_number.note}</span>
                  )}
                </div>

                <div className="field-group">
                  <div className="field-label-row">
                    <label htmlFor={`${formIdPrefix}-invdate`}>Invoice Date (YYYY-MM-DD) *</label>
                    <FieldConfidence meta={conf.invoice_date} />
                  </div>
                  <input
                    id={`${formIdPrefix}-invdate`}
                    type="date"
                    className="input"
                    value={form.invoice_date}
                    onChange={(e) => handleField('invoice_date', e.target.value)}
                  />
                  {conf.invoice_date?.level !== 'high' && conf.invoice_date?.note && (
                    <span className="field-hint">{conf.invoice_date.note}</span>
                  )}
                </div>

                <div className="field-group">
                  <div className="field-label-row">
                    <label htmlFor={`${formIdPrefix}-duedate`}>Due Date (YYYY-MM-DD)</label>
                    <FieldConfidence meta={conf.due_date} />
                  </div>
                  <input
                    id={`${formIdPrefix}-duedate`}
                    type="date"
                    className="input"
                    value={form.due_date}
                    onChange={(e) => handleField('due_date', e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <label htmlFor={`${formIdPrefix}-currency`}>Currency</label>
                  <select
                    id={`${formIdPrefix}-currency`}
                    className="select"
                    value={form.currency}
                    onChange={(e) => handleField('currency', e.target.value)}
                  >
                    <option value="INR">INR (₹)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                  </select>
                </div>

                <div className="field-group">
                  <div className="field-label-row">
                    <label htmlFor={`${formIdPrefix}-subtotal`}>Subtotal</label>
                    <FieldConfidence meta={conf.subtotal} />
                  </div>
                  <input
                    id={`${formIdPrefix}-subtotal`}
                    type="number"
                    step="0.01"
                    className="input tabular"
                    value={form.subtotal}
                    onChange={(e) => handleField('subtotal', e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <div className="field-label-row">
                    <label htmlFor={`${formIdPrefix}-tax`}>Tax / VAT</label>
                    <FieldConfidence meta={conf.tax_amount} />
                  </div>
                  <input
                    id={`${formIdPrefix}-tax`}
                    type="number"
                    step="0.01"
                    className="input tabular"
                    value={form.tax_amount}
                    onChange={(e) => handleField('tax_amount', e.target.value)}
                  />
                </div>

                <div className="field-group">
                  <div className="field-label-row">
                    <label htmlFor={`${formIdPrefix}-total`}>Total Amount *</label>
                    <FieldConfidence meta={conf.total_amount} />
                  </div>
                  <input
                    id={`${formIdPrefix}-total`}
                    type="number"
                    step="0.01"
                    className="input tabular"
                    value={form.total_amount}
                    onChange={(e) => handleField('total_amount', e.target.value)}
                  />
                  {conf.total_amount?.level !== 'high' && conf.total_amount?.note && (
                    <span className="field-hint">{conf.total_amount.note}</span>
                  )}
                </div>
              </div>
            </fieldset>

            <div style={{ marginBottom: '1rem' }}>
              <LineItemsTable
                items={form.line_items}
                onChange={(nextItems) => handleField('line_items', nextItems)}
              />
            </div>

            <div className="field-group" style={{ marginBottom: '1rem' }}>
              <label htmlFor={`${formIdPrefix}-notes`}>Clerk Verification Notes</label>
              <textarea
                id={`${formIdPrefix}-notes`}
                className="textarea"
                placeholder="Record PO check, supplier query, or duplicate confirmation notes..."
                value={form.clerk_notes}
                onChange={(e) => handleField('clerk_notes', e.target.value)}
              />
            </div>

            <div className="action-bar">
              <div className="action-status-row">
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.45rem' }}>
                  <strong>Current Status:</strong>
                  <TriageBadge status={invoice.triage_status} />
                  <WorkflowBadge status={invoice.workflow_status} />
                </div>
                {invoice.reviewed_at && (
                  <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                    Last updated: {new Date(invoice.reviewed_at).toLocaleString()}
                  </span>
                )}
              </div>

              {lastActionFeedback && lastActionFeedback.invoiceId === invoice.id && (
                <div
                  className={`action-feedback${lastActionFeedback.type === 'error' ? ' error' : ''}`}
                  role="status"
                >
                  {lastActionFeedback.text}
                </div>
              )}

              <div className="action-buttons-row">
                <div className="action-buttons">
                  <button type="submit" className="btn btn-primary" disabled={busy}>
                    <Save size={15} aria-hidden="true" />
                    Save Corrections &amp; Re-Validate
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    disabled={busy}
                    onClick={() => onDelete(invoice.id)}
                  >
                    <Trash2 size={15} aria-hidden="true" />
                    Delete
                  </button>
                </div>

                <div className="action-buttons">
                  <button
                    type="button"
                    className="btn btn-safe"
                    disabled={busy || isBlocked || invoice.workflow_status === 'APPROVED'}
                    title={isBlocked ? 'Blocked invoices must be fixed or rejected before approval.' : 'Approve invoice for payment export'}
                    onClick={() =>
                      onDecision(invoice.id, {
                        workflow_status: 'APPROVED',
                        clerk_notes: form.clerk_notes,
                      })
                    }
                  >
                    {invoice.workflow_status === 'APPROVED' ? '✓ Approved' : 'Approve for Payment'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-warn"
                    disabled={busy || invoice.workflow_status === 'FLAGGED'}
                    onClick={() =>
                      onDecision(invoice.id, {
                        workflow_status: 'FLAGGED',
                        clerk_notes: form.clerk_notes,
                      })
                    }
                  >
                    {invoice.workflow_status === 'FLAGGED' ? '⚑ Flagged' : 'Flag for Supervisor'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={busy || invoice.workflow_status === 'REJECTED'}
                    onClick={() =>
                      onDecision(invoice.id, {
                        workflow_status: 'REJECTED',
                        clerk_notes: form.clerk_notes,
                      })
                    }
                  >
                    {invoice.workflow_status === 'REJECTED' ? '✕ Rejected' : 'Reject'}
                  </button>
                </div>
              </div>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
