const express = require('express');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const multer = require('multer');

const {
  insertInvoice,
  getInvoiceById,
  listInvoices,
  updateInvoiceAndRevalidate,
  updateWorkflowStatus,
  deleteInvoice,
  getSummaryStats,
  getDbInfo,
} = require('../db');
const { extractInvoice } = require('../services/extractor');
const { validateInvoice } = require('../services/validator');
const { generateSamples, SAMPLES_DIR } = require('../services/sampleGenerator');

const router = express.Router();

const UPLOADS_DIR = path.resolve(__dirname, '../../uploads');
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowed = [
      'application/pdf',
      'image/png',
      'image/jpeg',
      'image/webp',
      'text/plain',
    ];
    if (allowed.includes(file.mimetype) || /\.(pdf|png|jpe?g|webp|txt)$/i.test(file.originalname)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Upload PDF, PNG, JPG, WEBP, or TXT invoices.'));
    }
  },
});

function inferMimeType(fileName, providedMime) {
  if (providedMime && providedMime !== 'application/octet-stream') return providedMime;
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.pdf') return 'application/pdf';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'text/plain';
}

async function processInvoiceBuffer({ buffer, originalName, mimeType, overrideGeminiKey, overrideOpenAiKey }) {
  const id = `inv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const fileHash = crypto.createHash('sha256').update(buffer).digest('hex');
  const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storedFileName = `${id}_${safeName}`;
  const storedPath = path.join(UPLOADS_DIR, storedFileName);
  fs.writeFileSync(storedPath, buffer);

  const effectiveMime = inferMimeType(originalName, mimeType);
  const extraction = await extractInvoice({
    buffer,
    originalName,
    mimeType: effectiveMime,
    overrideGeminiKey,
    overrideOpenAiKey,
  });

  const candidateRecord = {
    id,
    file_name: originalName,
    file_type: effectiveMime,
    file_path: storedPath,
    file_hash: fileHash,
    extraction_provider: extraction.provider,
    raw_text: extraction.raw_text,
    ...extraction.extracted,
  };

  const validation = validateInvoice(candidateRecord, { excludeId: id });
  candidateRecord.validation_checks = validation.checks;
  candidateRecord.duplicate_match = validation.duplicateMatch;
  candidateRecord.triage_status = validation.triageStatus;
  candidateRecord.workflow_status = 'PENDING_REVIEW';

  return insertInvoice(candidateRecord);
}

router.get('/health', (req, res) => {
  res.json({
    ok: true,
    db: getDbInfo(),
    aiConfigured: {
      gemini: Boolean((process.env.GEMINI_API_KEY || '').trim()),
      openai: Boolean((process.env.OPENAI_API_KEY || '').trim()),
    },
  });
});

router.get('/', (req, res) => {
  const { triage_status, workflow_status, search } = req.query;
  const invoices = listInvoices({ triage_status, workflow_status, search });
  const stats = getSummaryStats();
  res.json({ invoices, stats });
});

router.get('/samples', async (req, res) => {
  try {
    if (!fs.existsSync(SAMPLES_DIR) || fs.readdirSync(SAMPLES_DIR).length === 0) {
      await generateSamples();
    }
    const files = fs.readdirSync(SAMPLES_DIR).sort();
    res.json({ samples: files });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/samples/:filename', async (req, res) => {
  try {
    if (!fs.existsSync(SAMPLES_DIR) || fs.readdirSync(SAMPLES_DIR).length === 0) {
      await generateSamples();
    }
    const filename = path.basename(req.params.filename);
    const fullPath = path.join(SAMPLES_DIR, filename);
    if (!fs.existsSync(fullPath)) {
      return res.status(404).json({ error: `Sample file "${filename}" not found.` });
    }
    const buffer = fs.readFileSync(fullPath);
    const record = await processInvoiceBuffer({
      buffer,
      originalName: filename,
      mimeType: inferMimeType(filename),
      overrideGeminiKey: req.headers['x-gemini-api-key'],
      overrideOpenAiKey: req.headers['x-openai-api-key'],
    });
    res.status(201).json({ invoice: record });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/upload', upload.single('invoice'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No invoice file uploaded under field "invoice".' });
    }
    const record = await processInvoiceBuffer({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      overrideGeminiKey: req.headers['x-gemini-api-key'],
      overrideOpenAiKey: req.headers['x-openai-api-key'],
    });
    res.status(201).json({ invoice: record });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to process invoice.' });
  }
});

router.get('/export/csv', (req, res) => {
  const statusFilter = req.query.workflow_status || 'APPROVED';
  const rows = listInvoices({ workflow_status: statusFilter });
  const headers = [
    'id',
    'vendor_name',
    'vendor_tax_id',
    'invoice_number',
    'po_number',
    'invoice_date',
    'due_date',
    'currency',
    'subtotal',
    'tax_amount',
    'total_amount',
    'triage_status',
    'workflow_status',
    'reviewed_by',
    'reviewed_at',
  ];

  const escapeCsv = (val) => {
    const str = val === null || val === undefined ? '' : String(val);
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };

  const csvLines = [
    headers.join(','),
    ...rows.map((r) => headers.map((h) => escapeCsv(r[h])).join(',')),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="council-approved-invoices.csv"');
  res.send(csvLines.join('\n'));
});

router.get('/:id', (req, res) => {
  const invoice = getInvoiceById(req.params.id);
  if (!invoice) {
    return res.status(404).json({ error: 'Invoice not found.' });
  }
  res.json({ invoice });
});

router.get('/:id/file', (req, res) => {
  const invoice = getInvoiceById(req.params.id);
  if (!invoice || !invoice.file_path || !fs.existsSync(invoice.file_path)) {
    return res.status(404).json({ error: 'Original file not available.' });
  }
  res.setHeader('Content-Type', invoice.file_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${invoice.file_name}"`);
  fs.createReadStream(invoice.file_path).pipe(res);
});

router.put('/:id', (req, res) => {
  const existing = getInvoiceById(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Invoice not found.' });
  }

  const body = req.body || {};
  const merged = {
    ...existing,
    vendor_name: body.vendor_name !== undefined ? body.vendor_name : existing.vendor_name,
    vendor_tax_id: body.vendor_tax_id !== undefined ? body.vendor_tax_id : existing.vendor_tax_id,
    invoice_number: body.invoice_number !== undefined ? body.invoice_number : existing.invoice_number,
    po_number: body.po_number !== undefined ? body.po_number : existing.po_number,
    invoice_date: body.invoice_date !== undefined ? body.invoice_date : existing.invoice_date,
    due_date: body.due_date !== undefined ? body.due_date : existing.due_date,
    currency: body.currency !== undefined ? body.currency : existing.currency,
    subtotal: body.subtotal !== undefined ? (body.subtotal === '' || body.subtotal === null ? null : Number(body.subtotal)) : existing.subtotal,
    tax_amount: body.tax_amount !== undefined ? (body.tax_amount === '' || body.tax_amount === null ? null : Number(body.tax_amount)) : existing.tax_amount,
    total_amount: body.total_amount !== undefined ? (body.total_amount === '' || body.total_amount === null ? null : Number(body.total_amount)) : existing.total_amount,
    clerk_notes: body.clerk_notes !== undefined ? body.clerk_notes : existing.clerk_notes,
    line_items: Array.isArray(body.line_items) ? body.line_items : existing.line_items,
    field_confidence: body.field_confidence || existing.field_confidence,
  };

  // Mark manually edited fields as verified high confidence when clerk explicitly updates them
  if (body.markVerified) {
    for (const key of ['vendor_name', 'invoice_number', 'po_number', 'invoice_date', 'due_date', 'subtotal', 'tax_amount', 'total_amount']) {
      if (merged[key] !== null && merged[key] !== '') {
        merged.field_confidence[key] = { level: 'high', note: 'Verified by accounts clerk.' };
      }
    }
    merged.line_items = merged.line_items.map((li) => ({ ...li, confidence: 'high' }));
  }

  const revalidation = validateInvoice(merged, { excludeId: existing.id });
  const updated = updateInvoiceAndRevalidate(existing.id, merged, revalidation, body.actor || 'Accounts Clerk');
  res.json({ invoice: updated });
});

router.post('/:id/reextract', async (req, res) => {
  try {
    const existing = getInvoiceById(req.params.id);
    if (!existing) {
      return res.status(404).json({ error: 'Invoice not found.' });
    }
    if (!existing.file_path || !fs.existsSync(existing.file_path)) {
      return res.status(404).json({ error: 'Original uploaded file is no longer available on disk.' });
    }

    const buffer = fs.readFileSync(existing.file_path);
    const extraction = await extractInvoice({
      buffer,
      originalName: existing.file_name,
      mimeType: existing.file_type,
      overrideGeminiKey: req.headers['x-gemini-api-key'],
      overrideOpenAiKey: req.headers['x-openai-api-key'],
    });

    const merged = {
      ...existing,
      extraction_provider: extraction.provider,
      raw_text: extraction.raw_text,
      ...extraction.extracted,
    };

    const revalidation = validateInvoice(merged, { excludeId: existing.id });
    const updated = updateInvoiceAndRevalidate(existing.id, merged, revalidation, 'Re-Extraction Engine');
    res.json({ invoice: updated });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Failed to re-extract invoice.' });
  }
});

router.post('/:id/decision', (req, res) => {
  const existing = getInvoiceById(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Invoice not found.' });
  }

  const { workflow_status, clerk_notes, reviewed_by, forceOverride } = req.body || {};
  const allowedStatuses = ['APPROVED', 'FLAGGED', 'REJECTED', 'PENDING_REVIEW'];
  if (!allowedStatuses.includes(workflow_status)) {
    return res.status(400).json({ error: `Invalid workflow_status. Must be one of: ${allowedStatuses.join(', ')}` });
  }

  if (workflow_status === 'APPROVED' && existing.triage_status === 'BLOCKED' && !forceOverride) {
    return res.status(409).json({
      error: 'Blocked invoices cannot be approved without correcting the underlying blocker (duplicate/math/missing field) or supplying a supervisor override with a justification note.',
    });
  }

  if (workflow_status === 'APPROVED' && existing.triage_status === 'BLOCKED' && forceOverride && (!clerk_notes || !clerk_notes.trim())) {
    return res.status(400).json({
      error: 'A supervisor justification note is required to override a BLOCKED invoice.',
    });
  }

  const updated = updateWorkflowStatus(existing.id, {
    workflow_status,
    clerk_notes,
    reviewed_by: reviewed_by || 'Accounts Clerk',
  });
  res.json({ invoice: updated });
});

router.delete('/:id', (req, res) => {
  const existing = getInvoiceById(req.params.id);
  if (!existing) {
    return res.status(404).json({ error: 'Invoice not found.' });
  }
  if (existing.file_path && fs.existsSync(existing.file_path)) {
    try {
      fs.unlinkSync(existing.file_path);
    } catch {
      // Ignore cleanup error
    }
  }
  deleteInvoice(existing.id);
  res.json({ deleted: true, id: req.params.id });
});

module.exports = router;
