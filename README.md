# CivicVerify – City Council Invoice Triage & Verification

CivicVerify is a web-based invoice verification tool designed to help city council finance teams review supplier invoices before payment.

The application extracts invoice information, checks important details, identifies possible duplicates and calculation errors, and assigns each invoice a review status. Its purpose is to make invoice processing more reliable while ensuring that questionable invoices receive human attention.

## Key Features

- **Invoice Upload:** Upload invoice documents in supported PDF and image formats.
- **AI-Powered Extraction:** Extract vendor details, invoice numbers, dates, purchase order references, line items, tax, and totals.
- **Invoice Validation:** Check required fields, date consistency, line-item calculations, subtotal, tax, and final total.
- **Duplicate Detection:** Identify exact and potential duplicate invoices.
- **Risk-Based Triage:** Classify invoices into three categories:
  - `SAFE_TO_APPROVE` – No validation issues detected.
  - `NEEDS_HUMAN_LOOK` – Requires additional review or approval.
  - `BLOCKED` – Contains critical issues that prevent normal approval.
- **Manual Review:** Allow finance staff to inspect invoice details and make corrections.
- **Audit History:** Maintain records of invoice activity and review decisions.
- **Dashboard:** View invoice statuses and monitor the review queue.
- **CSV Export:** Export invoice information for further reporting.

## Technology Stack

| Component | Technologies |
|---|---|
| Frontend | React, Vite, JavaScript |
| Backend | Node.js, Express.js |
| Database | SQLite |
| AI Extraction | Google Gemini / OpenAI integration |
| Document Processing | PDF parsing, Tesseract OCR |
| Testing | Node.js test runner |
| Build Tool | Vite |

## Application Architecture

The application follows a frontend-backend architecture.

1. The React frontend provides the invoice upload interface, dashboard, review queue, and invoice details.
2. The Express backend handles uploads, extraction, validation, database operations, and review actions.
3. SQLite stores invoice records, line items, and audit history.
4. The extraction service processes invoice documents and returns structured information.
5. The validation service checks the extracted information and assigns the appropriate triage status.

## Invoice Verification Workflow

1. Upload an invoice.
2. Extract structured invoice information.
3. Review the extracted fields and confidence indicators.
4. Validate required fields, dates, calculations, and duplicate records.
5. Assign a triage status.
6. Correct or review flagged information when necessary.
7. Record the review decision and export invoice data when required.

## Running the Project Locally

### Prerequisites

- Node.js and npm
- Git

### 1. Clone the repository

```bash
git clone <YOUR_REPOSITORY_URL>
cd Invoice-assesment
```

### 2. Install backend dependencies

```bash
cd backend
npm install
```

### 3. Start the backend

```bash
npm start
```

The backend runs at:

`http://localhost:4000`

### 4. Install frontend dependencies

Open another terminal:

```bash
cd frontend
npm install
npm run dev
```

The frontend runs at:

`http://localhost:5173`

Keep both terminals running while using the application.

## Testing

The backend test suite covers the following scenarios:

- Validation of a clean invoice.
- Duplicate invoice detection.
- Near-duplicate detection involving OCR differences.
- Invoice calculation mismatch and correction.
- Missing purchase order and high-value invoice review.
- Indian Rupee and GST invoice handling.

Run the backend tests:

```bash
cd backend
npm test
```

**Observed result:** 6 tests passed.

The frontend production build was also checked successfully:

```bash
cd frontend
npm run build
```

## Sample Invoice Scenarios

The application includes sample invoices covering different verification cases:

| Scenario | Expected Triage |
|---|---|
| Clean supplier invoice | Safe to Approve |
| Duplicate invoice | Blocked |
| Calculation mismatch | Blocked |
| Poor-quality scanned invoice | Needs Human Look |
| High-value invoice | Needs Human Look |
| Missing invoice number | Blocked |
| Scanned invoice with uncertain details | Needs Human Look |
| Indian GST invoice | Safe to Approve |

## Important Assumptions and Limitations

- Invoice extraction results should be reviewed before payment decisions.
- Missing or unclear information requires human verification.
- Duplicate detection uses invoice details and document information.
- Approval thresholds and stale-invoice limits are configurable.
- AI extraction may produce incorrect results, particularly for low-quality scans.
- The application is a review and triage aid, not an automatic payment authorization system.
- Production use would require integration with the council's ERP, supplier records, purchase order system, and authentication controls.

See [QUESTIONS_AND_ASSUMPTIONS.md](QUESTIONS_AND_ASSUMPTIONS.md) for additional assumptions and open questions.

See [VERIFICATION_LOG.md](VERIFICATION_LOG.md) for the invoice verification scenarios and test observations.

## AI Assistance

AI-assisted development tools were used during the project for implementation support, reviewing logic, troubleshooting, and improving documentation. Extracted invoice information is treated as data that must be validated rather than automatically trusted.

## Acknowledgements

This project was developed collaboratively using shared project work and code contributions.

---

**Project:** CivicVerify – City Council Invoice Triage & Verification  
**Purpose:** Improve invoice verification, identify risks, and support reliable finance workflows.