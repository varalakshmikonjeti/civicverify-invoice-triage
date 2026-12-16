# Questions & Assumptions — City Council Invoice Triage Tool

## 1. Questions I Would Ask the City Council

### Payment System & Integration
1. **What payment/ERP system are clerks retyping into?** (e.g., SAP, Oracle Financials, Agresso/Unit4, Civica, or a CSV batch import?) Does it have an API or accept a specific CSV/XML schema?
2. **Where does the "source of truth" for already-paid invoices live?** Should duplicate detection check only invoices uploaded to this tool, or sync nightly with the council's ERP paid ledger?
3. **Do you have an approved supplier master list and open Purchase Order (PO) register?** Matching extracted vendor names and PO numbers against an approved supplier/PO table would catch ghost vendors and unauthorized spend.

### Duplicate Prevention & Controls
4. **How did last month's duplicate payment happen?** Was the same PDF emailed twice, re-scanned with a different filename, or submitted first as an invoice and later as a "Statement / Reminder"?
5. **Can two legitimate invoices from the same supplier ever share an invoice number** (e.g., across different financial years), or is `(vendor, invoice_number)` globally unique?

### Approval Rules & Compliance
6. **What are the council's financial delegation thresholds?** At what amount does an invoice require a second supervisor sign-off or budget-holder approval?
7. **Is a Purchase Order (PO) mandatory for every supplier invoice**, or are utilities/emergency callouts exempt?
8. **How should credit notes (negative totals) and partial/stage payments be handled?**

### Data Privacy, Security & Operations
9. **Are there UK GDPR / data-residency or procurement constraints on sending supplier invoices to external AI APIs (Gemini/OpenAI)?** Some councils require enterprise zero-data-retention agreements or on-premise OCR/LLM hosting.
10. **Who will log in, and do you need SSO (Microsoft Entra ID) + role separation** (e.g., Intake Clerk vs. Approving Finance Officer) so the person uploading cannot self-approve above threshold?
11. **What is the typical mix of digital PDFs vs. mobile-phone photos / skewed flatbed scans, and what currencies/date formats appear?**

---

## 2. Assumptions I Made to Build v1 Now

Where answers were not available yet, I made conservative, finance-safe assumptions and documented them in code and configuration:

1. **Output Format:** Assumed the payment system can ingest a structured **CSV export** (`GET /api/invoices/export/csv`) of clerk-approved invoices alongside a persistent SQLite audit database (`database/invoices.db`).
2. **Duplicate Definition (Strict by Default):** Assumed `(normalized_vendor_name, normalized_invoice_number)` must be unique (stripping suffixes like `Ltd`/`Limited`/`LLC`/`Co` and punctuation), plus exact SHA-256 file hash matching, **and** a fuzzy near-duplicate warning when the same vendor submits the same total amount within 14 days (catching OCR `O`/`0` misreads).
3. **Currency & Date Format:** Assumed **GBP (`£`)** as the default council currency when unspecified, and **UK `DD/MM/YYYY`** date ordering when day/month are ambiguous (flagging the ambiguity with `medium` confidence for a human look).
4. **Approval Thresholds & Policy:** Configurable via `backend/.env`:
   - `DUAL_APPROVAL_THRESHOLD=5000` (invoices above £5,000 cannot be straight-through `SAFE_TO_APPROVE` and are flagged `NEEDS_HUMAN_LOOK`).
   - `STALE_INVOICE_DAYS=90` (invoices older than 90 days trigger a warning).
   - `MATH_TOLERANCE=0.02` (£0.02 rounding tolerance on line items and VAT reconciliation).
   - Missing PO number triggers `NEEDS_HUMAN_LOOK`.
5. **Safety Over Automation ("Fail Closed"):** Any `BLOCKED` invoice (duplicate detected, arithmetic mismatch, or missing critical field like vendor/invoice number/total) disables the **Approve for Payment** button until a clerk corrects and re-validates the fields or rejects the invoice.
6. **AI Privacy & Offline Resilience:** Built a **dual-mode extractor**:
   - When `GEMINI_API_KEY` (or `OPENAI_API_KEY`) is provided in `.env` or session settings, multimodal Vision AI handles PDFs and scanned images.
   - When no external API key is configured (e.g. strict data-residency or zero-cost local review), the backend automatically uses a **local PDF text parser + heuristic extractor** so digital PDFs and text invoices still work offline with zero external data transfer.
