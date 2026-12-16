# Verification Log — City Council Invoice Triage Tool

This log documents the testing performed on the invoice triage application using eight sample invoice scenarios, automated backend tests, and additional API and frontend checks.

## 1. Automated Backend Test Suite

**Command executed:**

```bash
npm test
```

**Result: 6/6 tests passed.**

The automated tests covered:

| # | Test Scenario | Expected Result | Status |
|---|---|---|---|
| 1 | Clean invoice validation | `SAFE_TO_APPROVE` | Passed |
| 2 | Duplicate detection with supplier-name variations | `BLOCKED` | Passed |
| 3 | Near-duplicate detection involving OCR differences | Duplicate identified | Passed |
| 4 | Calculation mismatch and correction workflow | Block, then re-validate | Passed |
| 5 | Missing PO and high-value invoice | `NEEDS_HUMAN_LOOK` | Passed |
| 6 | Indian Rupee and GST invoice validation | Correct extraction and validation | Passed |

## 2. Manual Invoice Verification

Eight sample invoice scenarios were tested through the application.

| # | Invoice File / Scenario | Expected Triage | Observed Triage |
|---|---|---|---|
| 1 | Clean Oakwood Highways invoice | `SAFE_TO_APPROVE` | `SAFE_TO_APPROVE` |
| 2 | Duplicate Oakwood resubmission | `BLOCKED` | `BLOCKED` |
| 3 | Civic Print calculation mismatch | `BLOCKED` | `BLOCKED` |
| 4 | Poor-quality Waste Services scan | `NEEDS_HUMAN_LOOK` | `NEEDS_HUMAN_LOOK` |
| 5 | High-value roof repairs | `NEEDS_HUMAN_LOOK` | `NEEDS_HUMAN_LOOK` |
| 6 | Credit note with missing invoice number | `BLOCKED` | `BLOCKED` |
| 7 | Scanned Harbourview invoice | `NEEDS_HUMAN_LOOK` | `NEEDS_HUMAN_LOOK` |
| 8 | Indian Rupee GST invoice | `SAFE_TO_APPROVE` | `SAFE_TO_APPROVE` |

### Test Case 1: Clean Oakwood Highways Invoice

- Vendor: Oakwood Highways & Gritting Ltd
- Invoice number: `INV-2026-0412`
- Subtotal: £2,430.00
- VAT: £486.00
- Total: £2,916.00
- Result: `SAFE_TO_APPROVE`

The application extracted the supplier details, invoice number, dates, purchase order, line items, subtotal, VAT, and total. The calculations reconciled correctly.

### Test Case 2: Duplicate Oakwood Invoice

- Vendor: Oakwood Highways & Gritting Limited
- Invoice number: `INV-2026-0412`
- Result: `BLOCKED`

The application identified the previously submitted invoice despite differences in supplier-name formatting and document content.

### Test Case 3: Civic Print Calculation Mismatch

- Vendor: Civic Print & Signage Co
- Invoice number: `CP-9084`
- Line-item sum: £1,120.00
- Stated subtotal: £1,220.00
- Total: £1,464.00
- Result: `BLOCKED`

The application identified the mismatch between the line-item sum and the stated subtotal.

### Test Case 4: Poor-Quality Waste Services Scan

- Vendor: Thames Valley Waste & Recycling Ltd
- Invoice number: `TVW-2026-0O71`
- Subtotal: £981.00
- VAT: £196.20
- Total: £1,177.20
- Result: `NEEDS_HUMAN_LOOK`

The invoice contained OCR ambiguity, an unclear invoice number, an ambiguous date, a missing PO reference, and an illegible line-item description. The application flagged these issues for manual verification.

### Test Case 5: High-Value Roof Repairs Invoice

- Invoice total: £7,620.00
- Configured approval threshold: £5,000
- Invoice age: 159 days
- Result: `NEEDS_HUMAN_LOOK`

The calculations were consistent, but the invoice exceeded the configured approval threshold and the 90-day stale-invoice limit.

### Test Case 6: Credit Note with Missing Invoice Number

- Document type: Credit adjustment
- Total: -£228.00
- Invoice number: Missing
- Result: `BLOCKED`

The application preserved the negative amounts and identified the missing invoice number as a critical validation issue.

### Test Case 7: Scanned Harbourview Invoice

- Vendor: Harbourview Civil Engineering Ltd
- Invoice number: `HCE-2026-1194`
- Subtotal: £1,640.00
- VAT: £328.00
- Total: £1,968.00
- Result: `NEEDS_HUMAN_LOOK`

The application extracted the invoice information from the scanned document. Date ambiguity and uncertain line-item details required additional review.

### Test Case 8: Indian Rupee GST Invoice

- Currency: INR
- Result: `SAFE_TO_APPROVE`

The application extracted the required invoice fields and checked the GST calculations. The arithmetic reconciled within the configured rounding tolerance.

## 3. Additional API and Workflow Checks

The following application workflows were manually explored:

- Invoice upload and sample invoice processing.
- Duplicate invoice detection.
- Invoice detail inspection.
- Manual correction and re-validation.
- Approval and blocked-status handling.
- Dashboard and review queue.
- Search and status filtering.
- CSV export.

The approval workflow was checked using the available application controls. A blocked invoice should not proceed through normal approval without the required review or override process.

## 4. Frontend Production Build

**Command executed:**

```bash
npm run build
```

**Observed result:** The Vite production build completed successfully.

The generated frontend bundle was checked for build errors.

## 5. Known Limitations

### OCR and Document Quality

Poor-quality scans and handwritten content may result in incomplete or uncertain extraction. These invoices require manual review.

### First-Run OCR Setup

Local OCR processing may require downloading language data during its first run. In an offline environment without cached language files, OCR may not be available.

### Complex Invoice Tables

The local heuristic parser may not correctly process wrapped or multi-line item descriptions. AI extraction or manual correction may be required.

### External AI Dependency

AI-based extraction depends on valid API configuration and network availability. Extracted information must still pass validation.

### Production Integration

The prototype has not been connected to a real council ERP, supplier master database, or payment ledger.

## 6. Conclusion

Testing covered clean invoices, duplicates, arithmetic mismatches, missing information, credit notes, high-value invoices, scanned documents, and multiple currencies.

All six reported automated backend tests passed, and the frontend production build completed successfully.

The results demonstrate the core invoice extraction, validation, and triage workflow. Human review remains necessary for uncertain information and financial approval decisions.