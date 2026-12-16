import { useId } from 'react';
import { TriageBadge, WorkflowBadge } from './TriageBadge';

function formatMoney(amount, currency = 'INR') {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return '—';
  const symbol =
    currency === 'INR' ? '₹' : currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '£';
  const locale = currency === 'INR' ? 'en-IN' : undefined;
  return `${symbol}${Number(amount).toLocaleString(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function QueueSidebar({
  invoices,
  selectedId,
  onSelect,
  filters,
  onFilterChange,
  uploadSlot,
}) {
  const searchId = useId();
  const triageId = useId();
  const statusId = useId();

  return (
    <aside className="panel" aria-label="Invoice Queue">
      <div className="panel-header">
        <h2 className="panel-title">Invoice Intake &amp; Queue ({invoices.length})</h2>
      </div>

      {uploadSlot}

      <div className="queue-filters">
        <div className="field-group">
          <label htmlFor={searchId}>Search vendor, invoice #, or file</label>
          <input
            id={searchId}
            type="search"
            className="input"
            placeholder="e.g. Oakwood, INV-2026..."
            autocorrect="off"
            autocapitalize="off"
            spellCheck={false}
            value={filters.search}
            onChange={(e) => onFilterChange({ ...filters, search: e.target.value })}
          />
        </div>

        <div className="form-grid">
          <div className="field-group">
            <label htmlFor={triageId}>Triage Risk</label>
            <select
              id={triageId}
              className="select"
              value={filters.triage_status}
              onChange={(e) => onFilterChange({ ...filters, triage_status: e.target.value })}
            >
              <option value="ALL">All Triage</option>
              <option value="SAFE_TO_APPROVE">Safe to Approve</option>
              <option value="NEEDS_HUMAN_LOOK">Needs Human Look</option>
              <option value="BLOCKED">Blocked</option>
            </select>
          </div>

          <div className="field-group">
            <label htmlFor={statusId}>Clerk Status</label>
            <select
              id={statusId}
              className="select"
              value={filters.workflow_status}
              onChange={(e) => onFilterChange({ ...filters, workflow_status: e.target.value })}
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING_REVIEW">Pending Review</option>
              <option value="APPROVED">Approved</option>
              <option value="FLAGGED">Flagged</option>
              <option value="REJECTED">Rejected</option>
            </select>
          </div>
        </div>
      </div>

      <div className="quick-tabs" role="group" aria-label="Quick status filter">
        {[
          ['ALL', 'All'],
          ['PENDING_REVIEW', 'Pending'],
          ['APPROVED', 'Approved'],
          ['FLAGGED', 'Flagged'],
          ['REJECTED', 'Rejected'],
        ].map(([val, label]) => (
          <button
            key={val}
            type="button"
            className={`quick-tab${filters.workflow_status === val ? ' active' : ''}`}
            onClick={() => onFilterChange({ ...filters, workflow_status: val })}
          >
            {label}
          </button>
        ))}
      </div>

      {invoices.length === 0 ? (
        <div className="empty-state" style={{ padding: '1.75rem 1rem' }}>
          No invoices match the current filter. Upload a PDF/image or click a test sample above.
        </div>
      ) : (
        <ul className="queue-list">
          {invoices.map((inv) => (
            <li key={inv.id} className="queue-item">
              <button
                type="button"
                className={`queue-item-btn${inv.id === selectedId ? ' selected' : ''}`}
                aria-current={inv.id === selectedId ? 'true' : undefined}
                onClick={() => onSelect(inv.id)}
              >
                <div className="queue-item-top">
                  <span className="queue-vendor">{inv.vendor_name || inv.file_name}</span>
                  <span className="queue-amount tabular">{formatMoney(inv.total_amount, inv.currency)}</span>
                </div>
                <div className="queue-meta">
                  <span>{inv.invoice_number || 'No Invoice #'}</span>
                  <span>{inv.invoice_date || 'No Date'}</span>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginTop: '0.15rem' }}>
                  <TriageBadge status={inv.triage_status} />
                  <WorkflowBadge status={inv.workflow_status} />
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
