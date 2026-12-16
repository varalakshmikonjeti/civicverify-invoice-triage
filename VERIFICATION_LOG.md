# Verification Log

This log records how the tool was tested across **6 realistic council invoices** (stored in `sample-invoices/`), plus automated unit tests in `backend/tests/validator.test.js`.

## Automated Unit Test Suite
Command run: `npm test --prefix backend` (using Node v24.18.1 `node --test` against an in-memory SQLite database).
Result: **5/5 tests passing** (`190ms–390ms`), covering:
- Clean invoice passing as `SAFE_TO_APPROVE`
- Exact duplicate detection across `Ltd` vs `Limited` vendor naming
- Near-duplicate detection with OCR `O`/`0` misread on invoice number
- Arithmetic mismatch blocking and recovery after clerk edit + re-validation
- Missing PO and dual-approval threshold policy flagging

---

## End-to-End Test Invoices (`POST /api/invoices/samples/:filename`)

Executed against the live Express server (`server.js` + `db.js` + `extractor.js` + `validator.js`) using the local PDF/heuristic extraction path (`GEMINI_API_KEY` unset):

| # | Test Invoice File | Scenario Tested | Expected Triage | Actual Triage | What Worked | What Got Wrong / Issues Caught & Fixed |
|---|---|---|---|---|---|---|
| 1 | `01-clean-oakwood-highways.pdf` | Clean digital PDF with 3 line items, PO, VAT 20%, Total £2,916.00 | `SAFE_TO_APPROVE` | `SAFE_TO_APPROVE` | Extracted vendor, VAT ID, invoice `#`, PO, dates, all 3 line items, subtotal (£2,430), tax (£486), total (£2,916). All 6 checks passed. | **Initial bug found & fixed:** Small PDFs (<4KB) allocated in Node's pooled `Buffer` had a non-zero `byteOffset`, causing `pdf-parse` (`pdf.js`) to throw `FormatError: bad XRef entry`. Fixed by passing `new Uint8Array(buffer)` to `pdfParse()`. Also fixed date regex bleeding across newlines. |
| 2 | `02-duplicate-oakwood-resubmission.pdf` | Resubmitted copy of #1 titled `REMINDER / COPY TAX INVOICE` with `Limited` instead of `Ltd` and a different file hash | `BLOCKED` | `BLOCKED` (`EXACT_VENDOR_AND_INVOICE_NUMBER`) | Normalized `Oakwood Highways & Gritting Limited` to match `Oakwood Highways & Gritting Ltd` and blocked duplicate payment of `INV-2026-0412`. | Worked as designed after the PDF `Uint8Array` fix. |
| 3 | `03-math-error-civic-print.pdf` | Supplier PDF where line items sum to `£1,120.00` (`2×380 + 12×30`) but printed Subtotal is `£1,220.00` and Total is `£1,464.00` | `BLOCKED` | `BLOCKED` | Extracted both line items accurately and immediately flagged `math_reconciliation:fail` (`Line items sum (1120.00) does not match subtotal (1220.00)`). | None on this fixture; `POST /decision` with `APPROVED` returned HTTP `409 Conflict` as expected. |
| 4 | `04-messy-ocr-scan-waste-services.txt` | Simulated messy OCR text: `SCAN QUALITY: POOR` header, `TVW-2026-0O71` (`O` instead of `0`), `PO: N/A`, ambiguous `04/05/2026`, `[illegible] surcharge ???` | `NEEDS_HUMAN_LOOK` | `NEEDS_HUMAN_LOOK` | Caught `O`/`0` ambiguity (`low` confidence), ambiguous `DD/MM/YYYY` date (`medium`), missing PO (`N/A`), `[illegible]` line item (`low`), and stale invoice age (226 days). | **Initial bug found & fixed:** Heuristic initially mistook `SCAN QUALITY: POOR` for the vendor name and failed to parse dates when `\s` matched across `\nDue Date`. Fixed header stop-list and `[ \t]` date boundary. **Known limit:** Notice `04/05/2026` was parsed as `2026-05-04` (UK assumption), which is 226 days old—a US vendor meaning April 5 would need clerk confirmation. |
| 5 | `05-high-value-roof-repairs.pdf` | High-value invoice (£7,620.00 > £5,000 threshold) dated `2026-07-10` (159 days old) | `NEEDS_HUMAN_LOOK` | `NEEDS_HUMAN_LOOK` | Extracted £6,350 subtotal + £1,270 VAT = £7,620 total cleanly; flagged both dual-approval threshold and 90-day staleness warning. | None on this fixture. |
| 6 | `06-missing-number-credit-note.pdf` | Credit adjustment memo with negative amounts (`-£228.00`) and no invoice number | `BLOCKED` | `BLOCKED` | Preserved negative line item, subtotal, VAT, and total (`-228`); flagged `required_fields:fail` (missing Invoice Number) and `council_policy:warn` (negative credit note). | None on this fixture. |
| 7 | `07-scanned-harbourview-invoice.jpg` | Realistic scanned A4 paper invoice image (`HARBOURVIEW CIVIL ENGINEERING LTD`, `HCE-2026-1194`, `£1,968.00`) | `NEEDS_HUMAN_LOOK` | `NEEDS_HUMAN_LOOK` | Local `tesseract.js` OCR (93% confidence) extracted vendor, VAT ID, invoice `#`, PO, dates, subtotal (`£1,640`), VAT (`£328`), total (`£1,968`), and all 3 line items; flagged `DD/MM/YYYY` date ambiguity and inferred quantities. | **Initial gap fixed:** Added `tesseract.js` local OCR + header `TAX INVOICE` stripping + OCR table-row quantity inference so scanned images work even without a Gemini API key. |

## Additional Checks Performed
1. **Approval & Blocked Guard Check (`POST /api/invoices/:id/decision`):**
   - Approving #1 (`SAFE_TO_APPROVE`) returned `200 OK`, updated status to `APPROVED`, and exported 1 data row in `GET /api/invoices/export/csv?workflow_status=APPROVED`.
   - Attempting to approve #2 (`BLOCKED`) without supervisor override returned `409 Conflict` and refused payment approval.
2. **Production Bundle Verification (`vite build` + Express static serving):**
   - Built `frontend/dist` (`181.56 kB` JS, `11.02 kB` CSS) and verified Express serves `/` (`200 OK`) and `/api/invoices/health` (`{ ok: true }`).
3. **Remaining Known Limits Observed:**
   - **Tesseract First-Run Language Cache:** Local image OCR (`tesseract.js`) downloads `eng` traineddata on its first run when `GEMINI_API_KEY` is not set; in strictly air-gapped environments without pre-cached language data, image OCR gracefully fails closed (`BLOCKED`) so a clerk must verify manually or configure a local `langPath`.
   - **Multi-page complex tables:** The local heuristic line-item parser expects single-line rows (`Description  Qty  Price  Total` or currency-prefixed rows); wrapped multi-line item descriptions require the multimodal Gemini extractor or manual clerk adjustment in the workbench table.
