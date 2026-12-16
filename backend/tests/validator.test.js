const test = require('node:test');
const assert = require('node:assert/strict');
const { initDb, closeDb, insertInvoice, updateInvoiceAndRevalidate } = require('../src/db');
const { validateInvoice } = require('../src/services/validator');
const { extractWithLocalHeuristics } = require('../src/services/extractor');

test.beforeEach(() => {
  closeDb();
  initDb(':memory:');
});

test.after(() => {
  closeDb();
});

test('clean invoice passes all checks as SAFE_TO_APPROVE', () => {
  const sampleText = `
    Vendor: Oakwood Highways Ltd
    Invoice Number: INV-2026-0412
    Purchase Order: PO-CC-8821
    Invoice Date: 2026-12-01
    Due Date: 2026-12-31
    Rock Salt Bags | 10 | £145.00 | £1450.00
    Gritter Callout | 2 | £320.00 | £640.00
    Subtotal: £2,090.00
    VAT (20%): £418.00
    Grand Total: £2,508.00
  `;
  const { extracted } = extractWithLocalHeuristics(sampleText, 'clean.txt');
  const result = validateInvoice({ id: 'inv_1', file_hash: 'hash_1', ...extracted });

  assert.equal(result.triageStatus, 'SAFE_TO_APPROVE');
  assert.equal(result.duplicateMatch, null);
  assert.ok(result.checks.every((c) => c.status === 'pass'));
});

test('detects duplicate invoice across Ltd vs Limited vendor naming', () => {
  const first = {
    id: 'inv_1',
    file_name: 'oakwood-1.pdf',
    file_type: 'application/pdf',
    file_hash: 'hash_1',
    extraction_provider: 'local-pdf-parser',
    vendor_name: 'Oakwood Highways Ltd',
    invoice_number: 'INV-2026-0412',
    po_number: 'PO-CC-8821',
    invoice_date: '2026-12-01',
    due_date: '2026-12-31',
    currency: 'GBP',
    subtotal: 2090,
    tax_amount: 418,
    total_amount: 2508,
    line_items: [{ description: 'Salt', quantity: 10, unit_price: 209, line_total: 2090, confidence: 'high' }],
    field_confidence: {},
    validation_checks: [],
    triage_status: 'SAFE_TO_APPROVE',
  };
  insertInvoice(first);

  const second = {
    id: 'inv_2',
    file_hash: 'hash_2',
    vendor_name: 'Oakwood Highways Limited',
    invoice_number: 'inv 2026 0412',
    po_number: 'PO-CC-8821',
    invoice_date: '2026-12-01',
    due_date: '2026-12-31',
    currency: 'GBP',
    subtotal: 2090,
    tax_amount: 418,
    total_amount: 2508,
    line_items: [{ description: 'Salt', quantity: 10, unit_price: 209, line_total: 2090, confidence: 'high' }],
    field_confidence: {},
  };

  const result = validateInvoice(second, { excludeId: 'inv_2' });
  assert.equal(result.triageStatus, 'BLOCKED');
  assert.equal(result.duplicateMatch.matchType, 'EXACT_VENDOR_AND_INVOICE_NUMBER');
});

test('detects near-duplicate when OCR misreads invoice number but vendor, date, and total match', () => {
  insertInvoice({
    id: 'inv_1',
    file_name: 'waste-1.pdf',
    file_type: 'application/pdf',
    file_hash: 'hash_w1',
    extraction_provider: 'local-pdf-parser',
    vendor_name: 'Thames Valley Waste Ltd',
    invoice_number: 'TVW-2026-0071',
    po_number: 'PO-CC-100',
    invoice_date: '2026-12-05',
    due_date: '2027-01-04',
    currency: 'GBP',
    subtotal: 1000,
    tax_amount: 200,
    total_amount: 1200,
    line_items: [{ description: 'Skip', quantity: 1, unit_price: 1000, line_total: 1000, confidence: 'high' }],
    field_confidence: {},
    validation_checks: [],
    triage_status: 'SAFE_TO_APPROVE',
  });

  const result = validateInvoice(
    {
      id: 'inv_2',
      file_hash: 'hash_w2',
      vendor_name: 'Thames Valley Waste Ltd',
      invoice_number: 'TVW-2026-0O71',
      po_number: 'PO-CC-100',
      invoice_date: '2026-12-06',
      due_date: '2027-01-04',
      currency: 'GBP',
      subtotal: 1000,
      tax_amount: 200,
      total_amount: 1200,
      line_items: [{ description: 'Skip', quantity: 1, unit_price: 1000, line_total: 1000, confidence: 'high' }],
      field_confidence: {},
    },
    { excludeId: 'inv_2' }
  );

  assert.equal(result.triageStatus, 'NEEDS_HUMAN_LOOK');
  assert.equal(result.duplicateMatch.matchType, 'SUSPECTED_NEAR_DUPLICATE');
});

test('blocks invoice with arithmetic mismatch and allows recovery after clerk fix', () => {
  const broken = {
    id: 'inv_math',
    file_name: 'math.pdf',
    file_type: 'application/pdf',
    file_hash: 'hash_math',
    extraction_provider: 'local-pdf-parser',
    vendor_name: 'Civic Print Co',
    invoice_number: 'CP-9084',
    po_number: 'PO-CC-9104',
    invoice_date: '2026-12-03',
    due_date: '2027-01-02',
    currency: 'GBP',
    subtotal: 1220,
    tax_amount: 244,
    total_amount: 1464,
    line_items: [
      { description: 'Leaflets', quantity: 2, unit_price: 380, line_total: 760, confidence: 'high' },
      { description: 'Posters', quantity: 12, unit_price: 30, line_total: 360, confidence: 'high' },
    ],
    field_confidence: {},
    validation_checks: [],
    triage_status: 'BLOCKED',
  };

  const v1 = validateInvoice(broken, { excludeId: 'inv_math' });
  assert.equal(v1.triageStatus, 'BLOCKED');
  broken.validation_checks = v1.checks;
  insertInvoice(broken);

  // Clerk fixes subtotal to 1120, tax to 224, total to 1344
  const fixed = { ...broken, subtotal: 1120, tax_amount: 224, total_amount: 1344 };
  const v2 = validateInvoice(fixed, { excludeId: 'inv_math' });
  assert.equal(v2.triageStatus, 'SAFE_TO_APPROVE');

  const updated = updateInvoiceAndRevalidate('inv_math', fixed, v2, 'Jane Clerk');
  assert.equal(updated.triage_status, 'SAFE_TO_APPROVE');
  assert.equal(updated.audit_logs[0].action, 'EDITED_AND_REVALIDATED');
});

test('flags missing PO and high-value invoice as NEEDS_HUMAN_LOOK', () => {
  const result = validateInvoice({
    id: 'inv_high',
    file_hash: 'hash_high',
    vendor_name: 'Northgate Roofing Ltd',
    invoice_number: 'NSR-4410',
    po_number: null,
    invoice_date: '2026-12-10',
    due_date: '2027-01-09',
    currency: 'GBP',
    subtotal: 6000,
    tax_amount: 1200,
    total_amount: 7200,
    line_items: [{ description: 'Roof strip', quantity: 1, unit_price: 6000, line_total: 6000, confidence: 'high' }],
    field_confidence: {},
  });

  assert.equal(result.triageStatus, 'NEEDS_HUMAN_LOOK');
  const policyCheck = result.checks.find((c) => c.id === 'council_policy');
  assert.equal(policyCheck.status, 'warn');
  assert.match(policyCheck.detail, /Missing Purchase Order/);
  assert.match(policyCheck.detail, /dual-approval threshold/);
});

test('extracts Indian Rupee (INR / Rs. / ₹) and GST invoice accurately', () => {
  const sampleText = `
    Vendor: Deccan Civic Infra Pvt Ltd
    Invoice Number: DCI-2026-0891
    Purchase Order: PO-MC-4412
    Invoice Date: 2026-12-12
    Due Date: 2027-01-11
    LED Streetlight 90W | 4 | ₹850.00 | ₹3,400.00
    Pole Bracket Kit | 4 | Rs. 150.00 | Rs. 600.00
    Subtotal: ₹4,000.00
    GST (18%): ₹720.00
    Grand Total: ₹4,720.00
  `;
  const { extracted } = extractWithLocalHeuristics(sampleText, 'inr.txt');
  assert.equal(extracted.currency, 'INR');
  assert.equal(extracted.subtotal, 4000);
  assert.equal(extracted.tax_amount, 720);
  assert.equal(extracted.total_amount, 4720);

  const result = validateInvoice({ id: 'inv_inr', file_hash: 'hash_inr', ...extracted });
  assert.equal(result.triageStatus, 'SAFE_TO_APPROVE');
});
