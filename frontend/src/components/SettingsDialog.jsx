import { useId, useState } from 'react';
import { useModalDialog } from '../hooks/useModalDialog';

export function SettingsDialog({ isOpen, onClose, health }) {
  const titleId = useId();
  const keyInputId = useId();
  const dialogRef = useModalDialog(isOpen, onClose);
  const [apiKey, setApiKey] = useState(() => sessionStorage.getItem('civicverify_gemini_key') || '');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (apiKey.trim()) {
      sessionStorage.setItem('civicverify_gemini_key', apiKey.trim());
    } else {
      sessionStorage.removeItem('civicverify_gemini_key');
    }
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="app-dialog"
      aria-labelledby={titleId}
      {...({ closedby: 'any' })}
    >
      <div className="dialog-header">
        <h2 id={titleId}>Extraction &amp; System Settings</h2>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
          Close
        </button>
      </div>
      <form onSubmit={handleSubmit}>
        <div className="dialog-body" style={{ display: 'grid', gap: '0.85rem' }}>
          <div style={{ fontSize: '0.86rem', background: 'var(--surface-alt)', padding: '0.75rem', borderRadius: 8, border: '1px solid var(--border)' }}>
            <div><strong>SQLite Database Path:</strong> <code>{health?.db?.path || 'Connected'}</code></div>
            <div style={{ marginTop: 4 }}>
              <strong>Server AI Status:</strong>{' '}
              {health?.aiConfigured?.gemini
                ? 'Gemini API configured in backend .env'
                : health?.aiConfigured?.openai
                  ? 'OpenAI API configured in backend .env'
                  : 'Running Local PDF & Heuristic Parser (no server API key set)'}
            </div>
          </div>

          <div className="field-group">
            <label htmlFor={keyInputId}>Optional Gemini API Key (session-only for Vision OCR on scanned images)</label>
            <input
              id={keyInputId}
              type="password"
              className="input"
              placeholder="AIza..."
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
            />
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
              Stored only in your browser&apos;s sessionStorage and sent via header when uploading scanned images/PDFs. Leave blank to use the built-in local PDF &amp; heuristic parser.
            </span>
          </div>
        </div>
        <div className="dialog-footer">
          <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary btn-sm">
            Save Settings
          </button>
        </div>
      </form>
    </dialog>
  );
}
