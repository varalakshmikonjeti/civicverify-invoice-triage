import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, Settings, Download } from 'lucide-react';
import {
  apiUrl,
  isBackendAvailable,
  fetchHealth,
  fetchInvoices,
  fetchSampleList,
  ingestSampleInvoice,
  uploadInvoiceFile,
  saveInvoiceEdits,
  reextractInvoiceById,
  submitInvoiceDecision,
  deleteInvoiceById,
} from './api';
import { localFallbackApi } from './localFallback';
import { UploadPanel } from './components/UploadPanel';
import { QueueSidebar } from './components/QueueSidebar';
import { InvoiceWorkbench } from './components/InvoiceWorkbench';
import { AuditDialog } from './components/AuditDialog';
import { SettingsDialog } from './components/SettingsDialog';

export default function App() {
  const [invoices, setInvoices] = useState([]);
  const [stats, setStats] = useState({
    total: 0,
    safeToApprove: 0,
    needsHumanLook: 0,
    blocked: 0,
    approved: 0,
    pendingReview: 0,
    totalPendingAmount: 0,
  });
  const [samples, setSamples] = useState([]);
  const [health, setHealth] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [filters, setFilters] = useState({
    search: '',
    triage_status: 'ALL',
    workflow_status: 'ALL',
  });
  const [busy, setBusy] = useState(false);
  const [banner, setBanner] = useState(null);
  const [actionFeedback, setActionFeedback] = useState(null);
  const [auditOpen, setAuditOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const loadInvoices = useCallback(async (activeFilters) => {
    const data = await fetchInvoices(activeFilters);
    setInvoices(data.invoices);
    setStats(data.stats);
    setSelectedId((prev) => {
      if (prev && data.invoices.some((i) => i.id === prev)) return prev;
      return data.invoices[0]?.id || null;
    });
  }, []);

  useEffect(() => {
    Promise.all([fetchHealth(), fetchSampleList()])
      .then(([healthData, sampleData]) => {
        setHealth(healthData);
        setSamples(sampleData.samples || []);
      })
      .catch((err) => {
        setBanner({ type: 'error', text: err.message });
      });
  }, []);

  useEffect(() => {
    loadInvoices(filters).catch((err) => {
      setBanner({ type: 'error', text: err.message });
    });
  }, [filters, loadInvoices]);

  const handleUploadFile = async (file) => {
    setBusy(true);
    setBanner({ type: 'info', text: `Extracting and verifying "${file.name}"...` });
    try {
      const { invoice } = await uploadInvoiceFile(file);
      await loadInvoices(filters);
      setSelectedId(invoice.id);
      setBanner({
        type: 'info',
        text: `Processed "${invoice.file_name}" → Triage: ${invoice.triage_status.replaceAll('_', ' ')}`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleRunSample = async (filename) => {
    setBusy(true);
    setBanner({ type: 'info', text: `Running verification sample "${filename}"...` });
    try {
      const { invoice } = await ingestSampleInvoice(filename);
      await loadInvoices(filters);
      setSelectedId(invoice.id);
      setBanner({
        type: 'info',
        text: `Sample "${filename}" processed → ${invoice.triage_status.replaceAll('_', ' ')}`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdits = async (id, payload) => {
    setBusy(true);
    try {
      const { invoice } = await saveInvoiceEdits(id, payload);
      await loadInvoices(filters);
      setSelectedId(invoice.id);
      const msg = `Saved corrections & re-validated. Triage is now: ${invoice.triage_status.replaceAll('_', ' ')}.`;
      setBanner({ type: 'info', text: msg });
      setActionFeedback({ invoiceId: invoice.id, type: 'info', text: msg });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
      setActionFeedback({ invoiceId: id, type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleReextract = async (id) => {
    setBusy(true);
    setBanner({ type: 'info', text: 'Re-running OCR / AI extraction on source document...' });
    try {
      const { invoice } = await reextractInvoiceById(id);
      await loadInvoices(filters);
      setSelectedId(invoice.id);
      const msg = `Re-extracted via ${invoice.extraction_provider} → Triage: ${invoice.triage_status.replaceAll('_', ' ')}.`;
      setBanner({ type: 'info', text: msg });
      setActionFeedback({ invoiceId: invoice.id, type: 'info', text: msg });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
      setActionFeedback({ invoiceId: id, type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleDecision = async (id, payload) => {
    setBusy(true);
    try {
      const { invoice } = await submitInvoiceDecision(id, payload);
      await loadInvoices(filters);
      setSelectedId(invoice.id);
      const msg =
        invoice.workflow_status === 'APPROVED'
          ? 'Approved for Payment! Saved in database and ready under "Export Approved CSV" & the Approved tab.'
          : invoice.workflow_status === 'FLAGGED'
            ? 'Flagged for Supervisor review. Saved in database and visible under the Flagged tab.'
            : 'Invoice Rejected. Saved in database and visible under the Rejected tab.';
      setBanner({ type: 'info', text: msg });
      setActionFeedback({ invoiceId: invoice.id, type: 'info', text: msg });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
      setActionFeedback({ invoiceId: id, type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id) => {
    setBusy(true);
    try {
      await deleteInvoiceById(id);
      await loadInvoices(filters);
      setBanner({ type: 'info', text: 'Invoice removed from queue.' });
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const selectedInvoice = invoices.find((inv) => inv.id === selectedId) || null;
  const primaryCurrency = selectedInvoice?.currency || invoices[0]?.currency || 'INR';
  const pendingSymbol =
    primaryCurrency === 'INR'
      ? '₹'
      : primaryCurrency === 'USD'
        ? '$'
        : primaryCurrency === 'EUR'
          ? '€'
          : '£';

  return (
    <div>
      <header className="app-header">
        <div className="brand">
          <ShieldCheck size={28} aria-hidden="true" />
          <div>
            <h1 className="brand-title">CivicVerify — Council Invoice Triage</h1>
            <p className="brand-subtitle">
              AI-assisted extraction, arithmetic reconciliation, and duplicate payment guard
            </p>
          </div>
        </div>

        <div className="header-actions">
          <button
            type="button"
            className="btn btn-header"
            onClick={async () => {
              if (await isBackendAvailable()) {
                window.location.href = apiUrl('/api/invoices/export/csv?workflow_status=APPROVED');
              } else {
                const csv = localFallbackApi.exportApprovedCsv();
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'council-approved-invoices.csv';
                a.click();
                URL.revokeObjectURL(url);
              }
            }}
          >
            <Download size={15} aria-hidden="true" />
            Export Approved CSV
          </button>
          <button
            type="button"
            className="btn btn-header"
            onClick={() => setSettingsOpen(true)}
          >
            <Settings size={15} aria-hidden="true" />
            Extractor &amp; DB Settings
          </button>
        </div>
      </header>

      <main>
        <section className="stats-strip" aria-label="Queue Summary Metrics">
          <div className="stat-card">
            <div className="stat-label">Safe to Approve</div>
            <div className="stat-value tabular" style={{ color: 'var(--safe-fg)' }}>{stats.safeToApprove}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Needs Human Look</div>
            <div className="stat-value tabular" style={{ color: 'var(--warn-fg)' }}>{stats.needsHumanLook}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Blocked / Duplicates</div>
            <div className="stat-value tabular" style={{ color: 'var(--block-fg)' }}>{stats.blocked}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Approved for Payment</div>
            <div className="stat-value tabular">{stats.approved}</div>
          </div>
          <div className="stat-card">
            <div className="stat-label">Pending Value</div>
            <div className="stat-value tabular">
              {pendingSymbol}{Number(stats.totalPendingAmount || 0).toLocaleString(primaryCurrency === 'INR' ? 'en-IN' : undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
        </section>

        {banner && (
          <>
            <div
              className={`status-banner${banner.type === 'error' ? ' error' : ''}`}
              role="status"
              aria-live="polite"
            >
              {banner.text}
            </div>
            <div
              className={`toast-floating${banner.type === 'error' ? ' error' : ''}`}
              role="status"
            >
              <span>{banner.text}</span>
              <button
                type="button"
                className="btn btn-header btn-sm"
                onClick={() => setBanner(null)}
                aria-label="Dismiss notification"
              >
                ×
              </button>
            </div>
          </>
        )}

        <div className="workspace-shell">
          <QueueSidebar
            invoices={invoices}
            selectedId={selectedId}
            onSelect={setSelectedId}
            filters={filters}
            onFilterChange={setFilters}
            uploadSlot={
              <UploadPanel
                samples={samples}
                onUploadFile={handleUploadFile}
                onRunSample={handleRunSample}
                busy={busy}
              />
            }
          />

          <InvoiceWorkbench
            invoice={selectedInvoice}
            onSaveEdits={handleSaveEdits}
            onReextract={handleReextract}
            onDecision={handleDecision}
            onDelete={handleDelete}
            onOpenAudit={() => setAuditOpen(true)}
            lastActionFeedback={actionFeedback}
            busy={busy}
          />
        </div>
      </main>

      <AuditDialog
        isOpen={auditOpen}
        onClose={() => setAuditOpen(false)}
        invoice={selectedInvoice}
      />

      <SettingsDialog
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        health={health}
      />
    </div>
  );
}
