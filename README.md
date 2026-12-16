# City Council Invoice Triage & Verification: Pushpalatha Inagala

## The problem, in my words
Every week, a city council's accounts team has to deal with hundreds of supplier invoices arriving as PDFs and scanned images. Right now, clerks retype all of those details into the payment system by hand. When you do that at volume, mistakes happen—a misread digit, a line item that does not add up, or even paying the same invoice twice like what happened last month.

What the council really needs is not just an AI tool that spits out text. Clerks need a simple workbench they can actually trust: upload an invoice, see the extracted fields next to the original document, and immediately know whether it is **Safe to Approve**, **Needs a Human Look**, or is **Blocked / Do Not Pay** (for example, if it is a duplicate or the math is wrong).

## Questions I asked (and the answers), and questions I'd still ask
Since I could not speak directly with the council's finance team for this challenge, I wrote down the questions I would ask them before rolling this out for real, along with the assumptions I made so I could build a working v1 right away. You can read the full list in [QUESTIONS_AND_ASSUMPTIONS.md](./QUESTIONS_AND_ASSUMPTIONS.md).

A few key things I would still want to confirm with the council:
- **Which payment system are clerks typing into?** If they use something like Unit4/Agresso, SAP, or Civica, what exact CSV columns or API format does it expect?
- **Where is the history of already-paid invoices?** My tool checks duplicates against everything uploaded to it, but in production it should also check the council's historical paid ledger so an older invoice cannot be re-submitted and paid again.
- **What are the council's exact approval rules?** For example, when is a Purchase Order (PO) number strictly required vs. exempt, and what pound limit needs a second manager's sign-off?
- **What are the data privacy rules?** Can supplier invoices be sent to an external AI API (like Gemini or OpenAI), or do UK GDPR / council policies require keeping all extraction local on-premise?

## Assumptions I made
- **Currency and dates:** I assumed `GBP (£)` as the default currency and UK `DD/MM/YYYY` date order when a date like `08/12/2026` could be read either way—and I flag ambiguous dates for a human look instead of guessing silently.
- **Strict duplicate check:** I blocked any upload that shares the same file hash or the same `(vendor name + invoice number)` after normalizing away punctuation and company suffixes like `Ltd` vs `Limited`. I also added a softer warning if the same vendor sends the same total amount within 14 days, in case an OCR misread turns a `0` into an `O`.
- **Safety first:** If an invoice is `Blocked` (duplicate, math mismatch, or missing a key field like invoice number or total), the **Approve for Payment** button stays disabled until a clerk fixes and re-validates it, or rejects it.
- **Works with or without an AI API key:** If a `GEMINI_API_KEY` (or `OPENAI_API_KEY`) is provided, the app uses multimodal Vision AI. If no key is set, it falls back to local PDF parsing (`pdf-parse`) and local image OCR (`tesseract.js`) so anyone reviewing this project can run and test PDFs, scans, and text invoices straight away.

## What I built and how to run it
I built **CivicVerify**, a full-stack web app with:
- **Backend:** Node.js (v24), Express, and SQLite (`node:sqlite`, stored in `database/invoices.db` with `invoices`, `line_items`, and `audit_logs` tables). You can also point `DB_PATH` in `backend/.env` to any folder you prefer.
- **Frontend:** React + Vite split-screen workbench where the clerk sees the original PDF/image on the left and editable extracted fields, confidence badges, validation checks, and approve/flag/reject buttons on the right.
- **Sample Invoices (`sample-invoices/`):** 7 test files covering a clean invoice, a `Ltd` vs `Limited` duplicate, a math error, a messy OCR text file, a high-value stale invoice, a credit note missing an invoice number, and a realistic scanned JPG invoice image.

### How to run it locally
1. **Install dependencies:**
   ```bash
   npm run install:all
   ```
2. **Optional configuration:**
   Copy `backend/.env.example` to `backend/.env`. Leave `GEMINI_API_KEY` empty to test with the built-in local PDF parser and Tesseract OCR, or add your own key (you can also paste a session-only key inside the **Extractor & DB Settings** button in the app).
3. **Build and start:**
   ```bash
   npm run build
   npm start
   ```
   Then open `http://localhost:4000` in your browser.
   *(If you want hot-reload while developing, run `npm run dev:backend` and `npm run dev:frontend` in two separate terminals.)*

### Free hosting (Netlify + Render)
- **Frontend on Netlify:** I included [netlify.toml](./netlify.toml) (`base = "frontend"`, `command = "npm run build"`, `publish = "dist"`). Because Netlify only hosts static frontends and not a persistent SQLite + Express server, set the environment variable `VITE_API_BASE` in Netlify to your deployed backend URL (for example, `https://your-backend.onrender.com`).
- **Backend on Render:** I included [render.yaml](./render.yaml) so the Node.js API (plus PDF/OCR extraction and SQLite) can run on Render's free tier—or serve both the frontend and backend together from one URL.

## How I checked it works
I did not just trust that the code worked—I tested it both with automated unit tests and by running real sample invoices through the app:
- **Unit tests (`npm test`):** 5 tests using Node's built-in test runner and an in-memory SQLite database checking clean approvals, `Ltd` vs `Limited` duplicate blocking, `O`/`0` near-duplicates, math mismatch blocking + recovery after editing, and high-value/missing-PO warnings.
- **Testing all 7 sample invoices:** I ran all 7 files in `sample-invoices/` through the backend and UI, checked that `Blocked` invoices return `409 Conflict` if someone tries to approve them, checked that approved invoices export cleanly to CSV, and verified the JPG scan extraction using local Tesseract OCR.
- **Bugs I caught and fixed along the way:** While testing small generated PDFs, I hit a `bad XRef entry` failure in `pdf-parse` caused by Node's pooled `Buffer` `byteOffset`—wrapping the buffer in `new Uint8Array(buffer)` fixed it. I also fixed date regexes bleeding across line breaks, stripped trailing `"TAX INVOICE"` text from OCR vendor headers, and improved the UI so save/approve/flag/reject feedback appears right next to the buttons.

You can see the exact test results for every invoice in [VERIFICATION_LOG.md](./VERIFICATION_LOG.md).

## How I used AI tools
I worked with an AI coding assistant throughout this project to help me scaffold the Node.js + SQLite backend and React frontend, write the unit tests, and generate a realistic scanned supplier invoice image for testing.

I treated the AI as a pair programmer rather than accepting everything blindly: I defined the council's safety rules (fail-closed blocking, duplicate normalization, math checks, and per-field confidence flags), tested every flow myself against messy invoices and real screenshots, spotted bugs in PDF parsing, OCR table extraction, and button feedback in the UI, and worked through fixing each one before pushing the final code.

## What I'd do next with more time
- **Match against approved suppliers and open POs:** Check extracted vendor names, bank details, and PO numbers against the council's master supplier list so unfamiliar bank changes or closed POs are flagged immediately.
- **Move from SQLite to managed Postgres + cloud file storage:** On free hosting, local disk resets when a container sleeps, so production would use Postgres for the ledger and object storage (like S3 or R2) for the original PDFs.
- **User accounts and role separation:** Add council SSO login so the clerk who uploads an invoice cannot also self-approve high-value payments over the threshold.
- **Email inbox ingestion:** Automatically pull PDFs sent to an `invoices@...` mailbox so clerks start their morning with a pre-triaged queue instead of uploading files one by one.
