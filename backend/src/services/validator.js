const { findPotentialDuplicates } = require('../db');

function roundMoney(val) {
  return Math.round((Number(val) + Number.EPSILON) * 100) / 100;
}

function isValidIsoDate(str) {
  if (!str || typeof str !== 'string') return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const d = new Date(`${str}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(str);
}

function validateInvoice(invoiceData, options = {}) {
  const tolerance = Number(options.mathTolerance ?? process.env.MATH_TOLERANCE ?? 0.02);
  const dualApprovalThreshold = Number(options.dualApprovalThreshold ?? process.env.DUAL_APPROVAL_THRESHOLD ?? 5000);
  const staleDays = Number(options.staleInvoiceDays ?? process.env.STALE_INVOICE_DAYS ?? 90);
  const excludeId = options.excludeId || invoiceData.id || '';

  const checks = [];

  // 1. Required fields check
  const missingCritical = [];
  if (!invoiceData.vendor_name || !String(invoiceData.vendor_name).trim()) missingCritical.push('Vendor Name');
  if (!invoiceData.invoice_number || !String(invoiceData.invoice_number).trim()) missingCritical.push('Invoice Number');
  if (!invoiceData.invoice_date || !String(invoiceData.invoice_date).trim()) missingCritical.push('Invoice Date');
  if (invoiceData.total_amount === null || invoiceData.total_amount === undefined || Number.isNaN(Number(invoiceData.total_amount))) {
    missingCritical.push('Total Amount');
  }

  if (missingCritical.length > 0) {
    checks.push({
      id: 'required_fields',
      label: 'Required Invoice Fields',
      status: 'fail',
      detail: `Missing critical field(s): ${missingCritical.join(', ')}. Clerk must verify against the source document.`,
    });
  } else {
    checks.push({
      id: 'required_fields',
      label: 'Required Invoice Fields',
      status: 'pass',
      detail: 'Vendor, invoice number, invoice date, and total amount are all present.',
    });
  }

  // 2. Duplicate check against database
  const duplicateMatch = findPotentialDuplicates({
    excludeId,
    fileHash: invoiceData.file_hash,
    vendorName: invoiceData.vendor_name,
    invoiceNumber: invoiceData.invoice_number,
    totalAmount: invoiceData.total_amount !== null && invoiceData.total_amount !== undefined ? Number(invoiceData.total_amount) : null,
    invoiceDate: invoiceData.invoice_date,
  });

  if (duplicateMatch) {
    checks.push({
      id: 'duplicate_check',
      label: 'Duplicate Payment Guard',
      status: duplicateMatch.severity === 'fail' ? 'fail' : 'warn',
      detail: duplicateMatch.reason,
    });
  } else {
    checks.push({
      id: 'duplicate_check',
      label: 'Duplicate Payment Guard',
      status: 'pass',
      detail: 'No matching invoice number, file hash, or near-duplicate payment found in ledger.',
    });
  }

  // 3. Arithmetic & Line-Item Reconciliation
  const lineItems = Array.isArray(invoiceData.line_items) ? invoiceData.line_items : [];
  const subtotal = invoiceData.subtotal !== null && invoiceData.subtotal !== undefined ? Number(invoiceData.subtotal) : null;
  const tax = invoiceData.tax_amount !== null && invoiceData.tax_amount !== undefined ? Number(invoiceData.tax_amount) : null;
  const total = invoiceData.total_amount !== null && invoiceData.total_amount !== undefined ? Number(invoiceData.total_amount) : null;

  const mathIssues = [];

  lineItems.forEach((item, idx) => {
    const q = item.quantity !== null && item.quantity !== undefined ? Number(item.quantity) : null;
    const u = item.unit_price !== null && item.unit_price !== undefined ? Number(item.unit_price) : null;
    const lt = item.line_total !== null && item.line_total !== undefined ? Number(item.line_total) : null;
    if (q !== null && u !== null && lt !== null && !Number.isNaN(q) && !Number.isNaN(u) && !Number.isNaN(lt)) {
      const expected = roundMoney(q * u);
      if (Math.abs(expected - lt) > tolerance) {
        mathIssues.push(`Line ${idx + 1} (${item.description || 'item'}): ${q} × ${u.toFixed(2)} = ${expected.toFixed(2)}, but extracted total is ${lt.toFixed(2)}.`);
      }
    }
  });

  if (lineItems.length > 0) {
    const lineSum = roundMoney(lineItems.reduce((acc, item) => acc + (Number(item.line_total) || 0), 0));
    if (subtotal !== null && !Number.isNaN(subtotal)) {
      if (Math.abs(lineSum - subtotal) > tolerance) {
        mathIssues.push(`Line items sum (${lineSum.toFixed(2)}) does not match subtotal (${subtotal.toFixed(2)}).`);
      }
    } else if (total !== null && !Number.isNaN(total)) {
      const expectedTotalFromLines = roundMoney(lineSum + (tax || 0));
      if (Math.abs(expectedTotalFromLines - total) > tolerance) {
        mathIssues.push(`Line items (${lineSum.toFixed(2)}) + tax (${(tax || 0).toFixed(2)}) = ${expectedTotalFromLines.toFixed(2)}, but total is ${total.toFixed(2)}.`);
      }
    }
  }

  if (subtotal !== null && total !== null && !Number.isNaN(subtotal) && !Number.isNaN(total)) {
    const taxVal = tax !== null && !Number.isNaN(tax) ? tax : 0;
    const expectedTotal = roundMoney(subtotal + taxVal);
    if (Math.abs(expectedTotal - total) > tolerance) {
      mathIssues.push(`Subtotal (${subtotal.toFixed(2)}) + Tax (${taxVal.toFixed(2)}) = ${expectedTotal.toFixed(2)}, but invoice Total is ${total.toFixed(2)}.`);
    }
  }

  if (mathIssues.length > 0) {
    checks.push({
      id: 'math_reconciliation',
      label: 'Arithmetic Reconciliation',
      status: 'fail',
      detail: mathIssues.join(' '),
    });
  } else if (lineItems.length === 0) {
    checks.push({
      id: 'math_reconciliation',
      label: 'Arithmetic Reconciliation',
      status: 'warn',
      detail: 'No individual line items were extracted; clerk must verify totals against the document.',
    });
  } else {
    checks.push({
      id: 'math_reconciliation',
      label: 'Arithmetic Reconciliation',
      status: 'pass',
      detail: `All ${lineItems.length} line item(s), subtotal, tax, and total reconcile within ${tolerance.toFixed(2)} tolerance.`,
    });
  }

  // 4. Date Sanity Check
  const dateWarnings = [];
  const today = new Date();
  const invDateValid = isValidIsoDate(invoiceData.invoice_date);
  if (invoiceData.invoice_date && !invDateValid) {
    dateWarnings.push(`Invoice date "${invoiceData.invoice_date}" is not a valid YYYY-MM-DD date.`);
  } else if (invDateValid) {
    const invDateObj = new Date(`${invoiceData.invoice_date}T00:00:00Z`);
    const diffDays = (today.getTime() - invDateObj.getTime()) / (1000 * 60 * 60 * 24);
    if (diffDays < -1) {
      dateWarnings.push(`Invoice date (${invoiceData.invoice_date}) is in the future.`);
    } else if (diffDays > staleDays) {
      dateWarnings.push(`Invoice is ${Math.floor(diffDays)} days old (exceeds ${staleDays}-day staleness window).`);
    }
  }

  if (invoiceData.due_date) {
    if (!isValidIsoDate(invoiceData.due_date)) {
      dateWarnings.push(`Due date "${invoiceData.due_date}" could not be normalized cleanly.`);
    } else if (invDateValid && invoiceData.due_date < invoiceData.invoice_date) {
      dateWarnings.push(`Due date (${invoiceData.due_date}) is earlier than invoice date (${invoiceData.invoice_date}).`);
    }
  }

  if (dateWarnings.length > 0) {
    checks.push({
      id: 'date_sanity',
      label: 'Date Consistency',
      status: 'warn',
      detail: dateWarnings.join(' '),
    });
  } else {
    checks.push({
      id: 'date_sanity',
      label: 'Date Consistency',
      status: 'pass',
      detail: 'Invoice and due dates are valid and chronologically consistent.',
    });
  }

  // 5. Extraction Confidence Check
  const conf = invoiceData.field_confidence || {};
  const uncertainFields = Object.entries(conf)
    .filter(([, meta]) => meta && (meta.level === 'low' || meta.level === 'medium'))
    .map(([field, meta]) => `${field} (${meta.level}${meta.note ? `: ${meta.note}` : ''})`);

  const lowLineItems = lineItems.filter((li) => li.confidence === 'low' || li.confidence === 'medium');
  if (lowLineItems.length > 0) {
    uncertainFields.push(`${lowLineItems.length} line item(s) with reduced OCR/AI confidence`);
  }

  if (uncertainFields.length > 0) {
    checks.push({
      id: 'extraction_confidence',
      label: 'AI / OCR Confidence',
      status: 'warn',
      detail: `Uncertain extraction on: ${uncertainFields.join('; ')}.`,
    });
  } else {
    checks.push({
      id: 'extraction_confidence',
      label: 'AI / OCR Confidence',
      status: 'pass',
      detail: 'All extracted fields reported high confidence.',
    });
  }

  // 6. Council Policy Rules (PO number, Dual-Approval threshold, Credit notes)
  const policyNotes = [];
  if (!invoiceData.po_number || !String(invoiceData.po_number).trim()) {
    policyNotes.push('Missing Purchase Order (PO) reference.');
  }
  if (total !== null && !Number.isNaN(total)) {
    if (total < 0) {
      policyNotes.push('Negative total detected (possible credit note — handle separately from standard payment run).');
    } else if (total > dualApprovalThreshold) {
      policyNotes.push(`Total exceeds council dual-approval threshold (${invoiceData.currency || 'INR'} ${dualApprovalThreshold.toLocaleString()}).`);
    }
  }

  if (policyNotes.length > 0) {
    checks.push({
      id: 'council_policy',
      label: 'Council Payment Policy',
      status: 'warn',
      detail: policyNotes.join(' '),
    });
  } else {
    checks.push({
      id: 'council_policy',
      label: 'Council Payment Policy',
      status: 'pass',
      detail: `PO number present and amount is within standard clerk approval limit (${invoiceData.currency || 'INR'} ${dualApprovalThreshold.toLocaleString()}).`,
    });
  }

  // Final Triage Verdict
  const hasFail = checks.some((c) => c.status === 'fail');
  const hasWarn = checks.some((c) => c.status === 'warn');
  const triageStatus = hasFail
    ? 'BLOCKED'
    : hasWarn
      ? 'NEEDS_HUMAN_LOOK'
      : 'SAFE_TO_APPROVE';

  return {
    triageStatus,
    checks,
    duplicateMatch,
  };
}

module.exports = {
  validateInvoice,
  isValidIsoDate,
  roundMoney,
};
