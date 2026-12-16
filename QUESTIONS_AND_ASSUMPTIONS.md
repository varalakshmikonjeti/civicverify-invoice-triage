# Questions & Assumptions — City Council Invoice Triage Tool

## 1. Questions for the City Council

Before deploying the application in a real finance environment, I would clarify the following requirements.

### Payment System & Integration

1. Which payment or ERP system do finance clerks currently use? For example, SAP, Oracle Financials, Unit4, or Civica. Does it support API integration or a specific CSV/XML import format?
2. Where is the official record of already-paid invoices maintained? Should duplicate detection check only invoices uploaded to this application, or should it also compare against the council's existing payment records?
3. Is there an approved supplier list and Purchase Order (PO) register available? Integrating these records would help verify suppliers and detect unauthorized or invalid purchase orders.

### Duplicate Prevention & Controls

4. What caused the previous duplicate payment? Was the same invoice uploaded twice, submitted with a different filename, or resubmitted as a statement or reminder?
5. Can the same supplier legitimately use the same invoice number for different financial years, or should the combination of supplier name and invoice number always be unique?

### Approval Rules & Compliance

6. What are the council's financial approval limits? At what amount should a second approver or budget holder review an invoice?
7. Is a Purchase Order mandatory for every invoice, or are certain categories, such as utilities and emergency services, exempt?
8. How should credit notes, negative invoice amounts, and partial payments be handled?

### Data Privacy, Security & Operations

9. Are there UK GDPR, data-residency, or procurement restrictions on sending invoice documents to external AI services such as Gemini or OpenAI?
10. Which user roles are required? Should the application support Microsoft Entra ID or another SSO solution, with separate permissions for intake clerks and approving finance officers?
11. What types of invoice documents are commonly received: digital PDFs, scanned documents, or mobile-phone photographs? Which currencies and date formats should be supported?

## 2. Assumptions Made for the Initial Version

Since the council's actual systems and policies were not available, I used the following assumptions while working with the prototype.

### 2.1 Output Format

- CSV is used to export invoice information for further processing.
- The export endpoint is `GET /api/invoices/export/csv`.
- SQLite is used to store invoice information and audit records locally.
- The database is located at `database/invoices.db`.

### 2.2 Duplicate Detection

The application uses multiple checks to identify possible duplicate invoices:

- Normalize supplier names before comparing records.
- Check supplier names together with invoice numbers.
- Compare SHA-256 document hashes to identify identical files.
- Flag potential near-duplicates when the same normalized supplier submits invoices with matching totals within a 14-day period.

This approach also helps identify possible OCR differences, such as the characters `O` and `0`.

### 2.3 Currency and Date Formats

- GBP (£) is treated as the default currency when the currency is not identified.
- UK `DD/MM/YYYY` date ordering is assumed when dates are ambiguous.
- Uncertain date extraction is flagged for human review rather than automatically trusted.
- Other currencies, including INR, are supported in the sample verification scenarios.

### 2.4 Approval Thresholds and Validation Rules

The prototype uses configurable validation settings:

| Configuration | Default | Purpose |
|---|---:|---|
| `DUAL_APPROVAL_THRESHOLD` | 5000 | Flags high-value invoices for additional review. |
| `STALE_INVOICE_DAYS` | 90 | Flags invoices older than 90 days. |
| `MATH_TOLERANCE` | 0.02 | Allows small rounding differences during calculation checks. |

Additional validation rules:

- Missing PO information triggers a human-review warning.
- Missing critical invoice fields can result in a blocked status.
- High-value invoices require additional review.
- Calculation mismatches prevent normal approval.

### 2.5 Safety Over Automation

The application follows a fail-closed approach for critical validation failures.

- Duplicate invoices, calculation mismatches, and missing critical information are classified as `BLOCKED`.
- Invoices requiring additional checks are classified as `NEEDS_HUMAN_LOOK`.
- Invoices without detected validation issues are classified as `SAFE_TO_APPROVE`.
- Corrections should be followed by re-validation before an invoice proceeds through the workflow.
- Human review remains important for financial decisions.

### 2.6 AI Extraction and Offline Processing

The prototype supports AI-assisted extraction and local processing.

- When a Gemini or OpenAI API key is configured, the extraction service can use AI to process supported invoice documents.
- Without an external API key, the application can use local PDF text extraction and heuristic-based processing for supported digital documents.
- Tesseract OCR is used for image-based invoice processing.
- AI-extracted information is still subject to validation and human review.

## 3. Known Limitations

- The prototype does not connect to a real council ERP or payment ledger.
- Supplier and purchase order verification would require access to official council records.
- Poor-quality scans and handwritten information may reduce extraction accuracy.
- Local extraction may not handle every invoice layout or complex table structure.
- Authentication, SSO, and production-grade role-based access controls require further implementation.
- External AI processing must be reviewed against the council's privacy and data-handling policies.
- Approval thresholds should be confirmed with the council and configured according to its financial policies.

## 4. Future Improvements

- Integrate with the council's ERP and payment systems.
- Connect to approved supplier and purchase order records.
- Introduce role-based access and multi-level approval workflows.
- Improve OCR and extraction for complex invoice layouts.
- Add currency-specific approval thresholds.
- Strengthen audit-log protection and document retention.
- Add automated monitoring and operational alerts.

These assumptions provide a starting point for the prototype. They should be reviewed and confirmed with the council before production use.