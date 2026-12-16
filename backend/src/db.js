const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

let dbInstance = null;
let currentDbPath = null;

function resolveDbPath(overridePath) {
  const configured = overridePath || process.env.DB_PATH || '../database/invoices.db';
  if (configured === ':memory:') return ':memory:';
  return path.isAbsolute(configured)
    ? configured
    : path.resolve(__dirname, '..', configured);
}

function initDb(overridePath) {
  const targetPath = resolveDbPath(overridePath);
  if (dbInstance && currentDbPath === targetPath) {
    return dbInstance;
  }

  if (targetPath !== ':memory:') {
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  }

  const db = new DatabaseSync(targetPath);
  if (targetPath !== ':memory:') {
    db.exec('PRAGMA journal_mode = WAL;');
  }
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY,
      file_name TEXT NOT NULL,
      file_type TEXT NOT NULL,
      file_path TEXT,
      file_hash TEXT NOT NULL,
      extraction_provider TEXT NOT NULL,
      raw_text TEXT,
      vendor_name TEXT,
      vendor_normalized TEXT,
      vendor_tax_id TEXT,
      invoice_number TEXT,
      invoice_number_normalized TEXT,
      po_number TEXT,
      invoice_date TEXT,
      due_date TEXT,
      currency TEXT DEFAULT 'INR',
      subtotal REAL,
      tax_amount REAL,
      total_amount REAL,
      field_confidence_json TEXT NOT NULL DEFAULT '{}',
      validation_checks_json TEXT NOT NULL DEFAULT '[]',
      duplicate_match_json TEXT,
      triage_status TEXT NOT NULL,
      workflow_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW',
      clerk_notes TEXT NOT NULL DEFAULT '',
      reviewed_by TEXT,
      reviewed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_invoices_vendor_inv
      ON invoices(vendor_normalized, invoice_number_normalized);

    CREATE INDEX IF NOT EXISTS idx_invoices_hash
      ON invoices(file_hash);

    CREATE TABLE IF NOT EXISTS line_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      line_order INTEGER NOT NULL,
      description TEXT,
      quantity REAL,
      unit_price REAL,
      line_total REAL,
      confidence TEXT NOT NULL DEFAULT 'high'
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      action TEXT NOT NULL,
      actor TEXT NOT NULL,
      details TEXT,
      created_at TEXT NOT NULL
    );
  `);

  dbInstance = db;
  currentDbPath = targetPath;
  return db;
}

function getDb() {
  if (!dbInstance) {
    return initDb();
  }
  return dbInstance;
}

function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    currentDbPath = null;
  }
}

function getDbInfo() {
  return {
    path: currentDbPath || resolveDbPath(),
  };
}

function normalizeVendor(name) {
  if (!name || typeof name !== 'string') return '';
  return name
    .toLowerCase()
    .replace(/\b(ltd|limited|llc|inc|incorporated|plc|co|corp|corporation|llp)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function normalizeInvoiceNumber(invNum) {
  if (!invNum || typeof invNum !== 'string') return '';
  return invNum
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function hydrateInvoice(row, db) {
  if (!row) return null;
  const lineItems = db
    .prepare('SELECT id, line_order, description, quantity, unit_price, line_total, confidence FROM line_items WHERE invoice_id = ? ORDER BY line_order ASC')
    .all(row.id);

  const auditLogs = db
    .prepare('SELECT id, action, actor, details, created_at FROM audit_logs WHERE invoice_id = ? ORDER BY id DESC')
    .all(row.id);

  return {
    ...row,
    field_confidence: safeJsonParse(row.field_confidence_json, {}),
    validation_checks: safeJsonParse(row.validation_checks_json, []),
    duplicate_match: safeJsonParse(row.duplicate_match_json, null),
    line_items: lineItems,
    audit_logs: auditLogs,
  };
}

function safeJsonParse(str, fallback) {
  if (!str) return fallback;
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function insertInvoice(record) {
  const db = getDb();
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    const stmt = db.prepare(`
      INSERT INTO invoices (
        id, file_name, file_type, file_path, file_hash, extraction_provider, raw_text,
        vendor_name, vendor_normalized, vendor_tax_id, invoice_number, invoice_number_normalized,
        po_number, invoice_date, due_date, currency, subtotal, tax_amount, total_amount,
        field_confidence_json, validation_checks_json, duplicate_match_json,
        triage_status, workflow_status, clerk_notes, reviewed_by, reviewed_at, created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?
      )
    `);

    stmt.run(
      record.id,
      record.file_name,
      record.file_type,
      record.file_path ?? null,
      record.file_hash,
      record.extraction_provider,
      record.raw_text ?? '',
      record.vendor_name ?? null,
      normalizeVendor(record.vendor_name),
      record.vendor_tax_id ?? null,
      record.invoice_number ?? null,
      normalizeInvoiceNumber(record.invoice_number),
      record.po_number ?? null,
      record.invoice_date ?? null,
      record.due_date ?? null,
      record.currency || 'INR',
      record.subtotal ?? null,
      record.tax_amount ?? null,
      record.total_amount ?? null,
      JSON.stringify(record.field_confidence || {}),
      JSON.stringify(record.validation_checks || []),
      record.duplicate_match ? JSON.stringify(record.duplicate_match) : null,
      record.triage_status,
      record.workflow_status || 'PENDING_REVIEW',
      record.clerk_notes || '',
      record.reviewed_by ?? null,
      record.reviewed_at ?? null,
      now,
      now
    );

    const itemStmt = db.prepare(`
      INSERT INTO line_items (invoice_id, line_order, description, quantity, unit_price, line_total, confidence)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    (record.line_items || []).forEach((item, index) => {
      itemStmt.run(
        record.id,
        index + 1,
        item.description ?? '',
        item.quantity ?? null,
        item.unit_price ?? null,
        item.line_total ?? null,
        item.confidence || 'high'
      );
    });

    db.prepare(`
      INSERT INTO audit_logs (invoice_id, action, actor, details, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      record.id,
      'UPLOADED_AND_EXTRACTED',
      'System',
      `Extracted via ${record.extraction_provider}; triage=${record.triage_status}`,
      now
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getInvoiceById(record.id);
}

function getInvoiceById(id) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM invoices WHERE id = ?').get(id);
  return hydrateInvoice(row, db);
}

function listInvoices(filters = {}) {
  const db = getDb();
  const clauses = [];
  const params = [];

  if (filters.triage_status && filters.triage_status !== 'ALL') {
    clauses.push('triage_status = ?');
    params.push(filters.triage_status);
  }
  if (filters.workflow_status && filters.workflow_status !== 'ALL') {
    clauses.push('workflow_status = ?');
    params.push(filters.workflow_status);
  }
  if (filters.search) {
    clauses.push('(LOWER(COALESCE(vendor_name, \'\')) LIKE ? OR LOWER(COALESCE(invoice_number, \'\')) LIKE ? OR LOWER(file_name) LIKE ?)');
    const q = `%${filters.search.toLowerCase()}%`;
    params.push(q, q, q);
  }

  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM invoices ${where} ORDER BY created_at DESC`).all(...params);
  return rows.map((r) => hydrateInvoice(r, db));
}

function findPotentialDuplicates({ excludeId, fileHash, vendorName, invoiceNumber, totalAmount, invoiceDate }) {
  const db = getDb();
  const candidates = db
    .prepare(`
      SELECT id, file_name, file_hash, vendor_name, vendor_normalized,
             invoice_number, invoice_number_normalized, invoice_date, total_amount,
             workflow_status, triage_status, created_at
      FROM invoices
      WHERE id != ? AND workflow_status != 'REJECTED'
      ORDER BY created_at ASC
    `)
    .all(excludeId || '');

  const normVendor = normalizeVendor(vendorName);
  const normInv = normalizeInvoiceNumber(invoiceNumber);

  // 1. Exact file hash match
  if (fileHash) {
    const hashMatch = candidates.find((c) => c.file_hash === fileHash);
    if (hashMatch) {
      return {
        matchedInvoiceId: hashMatch.id,
        matchType: 'EXACT_FILE_HASH',
        severity: 'fail',
        reason: `Identical file already uploaded as ${hashMatch.file_name} (status: ${hashMatch.workflow_status}).`,
        matchedFileName: hashMatch.file_name,
        matchedInvoiceNumber: hashMatch.invoice_number,
        matchedVendor: hashMatch.vendor_name,
        matchedTotal: hashMatch.total_amount,
        matchedStatus: hashMatch.workflow_status,
        matchedCreatedAt: hashMatch.created_at,
      };
    }
  }

  // 2. Exact vendor + invoice number match
  if (normVendor && normInv) {
    const exactKey = candidates.find(
      (c) => c.vendor_normalized === normVendor && c.invoice_number_normalized === normInv
    );
    if (exactKey) {
      return {
        matchedInvoiceId: exactKey.id,
        matchType: 'EXACT_VENDOR_AND_INVOICE_NUMBER',
        severity: 'fail',
        reason: `Invoice #${exactKey.invoice_number} from ${exactKey.vendor_name} already exists (status: ${exactKey.workflow_status}).`,
        matchedFileName: exactKey.file_name,
        matchedInvoiceNumber: exactKey.invoice_number,
        matchedVendor: exactKey.vendor_name,
        matchedTotal: exactKey.total_amount,
        matchedStatus: exactKey.workflow_status,
        matchedCreatedAt: exactKey.created_at,
      };
    }
  }

  // 3. Fuzzy near-duplicate: same normalized vendor + same total amount + close invoice date (within 14 days) or OCR-similar invoice number
  if (normVendor && typeof totalAmount === 'number' && !Number.isNaN(totalAmount)) {
    const nearMatch = candidates.find((c) => {
      if (c.vendor_normalized !== normVendor) return false;
      if (typeof c.total_amount !== 'number') return false;
      if (Math.abs(c.total_amount - totalAmount) > 0.02) return false;

      if (invoiceDate && c.invoice_date) {
        const d1 = new Date(invoiceDate).getTime();
        const d2 = new Date(c.invoice_date).getTime();
        if (!Number.isNaN(d1) && !Number.isNaN(d2)) {
          const diffDays = Math.abs(d1 - d2) / (1000 * 60 * 60 * 24);
          return diffDays <= 14;
        }
      }
      return true;
    });

    if (nearMatch) {
      return {
        matchedInvoiceId: nearMatch.id,
        matchType: 'SUSPECTED_NEAR_DUPLICATE',
        severity: 'warn',
        reason: `Same vendor (${nearMatch.vendor_name}) and identical total (${nearMatch.total_amount}) within 14 days of ${nearMatch.invoice_number || nearMatch.file_name}. Verify invoice numbers to prevent double payment.`,
        matchedFileName: nearMatch.file_name,
        matchedInvoiceNumber: nearMatch.invoice_number,
        matchedVendor: nearMatch.vendor_name,
        matchedTotal: nearMatch.total_amount,
        matchedStatus: nearMatch.workflow_status,
        matchedCreatedAt: nearMatch.created_at,
      };
    }
  }

  return null;
}

function updateInvoiceAndRevalidate(id, updates, revalidationResult, actor = 'Accounts Clerk') {
  const db = getDb();
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE invoices SET
        extraction_provider = COALESCE(?, extraction_provider),
        raw_text = COALESCE(?, raw_text),
        vendor_name = ?,
        vendor_normalized = ?,
        vendor_tax_id = ?,
        invoice_number = ?,
        invoice_number_normalized = ?,
        po_number = ?,
        invoice_date = ?,
        due_date = ?,
        currency = ?,
        subtotal = ?,
        tax_amount = ?,
        total_amount = ?,
        clerk_notes = ?,
        field_confidence_json = ?,
        validation_checks_json = ?,
        duplicate_match_json = ?,
        triage_status = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      updates.extraction_provider ?? null,
      updates.raw_text ?? null,
      updates.vendor_name ?? null,
      normalizeVendor(updates.vendor_name),
      updates.vendor_tax_id ?? null,
      updates.invoice_number ?? null,
      normalizeInvoiceNumber(updates.invoice_number),
      updates.po_number ?? null,
      updates.invoice_date ?? null,
      updates.due_date ?? null,
      updates.currency || 'INR',
      updates.subtotal ?? null,
      updates.tax_amount ?? null,
      updates.total_amount ?? null,
      updates.clerk_notes ?? '',
      JSON.stringify(updates.field_confidence || {}),
      JSON.stringify(revalidationResult.checks || []),
      revalidationResult.duplicateMatch ? JSON.stringify(revalidationResult.duplicateMatch) : null,
      revalidationResult.triageStatus,
      now,
      id
    );

    if (Array.isArray(updates.line_items)) {
      db.prepare('DELETE FROM line_items WHERE invoice_id = ?').run(id);
      const itemStmt = db.prepare(`
        INSERT INTO line_items (invoice_id, line_order, description, quantity, unit_price, line_total, confidence)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      updates.line_items.forEach((item, idx) => {
        itemStmt.run(
          id,
          idx + 1,
          item.description ?? '',
          item.quantity ?? null,
          item.unit_price ?? null,
          item.line_total ?? null,
          item.confidence || 'high'
        );
      });
    }

    db.prepare(`
      INSERT INTO audit_logs (invoice_id, action, actor, details, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, 'EDITED_AND_REVALIDATED', actor, `Re-validated; triage=${revalidationResult.triageStatus}`, now);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getInvoiceById(id);
}

function updateWorkflowStatus(id, { workflow_status, clerk_notes, reviewed_by }) {
  const db = getDb();
  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE invoices
      SET workflow_status = ?, clerk_notes = COALESCE(?, clerk_notes), reviewed_by = ?, reviewed_at = ?, updated_at = ?
      WHERE id = ?
    `).run(workflow_status, clerk_notes ?? null, reviewed_by || 'Accounts Clerk', now, now, id);

    db.prepare(`
      INSERT INTO audit_logs (invoice_id, action, actor, details, created_at)
      VALUES (?, ?, ?, ?, ?)
    `).run(id, `STATUS_${workflow_status}`, reviewed_by || 'Accounts Clerk', clerk_notes || `Marked as ${workflow_status}`, now);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getInvoiceById(id);
}

function deleteInvoice(id) {
  const db = getDb();
  const info = db.prepare('DELETE FROM invoices WHERE id = ?').run(id);
  return info.changes > 0;
}

function getSummaryStats() {
  const db = getDb();
  const rows = db.prepare(`
    SELECT triage_status, workflow_status, COUNT(*) as count, COALESCE(SUM(total_amount), 0) as sum_amount
    FROM invoices
    GROUP BY triage_status, workflow_status
  `).all();

  const summary = {
    total: 0,
    safeToApprove: 0,
    needsHumanLook: 0,
    blocked: 0,
    approved: 0,
    pendingReview: 0,
    rejected: 0,
    totalPendingAmount: 0,
  };

  for (const r of rows) {
    summary.total += r.count;
    if (r.triage_status === 'SAFE_TO_APPROVE') summary.safeToApprove += r.count;
    if (r.triage_status === 'NEEDS_HUMAN_LOOK') summary.needsHumanLook += r.count;
    if (r.triage_status === 'BLOCKED') summary.blocked += r.count;
    if (r.workflow_status === 'APPROVED') summary.approved += r.count;
    if (r.workflow_status === 'PENDING_REVIEW' || r.workflow_status === 'FLAGGED') {
      summary.pendingReview += r.count;
      summary.totalPendingAmount += Number(r.sum_amount || 0);
    }
    if (r.workflow_status === 'REJECTED') summary.rejected += r.count;
  }

  return summary;
}

module.exports = {
  initDb,
  getDb,
  closeDb,
  getDbInfo,
  normalizeVendor,
  normalizeInvoiceNumber,
  insertInvoice,
  getInvoiceById,
  listInvoices,
  findPotentialDuplicates,
  updateInvoiceAndRevalidate,
  updateWorkflowStatus,
  deleteInvoice,
  getSummaryStats,
};
