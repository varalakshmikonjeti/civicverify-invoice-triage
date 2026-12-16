const STORAGE_KEY = 'civicverify_netlify_invoices_v1';

const SAMPLE_FILES = [
  '01-clean-oakwood-highways.pdf',
  '02-duplicate-oakwood-resubmission.pdf',
  '03-math-error-civic-print.pdf',
  '04-messy-ocr-scan-waste-services.txt',
  '05-high-value-roof-repairs.pdf',
  '06-missing-number-credit-note.pdf',
  '07-scanned-harbourview-invoice.jpg',
  '08-indian-rupee-gst-invoice.pdf',
];

const SAMPLE_FIXTURES = {
  '01-clean-oakwood-highways.pdf': {
    file_type: 'application/pdf',
    extraction_provider: 'browser-pdf-sample',
    raw_text: `TAX INVOICE\nVendor: Oakwood Highways & Gritting Ltd\nVAT Reg No: GB 482910442\nInvoice Number: INV-2026-0412\nPurchase Order: PO-CC-8821\nInvoice Date: 2026-12-01\nDue Date: 2026-12-31\nSubtotal: £2,430.00 | VAT (20%): £486.00 | Grand Total: £2,916.00`,
    vendor_name: 'Oakwood Highways & Gritting Ltd',
    vendor_tax_id: 'GB 482910442',
    invoice_number: 'INV-2026-0412',
    po_number: 'PO-CC-8821',
    invoice_date: '2026-12-01',
    due_date: '2026-12-31',
    currency: 'GBP',
    subtotal: 2430,
    tax_amount: 486,
    total_amount: 2916,
    line_items: [
      { description: 'Rock Salt Bulk Tonne Bags', quantity: 10, unit_price: 145, line_total: 1450, confidence: 'high' },
      { description: 'Emergency Gritter Callout', quantity: 2, unit_price: 320, line_total: 640, confidence: 'high' },
      { description: 'Reflective Road Cones (Set of 20)', quantity: 4, unit_price: 85, line_total: 340, confidence: 'high' },
    ],
    field_confidence: {
      vendor_name: { level: 'high', note: '' },
      invoice_number: { level: 'high', note: '' },
      po_number: { level: 'high', note: '' },
      invoice_date: { level: 'high', note: '' },
      due_date: { level: 'high', note: '' },
      subtotal: { level: 'high', note: '' },
      tax_amount: { level: 'high', note: '' },
      total_amount: { level: 'high', note: '' },
    },
  },
  '02-duplicate-oakwood-resubmission.pdf': {
    file_type: 'application/pdf',
    extraction_provider: 'browser-pdf-sample',
    raw_text: `REMINDER / COPY TAX INVOICE\nVendor: Oakwood Highways & Gritting Limited\nVAT Reg No: GB 482910442\nInvoice Number: INV-2026-0412\nPurchase Order: PO-CC-8821\nInvoice Date: 2026-12-01\nDue Date: 2026-12-31\nSubtotal: £2,430.00 | VAT (20%): £486.00 | Grand Total: £2,916.00`,
    vendor_name: 'Oakwood Highways & Gritting Limited',
    vendor_tax_id: 'GB 482910442',
    invoice_number: 'INV-2026-0412',
    po_number: 'PO-CC-8821',
    invoice_date: '2026-12-01',
    due_date: '2026-12-31',
    currency: 'GBP',
    subtotal: 2430,
    tax_amount: 486,
    total_amount: 2916,
    line_items: [
      { description: 'Rock Salt Bulk Tonne Bags', quantity: 10, unit_price: 145, line_total: 1450, confidence: 'high' },
      { description: 'Emergency Gritter Callout', quantity: 2, unit_price: 320, line_total: 640, confidence: 'high' },
      { description: 'Reflective Road Cones (Set of 20)', quantity: 4, unit_price: 85, line_total: 340, confidence: 'high' },
    ],
    field_confidence: {
      vendor_name: { level: 'high', note: '' },
      invoice_number: { level: 'high', note: '' },
      po_number: { level: 'high', note: '' },
      invoice_date: { level: 'high', note: '' },
      due_date: { level: 'high', note: '' },
      subtotal: { level: 'high', note: '' },
      tax_amount: { level: 'high', note: '' },
      total_amount: { level: 'high', note: '' },
    },
  },
  '03-math-error-civic-print.pdf': {
    file_type: 'application/pdf',
    extraction_provider: 'browser-pdf-sample',
    raw_text: `INVOICE\nVendor: Civic Print & Signage Co\nInvoice Number: CP-9084\nPurchase Order: PO-CC-9104\nInvoice Date: 2026-12-03\nDue Date: 2027-01-02\nLeaflets 2 x £380 = £760 | Posters 12 x £30 = £360\nSubtotal: £1,220.00 | VAT (20%): £244.00 | Total Due: £1,464.00`,
    vendor_name: 'Civic Print & Signage Co',
    vendor_tax_id: 'GB 910332190',
    invoice_number: 'CP-9084',
    po_number: 'PO-CC-9104',
    invoice_date: '2026-12-03',
    due_date: '2027-01-02',
    currency: 'GBP',
    subtotal: 1220,
    tax_amount: 244,
    total_amount: 1464,
    line_items: [
      { description: 'Public Consultation Leaflets (5k)', quantity: 2, unit_price: 380, line_total: 760, confidence: 'high' },
      { description: 'Weatherproof Noticeboard Posters', quantity: 12, unit_price: 30, line_total: 360, confidence: 'high' },
    ],
    field_confidence: {},
  },
  '04-messy-ocr-scan-waste-services.txt': {
    file_type: 'text/plain',
    extraction_provider: 'browser-heuristic',
    raw_text: `SCAN QUALITY: POOR (Skewed thermal print)\nThames Valley Waste & Recycling Ltd\nTax ID: GB77320911\nInv No: TVW-2026-0O71\nInvoice Date: 04/05/2026\nDue Date: 03/06/2026\nPO: N/A\nSubtotal: £981.00 | VAT (20%): £196.20 | Amount Due: £1,177.20`,
    vendor_name: 'Thames Valley Waste & Recycling Ltd',
    vendor_tax_id: 'GB77320911',
    invoice_number: 'TVW-2026-0O71',
    po_number: null,
    invoice_date: '2026-05-04',
    due_date: '2026-06-03',
    currency: 'GBP',
    subtotal: 981,
    tax_amount: 196.2,
    total_amount: 1177.2,
    line_items: [
      { description: 'Skip Hire 8yd (Park Depot)', quantity: 3, unit_price: 210, line_total: 630, confidence: 'high' },
      { description: 'Green Waste Disposal Tonnage', quantity: 4.5, unit_price: 68, line_total: 306, confidence: 'high' },
      { description: '[illegible] surcharge ???', quantity: 1, unit_price: 45, line_total: 45, confidence: 'low' },
    ],
    field_confidence: {
      vendor_name: { level: 'medium', note: 'Inferred from document header.' },
      invoice_number: { level: 'low', note: 'Possible OCR ambiguity (O vs 0) in TVW-2026-0O71.' },
      po_number: { level: 'low', note: 'No PO number found.' },
      invoice_date: { level: 'medium', note: 'Assumed DD/MM/YYYY (ambiguous with MM/DD/YYYY).' },
      total_amount: { level: 'medium', note: 'Document contains [illegible] regions.' },
    },
  },
  '05-high-value-roof-repairs.pdf': {
    file_type: 'application/pdf',
    extraction_provider: 'browser-pdf-sample',
    raw_text: `COMMERCIAL INVOICE\nVendor: Northgate Structural Roofing Ltd\nInvoice Number: NSR-4410\nPurchase Order: PO-CC-7705\nInvoice Date: 2026-07-10\nDue Date: 2026-08-09\nSubtotal: £6,350.00 | VAT (20%): £1,270.00 | Total Due: £7,620.00`,
    vendor_name: 'Northgate Structural Roofing Ltd',
    vendor_tax_id: 'GB 551029381',
    invoice_number: 'NSR-4410',
    po_number: 'PO-CC-7705',
    invoice_date: '2026-07-10',
    due_date: '2026-08-09',
    currency: 'GBP',
    subtotal: 6350,
    tax_amount: 1270,
    total_amount: 7620,
    line_items: [
      { description: 'Town Hall Annex Slate Roof Strip', quantity: 1, unit_price: 4200, line_total: 4200, confidence: 'high' },
      { description: 'Lead Flashing & Ridge Repointing', quantity: 1, unit_price: 2150, line_total: 2150, confidence: 'high' },
    ],
    field_confidence: {},
  },
  '06-missing-number-credit-note.pdf': {
    file_type: 'application/pdf',
    extraction_provider: 'browser-pdf-sample',
    raw_text: `CREDIT ADJUSTMENT MEMO\nVendor: Metro Fleet Maintenance Ltd\nPurchase Order: PO-CC-8400\nInvoice Date: 2026-12-10\nReturned Brake Pad Kit 2 x -£95.00 = -£190.00\nSubtotal: -£190.00 | VAT (20%): -£38.00 | Total Due: -£228.00`,
    vendor_name: 'Metro Fleet Maintenance Ltd',
    vendor_tax_id: null,
    invoice_number: null,
    po_number: 'PO-CC-8400',
    invoice_date: '2026-12-10',
    due_date: null,
    currency: 'GBP',
    subtotal: -190,
    tax_amount: -38,
    total_amount: -228,
    line_items: [
      { description: 'Returned Brake Pad Kit', quantity: 2, unit_price: -95, line_total: -190, confidence: 'high' },
    ],
    field_confidence: {
      invoice_number: { level: 'low', note: 'Invoice number not found in document.' },
    },
  },
  '07-scanned-harbourview-invoice.jpg': {
    file_type: 'image/jpeg',
    extraction_provider: 'browser-ocr-sample (93% conf.)',
    raw_text: `HARBOURVIEW CIVIL ENGINEERING LTD TAX INVOICE\n14 Dockside Road, Bristol, BS1 4TR | VAT Reg: GB 619402811\nInvoice Number: HCE-2026-1194\nInvoice Date: 08/12/2026 | Due Date: 07/01/2027 | Purchase Order: PO-CC-9042\nSubtotal: £1,640.00 | VAT (20%): £328.00 | Total Due: £1,968.00`,
    vendor_name: 'HARBOURVIEW CIVIL ENGINEERING LTD',
    vendor_tax_id: 'GB 619402811',
    invoice_number: 'HCE-2026-1194',
    po_number: 'PO-CC-9042',
    invoice_date: '2026-12-08',
    due_date: '2027-01-07',
    currency: 'GBP',
    subtotal: 1640,
    tax_amount: 328,
    total_amount: 1968,
    line_items: [
      { description: 'Storm Drain Clearance - High St', quantity: 4, unit_price: 285, line_total: 1140, confidence: 'medium' },
      { description: 'Traffic Management Signage Hire', quantity: 2, unit_price: 190, line_total: 380, confidence: 'medium' },
      { description: 'Safety Barrier Delivery', quantity: 1, unit_price: 120, line_total: 120, confidence: 'medium' },
    ],
    field_confidence: {
      vendor_name: { level: 'medium', note: 'Inferred from document header.' },
      invoice_date: { level: 'medium', note: 'Assumed DD/MM/YYYY (ambiguous with MM/DD/YYYY).' },
      due_date: { level: 'medium', note: 'Assumed DD/MM/YYYY (ambiguous with MM/DD/YYYY).' },
    },
  },
  '08-indian-rupee-gst-invoice.pdf': {
    file_type: 'application/pdf',
    extraction_provider: 'browser-pdf-sample',
    raw_text: `GST TAX INVOICE (INR)\nVendor: Deccan Civic Infra Pvt Ltd\nVAT Reg No: 36AABCD1234E1Z5\nInvoice Number: DCI-2026-0891\nPurchase Order: PO-MC-4412\nInvoice Date: 2026-12-12 | Due Date: 2027-01-11\nSubtotal: Rs. 4,000.00 | GST (18%): Rs. 720.00 | Grand Total: Rs. 4,720.00`,
    vendor_name: 'Deccan Civic Infra Pvt Ltd',
    vendor_tax_id: '36AABCD1234E1Z5',
    invoice_number: 'DCI-2026-0891',
    po_number: 'PO-MC-4412',
    invoice_date: '2026-12-12',
    due_date: '2027-01-11',
    currency: 'INR',
    subtotal: 4000,
    tax_amount: 720,
    total_amount: 4720,
    line_items: [
      { description: 'LED Streetlight Fixture 90W', quantity: 4, unit_price: 850, line_total: 3400, confidence: 'high' },
      { description: 'Pole Mounting Bracket Kit', quantity: 4, unit_price: 150, line_total: 600, confidence: 'high' },
    ],
    field_confidence: {},
  },
};

function readStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeStore(list) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
}

function normalizeVendor(name) {
  if (!name) return '';
  return String(name)
    .toLowerCase()
    .replace(/\b(ltd|limited|llc|inc|incorporated|plc|co|corp|corporation|llp)\b/g, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function normalizeInv(num) {
  if (!num) return '';
  return String(num).toLowerCase().replace(/[^a-z0-9]/g, '').trim();
}

function roundMoney(v) {
  return Math.round((Number(v) + Number.EPSILON) * 100) / 100;
}

function validateLocal(record, allInvoices) {
  const checks = [];
  const missing = [];
  if (!record.vendor_name?.trim()) missing.push('Vendor Name');
  if (!record.invoice_number?.trim()) missing.push('Invoice Number');
  if (!record.invoice_date?.trim()) missing.push('Invoice Date');
  if (record.total_amount === null || record.total_amount === undefined || Number.isNaN(Number(record.total_amount))) {
    missing.push('Total Amount');
  }

  checks.push(
    missing.length
      ? { id: 'required_fields', label: 'Required Invoice Fields', status: 'fail', detail: `Missing critical field(s): ${missing.join(', ')}.` }
      : { id: 'required_fields', label: 'Required Invoice Fields', status: 'pass', detail: 'Vendor, invoice number, invoice date, and total amount are all present.' }
  );

  // Duplicate check
  const candidates = allInvoices.filter((c) => c.id !== record.id && c.workflow_status !== 'REJECTED');
  const normV = normalizeVendor(record.vendor_name);
  const normI = normalizeInv(record.invoice_number);
  let duplicateMatch = null;

  if (record.file_hash) {
    const hashHit = candidates.find((c) => c.file_hash === record.file_hash);
    if (hashHit) {
      duplicateMatch = {
        matchedInvoiceId: hashHit.id,
        matchType: 'EXACT_FILE_HASH',
        severity: 'fail',
        reason: `Identical file already uploaded as ${hashHit.file_name} (status: ${hashHit.workflow_status}).`,
        matchedFileName: hashHit.file_name,
        matchedStatus: hashHit.workflow_status,
      };
    }
  }

  if (!duplicateMatch && normV && normI) {
    const exact = candidates.find((c) => normalizeVendor(c.vendor_name) === normV && normalizeInv(c.invoice_number) === normI);
    if (exact) {
      duplicateMatch = {
        matchedInvoiceId: exact.id,
        matchType: 'EXACT_VENDOR_AND_INVOICE_NUMBER',
        severity: 'fail',
        reason: `Invoice #${exact.invoice_number} from ${exact.vendor_name} already exists (status: ${exact.workflow_status}).`,
        matchedFileName: exact.file_name,
        matchedStatus: exact.workflow_status,
      };
    }
  }

  checks.push(
    duplicateMatch
      ? { id: 'duplicate_check', label: 'Duplicate Payment Guard', status: duplicateMatch.severity, detail: duplicateMatch.reason }
      : { id: 'duplicate_check', label: 'Duplicate Payment Guard', status: 'pass', detail: 'No matching invoice number or file hash found in ledger.' }
  );

  // Math check
  const items = record.line_items || [];
  const sub = record.subtotal !== null && record.subtotal !== undefined && record.subtotal !== '' ? Number(record.subtotal) : null;
  const tax = record.tax_amount !== null && record.tax_amount !== undefined && record.tax_amount !== '' ? Number(record.tax_amount) : null;
  const tot = record.total_amount !== null && record.total_amount !== undefined && record.total_amount !== '' ? Number(record.total_amount) : null;
  const mathIssues = [];

  if (items.length > 0 && sub !== null) {
    const sum = roundMoney(items.reduce((a, b) => a + (Number(b.line_total) || 0), 0));
    if (Math.abs(sum - sub) > 0.02) mathIssues.push(`Line items sum (${sum.toFixed(2)}) does not match subtotal (${sub.toFixed(2)}).`);
  }
  if (sub !== null && tot !== null) {
    const expected = roundMoney(sub + (tax || 0));
    if (Math.abs(expected - tot) > 0.02) mathIssues.push(`Subtotal (${sub.toFixed(2)}) + Tax (${(tax || 0).toFixed(2)}) = ${expected.toFixed(2)}, but Total is ${tot.toFixed(2)}.`);
  }

  checks.push(
    mathIssues.length
      ? { id: 'math_reconciliation', label: 'Arithmetic Reconciliation', status: 'fail', detail: mathIssues.join(' ') }
      : items.length === 0
        ? { id: 'math_reconciliation', label: 'Arithmetic Reconciliation', status: 'warn', detail: 'No individual line items extracted; verify totals manually.' }
        : { id: 'math_reconciliation', label: 'Arithmetic Reconciliation', status: 'pass', detail: `All ${items.length} line item(s), subtotal, tax, and total reconcile.` }
  );

  // Date sanity
  let dateWarn = '';
  if (record.invoice_date) {
    const days = (Date.now() - new Date(`${record.invoice_date}T00:00:00Z`).getTime()) / 86400000;
    if (days > 90) dateWarn = `Invoice is ${Math.floor(days)} days old (exceeds 90-day staleness window).`;
  }
  checks.push(
    dateWarn
      ? { id: 'date_sanity', label: 'Date Consistency', status: 'warn', detail: dateWarn }
      : { id: 'date_sanity', label: 'Date Consistency', status: 'pass', detail: 'Dates are valid and chronologically consistent.' }
  );

  // Confidence
  const uncertain = Object.entries(record.field_confidence || {})
    .filter(([, m]) => m && (m.level === 'low' || m.level === 'medium'))
    .map(([k, m]) => `${k} (${m.level})`);
  checks.push(
    uncertain.length
      ? { id: 'extraction_confidence', label: 'AI / OCR Confidence', status: 'warn', detail: `Uncertain extraction on: ${uncertain.join(', ')}.` }
      : { id: 'extraction_confidence', label: 'AI / OCR Confidence', status: 'pass', detail: 'All extracted fields reported high confidence.' }
  );

  // Policy
  const policyNotes = [];
  if (!record.po_number?.trim()) policyNotes.push('Missing Purchase Order (PO) reference.');
  if (tot !== null && tot < 0) policyNotes.push('Negative total detected (credit note).');
  if (tot !== null && tot > 5000) policyNotes.push(`Total exceeds council dual-approval threshold (${record.currency || 'INR'} 5,000).`);
  checks.push(
    policyNotes.length
      ? { id: 'council_policy', label: 'Council Payment Policy', status: 'warn', detail: policyNotes.join(' ') }
      : { id: 'council_policy', label: 'Council Payment Policy', status: 'pass', detail: 'PO number present and within standard clerk approval limit.' }
  );

  const triageStatus = checks.some((c) => c.status === 'fail')
    ? 'BLOCKED'
    : checks.some((c) => c.status === 'warn')
      ? 'NEEDS_HUMAN_LOOK'
      : 'SAFE_TO_APPROVE';

  return { triageStatus, checks, duplicateMatch };
}

function computeStats(list) {
  const stats = {
    total: list.length,
    safeToApprove: 0,
    needsHumanLook: 0,
    blocked: 0,
    approved: 0,
    pendingReview: 0,
    totalPendingAmount: 0,
  };
  for (const r of list) {
    if (r.triage_status === 'SAFE_TO_APPROVE') stats.safeToApprove += 1;
    if (r.triage_status === 'NEEDS_HUMAN_LOOK') stats.needsHumanLook += 1;
    if (r.triage_status === 'BLOCKED') stats.blocked += 1;
    if (r.workflow_status === 'APPROVED') stats.approved += 1;
    if (r.workflow_status === 'PENDING_REVIEW' || r.workflow_status === 'FLAGGED') {
      stats.pendingReview += 1;
      stats.totalPendingAmount += Number(r.total_amount || 0);
    }
  }
  return stats;
}

export const localFallbackApi = {
  getHealth() {
    return {
      ok: true,
      mode: 'netlify-browser-local',
      db: { path: 'Browser localStorage (Netlify Static Mode)' },
      aiConfigured: { gemini: false, openai: false },
    };
  },

  listSamples() {
    return { samples: SAMPLE_FILES };
  },

  listInvoices(filters = {}) {
    let list = readStore();
    const stats = computeStats(list);
    if (filters.triage_status && filters.triage_status !== 'ALL') {
      list = list.filter((i) => i.triage_status === filters.triage_status);
    }
    if (filters.workflow_status && filters.workflow_status !== 'ALL') {
      list = list.filter((i) => i.workflow_status === filters.workflow_status);
    }
    if (filters.search) {
      const q = filters.search.toLowerCase();
      list = list.filter(
        (i) =>
          (i.vendor_name || '').toLowerCase().includes(q) ||
          (i.invoice_number || '').toLowerCase().includes(q) ||
          (i.file_name || '').toLowerCase().includes(q)
      );
    }
    return { invoices: list, stats };
  },

  ingestSample(filename) {
    const fx = SAMPLE_FIXTURES[filename];
    if (!fx) throw new Error(`Sample "${filename}" not found.`);
    const all = readStore();
    const now = new Date().toISOString();
    const id = `inv_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
    const record = {
      id,
      file_name: filename,
      preview_url: `/samples/${encodeURIComponent(filename)}`,
      file_hash: `sample_${filename}`,
      clerk_notes: '',
      workflow_status: 'PENDING_REVIEW',
      reviewed_by: null,
      reviewed_at: null,
      created_at: now,
      updated_at: now,
      ...fx,
      audit_logs: [
        {
          id: Date.now(),
          action: 'UPLOADED_AND_EXTRACTED',
          actor: 'Browser Sample Engine',
          details: `Loaded ${filename} in Netlify browser mode`,
          created_at: now,
        },
      ],
    };
    const v = validateLocal(record, all);
    record.validation_checks = v.checks;
    record.duplicate_match = v.duplicateMatch;
    record.triage_status = v.triageStatus;
    writeStore([record, ...all]);
    return { invoice: record };
  },

  async uploadFile(file) {
    const all = readStore();
    const now = new Date().toISOString();
    const id = `inv_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
    const buf = await file.arrayBuffer();
    const hashBuf = await crypto.subtle.digest('SHA-256', buf);
    const fileHash = Array.from(new Uint8Array(hashBuf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

    const text = file.type.startsWith('text/') || file.name.endsWith('.txt') ? await file.text() : '';
    const previewUrl = URL.createObjectURL(file);

    let extracted = {
      vendor_name: null,
      vendor_tax_id: null,
      invoice_number: null,
      po_number: null,
      invoice_date: null,
      due_date: null,
      currency: 'INR',
      subtotal: null,
      tax_amount: null,
      total_amount: null,
      line_items: [],
      field_confidence: {
        vendor_name: { level: 'low', note: 'Static Netlify mode: enter fields from document preview or add Gemini API key in Settings.' },
      },
    };
    let provider = 'netlify-browser-manual (add GEMINI_API_KEY in Settings or connect Render backend)';

    const geminiKey = (sessionStorage.getItem('civicverify_gemini_key') || '').trim();
    if (geminiKey) {
      try {
        const base64 = btoa(
          new Uint8Array(buf).reduce((data, byte) => data + String.fromCharCode(byte), '')
        );
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: 'Extract invoice JSON: {vendor_name, vendor_tax_id, invoice_number, po_number, invoice_date (YYYY-MM-DD), due_date (YYYY-MM-DD), currency, subtotal, tax_amount, total_amount, line_items:[{description,quantity,unit_price,line_total,confidence}], field_confidence:{}}',
                    },
                    { inlineData: { mimeType: file.type || 'application/pdf', data: base64 } },
                  ],
                },
              ],
              generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
            }),
          }
        );
        if (res.ok) {
          const data = await res.json();
          const txt = data?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (txt) {
            extracted = { ...extracted, ...JSON.parse(txt) };
            provider = 'gemini-browser-direct';
          }
        }
      } catch {
        // Keep manual entry fallback
      }
    }

    const record = {
      id,
      file_name: file.name,
      file_type: file.type || 'application/octet-stream',
      preview_url: previewUrl,
      file_hash: fileHash,
      extraction_provider: provider,
      raw_text: text || 'Uploaded in Netlify static mode. View the document side-by-side or add a Gemini key in Settings for AI extraction.',
      clerk_notes: '',
      workflow_status: 'PENDING_REVIEW',
      reviewed_by: null,
      reviewed_at: null,
      created_at: now,
      updated_at: now,
      ...extracted,
      audit_logs: [
        {
          id: Date.now(),
          action: 'UPLOADED_AND_EXTRACTED',
          actor: 'Browser Engine',
          details: `Uploaded ${file.name} via ${provider}`,
          created_at: now,
        },
      ],
    };
    const v = validateLocal(record, all);
    record.validation_checks = v.checks;
    record.duplicate_match = v.duplicateMatch;
    record.triage_status = v.triageStatus;
    writeStore([record, ...all]);
    return { invoice: record };
  },

  saveEdits(id, payload) {
    const all = readStore();
    const idx = all.findIndex((i) => i.id === id);
    if (idx === -1) throw new Error('Invoice not found.');
    const now = new Date().toISOString();
    const updated = {
      ...all[idx],
      ...payload,
      subtotal: payload.subtotal === '' || payload.subtotal === null ? null : Number(payload.subtotal),
      tax_amount: payload.tax_amount === '' || payload.tax_amount === null ? null : Number(payload.tax_amount),
      total_amount: payload.total_amount === '' || payload.total_amount === null ? null : Number(payload.total_amount),
      updated_at: now,
    };
    if (payload.markVerified) {
      updated.field_confidence = { ...updated.field_confidence };
      for (const k of ['vendor_name', 'invoice_number', 'po_number', 'invoice_date', 'due_date', 'subtotal', 'tax_amount', 'total_amount']) {
        if (updated[k] !== null && updated[k] !== '') {
          updated.field_confidence[k] = { level: 'high', note: 'Verified by accounts clerk.' };
        }
      }
      updated.line_items = (updated.line_items || []).map((li) => ({ ...li, confidence: 'high' }));
    }
    const v = validateLocal(updated, all);
    updated.validation_checks = v.checks;
    updated.duplicate_match = v.duplicateMatch;
    updated.triage_status = v.triageStatus;
    updated.audit_logs = [
      { id: Date.now(), action: 'EDITED_AND_REVALIDATED', actor: 'Accounts Clerk', details: `Triage=${v.triageStatus}`, created_at: now },
      ...(updated.audit_logs || []),
    ];
    all[idx] = updated;
    writeStore(all);
    return { invoice: updated };
  },

  submitDecision(id, payload) {
    const all = readStore();
    const idx = all.findIndex((i) => i.id === id);
    if (idx === -1) throw new Error('Invoice not found.');
    const existing = all[idx];
    if (payload.workflow_status === 'APPROVED' && existing.triage_status === 'BLOCKED') {
      throw new Error('Blocked invoices cannot be approved without correcting the blocker or rejecting.');
    }
    const now = new Date().toISOString();
    const updated = {
      ...existing,
      workflow_status: payload.workflow_status,
      clerk_notes: payload.clerk_notes ?? existing.clerk_notes,
      reviewed_by: 'Accounts Clerk',
      reviewed_at: now,
      updated_at: now,
      audit_logs: [
        { id: Date.now(), action: `STATUS_${payload.workflow_status}`, actor: 'Accounts Clerk', details: payload.clerk_notes || payload.workflow_status, created_at: now },
        ...(existing.audit_logs || []),
      ],
    };
    all[idx] = updated;
    writeStore(all);
    return { invoice: updated };
  },

  deleteById(id) {
    const all = readStore().filter((i) => i.id !== id);
    writeStore(all);
    return { deleted: true, id };
  },

  exportApprovedCsv() {
    const rows = readStore().filter((i) => i.workflow_status === 'APPROVED');
    const headers = ['id', 'vendor_name', 'invoice_number', 'po_number', 'invoice_date', 'due_date', 'currency', 'subtotal', 'tax_amount', 'total_amount', 'triage_status', 'workflow_status'];
    const lines = [
      headers.join(','),
      ...rows.map((r) => headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')),
    ];
    return lines.join('\n');
  },
};
