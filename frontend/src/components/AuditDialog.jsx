import { useId } from 'react';
import { useModalDialog } from '../hooks/useModalDialog';

export function AuditDialog({ isOpen, onClose, invoice }) {
  const titleId = useId();
  const dialogRef = useModalDialog(isOpen, onClose);

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' })}
    >
      <div className="dialog-header">
        <h2 id={titleId}>Audit Trail — {invoice?.invoice_number || invoice?.file_name}</h2>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="dialog-body">
        {!invoice || !invoice.audit_logs?.length ? (
          <p>No audit events recorded yet.</p>
        ) : (
          <ul className="audit-list">
            {invoice.audit_logs.map((entry) => (
              <li key={entry.id} className="audit-entry">
                <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700 }}>
                  <span>{entry.action}</span>
                  <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>
                    {new Date(entry.created_at).toLocaleString()}
                  </span>
                </div>
                <div style={{ marginTop: 2 }}>
                  <strong>Actor:</strong> {entry.actor}
                </div>
                {entry.details && <div style={{ marginTop: 2 }}>{entry.details}</div>}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="dialog-footer">
        <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>
          Done
        </button>
      </div>
    </dialog>
  );
}
