# City Council Invoice Triage & Verification: Pushpalatha Inagala

## The problem, in my words
A city council's accounts payable team receives hundreds of supplier invoices every week as PDFs and scans. Clerks manually retype vendor details, invoice numbers, dates, line items, and totals into the payment system. Under high volume, typos slip through, messy scans are misread, and duplicate invoices can be paid twice.

The council does not just need "AI OCR"—they need a **trustworthy triage workbench** that extracts structured data, proves the math adds up, blocks duplicate payments before money leaves the bank, and makes it unmistakable which invoices are **Safe to Approve** versus which **Need a Human Look** or are **Blocked**.

## Questions I asked (and the answers), and questions I'd still ask
Because no live stakeholder call was provided with the brief, I documented the discovery questions I would ask the council and the working assumptions I used in [QUESTIONS_AND_ASSUMPTIONS.md](./QUESTIONS_AND_ASSUMPTIONS.md).

Key questions I'd still ask the council before production rollout:
- Which payment/ERP system do clerks type into (e.g., Unit4/Agresso, SAP, Civica), and can we export CSV/API directly into it?
- Where is the master ledger of historically paid invoices so duplicate checks cover prior months, not only new uploads?
- What are the exact dual-approval monetary thresholds and PO-exemption categories (e.g., utilities vs. contractors)?
- Do UK GDPR / council procurement rules require a zero-data-retention AI enterprise agreement or on-premise extraction?

## Assumptions I made
- **Default currency & dates:** Assumed `GBP (£)` and UK `DD/MM/YYYY` when ambiguous, while flagging ambiguous dates (`medium` confidence) for a clerk look.
- **Duplicate guard:** Treated `(normalized_vendor_name, normalized_invoice_number)` (ignoring `Ltd`/`Limited`/`LLC`/`Co` and punctuation) and identical SHA-256 file hashes as hard `BLOCKED` duplicates, and same-vendor + same-total within 14 days as a `NEEDS_HUMAN_LOOK` near-duplicate warning.
- **Fail-closed safety:** Any `BLOCKED` invoice (duplicate, arithmetic mismatch, or missing critical field) cannot be straight-through approved until corrected and re-validated or rejected.
- **Dual extraction mode:** Uses **Gemini Multimodal AI** (or OpenAI) when an API key is configured, and automatically falls back to a **local PDF parser + Tesseract.js OCR + heuristic extractor** so reviewers can test PDFs, text invoices, and scanned images immediately with zero API keys.

See [QUESTIONS_AND_ASSUMPTIONS.md](./QUESTIONS_AND_ASSUMPTIONS.md) for the full list.

## What I built and how to run it
**Tech Stack:**
- **Backend:** Node.js (v24), Express, `node:sqlite` (zero native C++ build dependencies), `multer`, `pdf-parse`, `tesseract.js`, `pdfkit`
- **Database:** SQLite stored in `database/invoices.db` (`invoices`, `line_items`, and `audit_logs` tables; path configurable via `DB_PATH` in `backend/.env`, e.g., to point at `C:/Users/THULASI/Desktop/database/invoices.db`)
- **Frontend:** React 18 + Vite, accessible semantic forms, responsive container-queried line-item table, native `<dialog>` audit/settings modals, split-screen document preview + verification workbench

### Project Structure
```text
├── backend/              # Express API, SQLite DB layer, extractor & deterministic validator
├── frontend/             # React + Vite clerk review workbench
├── database/             # SQLite database directory (auto-initialized on boot)
├── sample-invoices/      # 6 test invoices (clean, duplicate, math error, messy OCR, high-value, credit note)
├── QUESTIONS_AND_ASSUMPTIONS.md
├── VERIFICATION_LOG.md
└── render.yaml           # Free-tier Render deployment blueprint
```

### Local Setup & Run
1. **Install dependencies:**
   ```bash
   npm run install:all
   ```
2. **Configure environment (optional):**
   Copy `backend/.env.example` to `backend/.env`.
   - Leave `GEMINI_API_KEY` blank to run offline with the local PDF & heuristic parser, **or** add your `GEMINI_API_KEY` for Vision AI extraction on scanned images and complex PDFs (you can also paste a session-only key in the UI **Extractor & DB Settings** modal).
   - To store the SQLite file in a custom folder (such as `C:/Users/THULASI/Desktop/database/invoices.db`), set `DB_PATH` in `backend/.env`.
3. **Run in development (two terminals) or single production server:**
   - **Single command (serves built React UI + API on `http://localhost:4000`):**
     ```bash
     npm run build
     npm start
     ```
   - **Development mode (hot reload):**
     - Terminal 1: `npm run dev:backend` (port `4000`)
     - Terminal 2: `npm run dev:frontend` (port `5173`, proxying `/api` to `4000`)

### Free Hosting Deployment
A `render.yaml` blueprint is included for free-tier deployment on **Render** (single Node.js web service building `frontend/dist` and serving both the React app and `/api/invoices`). Note: free ephemeral disks reset on sleep/redeploy unless paired with an external Postgres/Turso database.

## How I checked it works
1. **Unit & Integration Tests (`npm test`):** 5 automated tests using `node --test` and an in-memory SQLite database verify clean approval, `Ltd` vs `Limited` duplicate blocking, OCR `O`/`0` near-duplicate detection, arithmetic mismatch blocking + edit recovery, and policy threshold flagging.
2. **End-to-End Sample Suite:** Ran all 6 generated invoices in `sample-invoices/` through the live Express endpoints (`POST /api/invoices/samples/:filename`), verified `409 Conflict` protection when attempting to approve a `BLOCKED` invoice, verified `200 OK` approval + CSV export on clean invoices, and verified the production static bundle.

Full observed results and bugs caught/fixed are documented in [VERIFICATION_LOG.md](./VERIFICATION_LOG.md).

## How I used AI tools
I used an AI coding agent (Antigravity) as a pair-programmer to scaffold the Express + `node:sqlite` + React architecture, author the deterministic validation rules and unit tests, and follow modern HTML/CSS accessibility practices (native `<dialog>`, responsive container-query tables, semantic form controls). Every module was verified locally with `node --test` and end-to-end API runs—which uncovered real bugs (such as Node's pooled `Buffer` `byteOffset` breaking `pdf-parse` on small PDFs, and header/date regex edge cases) that I debugged and fixed directly.

## What I'd do next with more time
- **Supplier Master & Open PO Matching:** Import the council's approved supplier and PO CSVs so unknown bank details or closed POs are automatically blocked.
- **Persistent Cloud Storage & Auth:** Swap SQLite for PostgreSQL/Turso on free hosting, store original PDFs in S3/R2, and add Microsoft Entra ID SSO with role-based dual-approval enforcement.
- **Offline Raster OCR Worker:** Add a local Tesseract/PaddleOCR worker for air-gapped council networks that cannot send scanned images to external Vision APIs.
- **Batch ZIP / Email Inbox Ingestion:** Poll a dedicated `invoices@council.gov.uk` mailbox so clerks open a pre-triaged morning queue instead of uploading files one by one.

## Demo: <link to a 3–5 minute video>
*(Add your Loom / unlisted YouTube / screen-recording link here before submission.)*
