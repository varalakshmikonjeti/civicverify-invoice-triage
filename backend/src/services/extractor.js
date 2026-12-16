const path = require('node:path');
const fs = require('node:fs');
const pdfParse = require('pdf-parse');
const { createWorker } = require('tesseract.js');

const TESS_CACHE_DIR = path.resolve(__dirname, '../../.tess-cache');

const EXTRACTION_PROMPT = `You are a careful accounts payable assistant for a city council.
Extract structured invoice data from the provided document. Return ONLY valid JSON matching this exact schema:
{
  "vendor_name": string | null,
  "vendor_tax_id": string | null,
  "invoice_number": string | null,
  "po_number": string | null,
  "invoice_date": string | null, // ISO YYYY-MM-DD
  "due_date": string | null,     // ISO YYYY-MM-DD
  "currency": string,            // 3-letter code e.g. INR, GBP, USD, EUR
  "subtotal": number | null,
  "tax_amount": number | null,
  "total_amount": number | null,
  "line_items": [
    {
      "description": string,
      "quantity": number | null,
      "unit_price": number | null,
      "line_total": number | null,
      "confidence": "high" | "medium" | "low"
    }
  ],
  "field_confidence": {
    "vendor_name": { "level": "high" | "medium" | "low", "note": string },
    "invoice_number": { "level": "high" | "medium" | "low", "note": string },
    "po_number": { "level": "high" | "medium" | "low", "note": string },
    "invoice_date": { "level": "high" | "medium" | "low", "note": string },
    "due_date": { "level": "high" | "medium" | "low", "note": string },
    "subtotal": { "level": "high" | "medium" | "low", "note": string },
    "tax_amount": { "level": "high" | "medium" | "low", "note": string },
    "total_amount": { "level": "high" | "medium" | "low", "note": string }
  },
  "raw_text_summary": string
}

Rules:
- Never guess or invent missing fields: return null and mark confidence "low" with a clear note.
- If text is blurry, smudged, ambiguous (e.g. UK DD/MM/YYYY vs US MM/DD/YYYY, or O vs 0), mark confidence "medium" or "low" and explain why in "note".
- Extract numbers as plain floats (no currency symbols or commas).
- Preserve negative amounts on credit notes as negative numbers.`;

function normalizeDateString(raw) {
  if (!raw || typeof raw !== 'string') return { iso: null, confidence: 'low', note: 'Missing date' };
  const cleaned = raw.trim().replace(/[.,]/g, ' ').replace(/\s+/g, ' ');

  // Already ISO YYYY-MM-DD or YYYY/MM/DD
  const isoMatch = cleaned.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
    return { iso, confidence: 'high', note: '' };
  }

  // DD/MM/YYYY or DD-MM-YYYY or MM/DD/YYYY
  const slashMatch = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})$/);
  if (slashMatch) {
    let [, p1, p2, y] = slashMatch;
    if (y.length === 2) y = `20${y}`;
    const n1 = Number(p1);
    const n2 = Number(p2);

    // Council assumption: UK DD/MM/YYYY unless second number > 12
    let day = n1;
    let month = n2;
    let confidence = 'high';
    let note = '';

    if (n2 > 12 && n1 <= 12) {
      // Unambiguously MM/DD/YYYY
      month = n1;
      day = n2;
      confidence = 'medium';
      note = 'Interpreted as MM/DD/YYYY because second component > 12.';
    } else if (n1 <= 12 && n2 <= 12 && n1 !== n2) {
      confidence = 'medium';
      note = 'Assumed DD/MM/YYYY (ambiguous with MM/DD/YYYY).';
    }

    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const iso = `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      return { iso, confidence, note };
    }
    return { iso: null, confidence: 'low', note: `Invalid calendar date "${raw}"` };
  }

  // Named months e.g. 14 Nov 2026 or Nov 14 2026
  const months = {
    jan: '01', january: '01', feb: '02', february: '02', mar: '03', march: '03',
    apr: '04', april: '04', may: '05', jun: '06', june: '06', jul: '07', july: '07',
    aug: '08', august: '08', sep: '09', sept: '09', september: '09',
    oct: '10', october: '10', nov: '11', november: '11', dec: '12', december: '12',
  };

  const dmyText = cleaned.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (dmyText) {
    const m = months[dmyText[2].toLowerCase()];
    if (m) {
      return {
        iso: `${dmyText[3]}-${m}-${dmyText[1].padStart(2, '0')}`,
        confidence: 'high',
        note: '',
      };
    }
  }

  const mdyText = cleaned.match(/^([A-Za-z]+)\s+(\d{1,2})\s+(\d{4})$/);
  if (mdyText) {
    const m = months[mdyText[1].toLowerCase()];
    if (m) {
      return {
        iso: `${mdyText[3]}-${m}-${mdyText[2].padStart(2, '0')}`,
        confidence: 'high',
        note: '',
      };
    }
  }

  return { iso: null, confidence: 'low', note: `Unrecognized date format "${raw}"` };
}

function parseMoney(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null;
  const cleaned = String(raw).replace(/(?:Rs\.?|INR|GBP|USD|EUR|[₹£$€,\s])/gi, '');
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function detectCurrency(text) {
  if (/₹|\bINR\b|\bRs\.?\s*\d/i.test(text)) return 'INR';
  if (/£|\bGBP\b/i.test(text)) return 'GBP';
  if (/€|\bEUR\b/i.test(text)) return 'EUR';
  if (/\$|\bUSD\b/i.test(text)) return 'USD';
  return 'INR';
}

function extractWithLocalHeuristics(text, fileName) {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const currency = detectCurrency(text);
  const fieldConfidence = {};

  // Vendor name: explicit label or first non-generic header line
  let vendorName = null;
  const vendorLabelMatch = text.match(/(?:Supplier|Vendor|From|Billed\s*By|Company)\s*[:\-]\s*(.+)/i);
  if (vendorLabelMatch) {
    vendorName = vendorLabelMatch[1].trim();
    fieldConfidence.vendor_name = { level: 'high', note: 'Matched explicit vendor label.' };
  } else {
    const candidate = lines.find(
      (l) =>
        !/^(tax\s*)?invoice\b/i.test(l) &&
        !/^(reminder|copy|duplicate|scan\s*quality|credit\s*(note|adjustment)|page|date|bill\s*to|ship\s*to|remit\s*to|council|accounts)/i.test(l) &&
        l.length >= 3 &&
        l.length <= 80
    );
    if (candidate) {
      vendorName = candidate.replace(/\s+(?:TAX\s+)?INVOICE\s*$/i, '').trim();
      fieldConfidence.vendor_name = {
        level: 'medium',
        note: 'Inferred from document header (no explicit "Vendor:" label).',
      };
    } else {
      fieldConfidence.vendor_name = { level: 'low', note: 'Could not locate supplier name.' };
    }
  }

  // Vendor tax / VAT ID
  const vatMatch = text.match(/(?:VAT(?:\s*Reg)?(?:\s*No\.?)?|Tax\s*ID|GST)\s*[:#\-]?\s*([A-Z0-9\- ]{6,20})/i);
  const vendorTaxId = vatMatch ? vatMatch[1].trim() : null;

  // Invoice number
  let invoiceNumber = null;
  const invMatch = text.match(/(?:Invoice\s*(?:Number|No\.?|#)|Inv\s*(?:No\.?|#)|Credit\s*Note\s*(?:No\.?|#))\s*[:\-]?\s*([A-Z0-9\-\/]{2,30})/i);
  if (invMatch && !/^(date|due|total|to|from|po)$/i.test(invMatch[1])) {
    invoiceNumber = invMatch[1].trim();
    const hasOcrNoise = /[Il|][0-9]{2,}|[0-9]+[O][0-9]+/.test(invoiceNumber) || /\?/.test(invoiceNumber);
    fieldConfidence.invoice_number = hasOcrNoise
      ? { level: 'low', note: 'Possible OCR character ambiguity (O/0 or I/1/?) in invoice number.' }
      : { level: 'high', note: 'Matched invoice number label.' };
  } else {
    fieldConfidence.invoice_number = { level: 'low', note: 'Invoice number not found in text.' };
  }

  // PO number
  let poNumber = null;
  const poMatch = text.match(/(?:Purchase\s*Order|P\.?O\.?\s*(?:Number|No\.?|#)?)\s*[:\-]?\s*([A-Z0-9\-\/]{3,25})/i);
  if (poMatch && !/^(none|n\/a|missing|tbd)$/i.test(poMatch[1])) {
    poNumber = poMatch[1].trim();
    fieldConfidence.po_number = { level: 'high', note: 'Matched PO reference.' };
  } else {
    fieldConfidence.po_number = { level: 'low', note: 'No PO number found.' };
  }

  // Invoice date
  let invoiceDate = null;
  const invDateMatch = text.match(/(?:Invoice\s*Date|Date\s*Issued|Issue\s*Date|Date)\s*[:\-][ \t]*([A-Za-z0-9\/\-, \t]{6,28})/i);
  if (invDateMatch) {
    const parsed = normalizeDateString(invDateMatch[1].split(/[ \t]{2,}|\t/)[0]);
    invoiceDate = parsed.iso;
    fieldConfidence.invoice_date = { level: parsed.confidence, note: parsed.note || 'Matched invoice date.' };
  } else {
    fieldConfidence.invoice_date = { level: 'low', note: 'Invoice date not found.' };
  }

  // Due date
  let dueDate = null;
  const dueDateMatch = text.match(/(?:Due\s*Date|Payment\s*Due)\s*[:\-][ \t]*([A-Za-z0-9\/\-, \t]{6,28})/i);
  if (dueDateMatch) {
    const parsed = normalizeDateString(dueDateMatch[1].split(/[ \t]{2,}|\t/)[0]);
    dueDate = parsed.iso;
    fieldConfidence.due_date = { level: parsed.confidence, note: parsed.note || 'Matched due date.' };
  } else {
    fieldConfidence.due_date = { level: 'medium', note: 'Due date not explicitly stated.' };
  }

  // Totals: Subtotal, Tax/VAT/GST, Total
  const subtotalMatch = text.match(/(?:Sub\s*-?\s*total|Net\s*Total|Net\s*Amount|Taxable\s*Value)\s*[:\-]?\s*([\-]?(?:Rs\.?\s*|[₹£$€])?\s*[0-9,]+\.[0-9]{2})/i);
  const subtotal = subtotalMatch ? parseMoney(subtotalMatch[1]) : null;
  fieldConfidence.subtotal = subtotal !== null
    ? { level: 'high', note: 'Matched subtotal line.' }
    : { level: 'medium', note: 'Subtotal not explicitly labelled.' };

  const taxMatch = text.match(/(?:VAT(?:\s*\(\d+%?\))?|Tax(?:\s*\(\d+%?\))?|GST(?:\s*\(\d+%?\))?)\s*[:\-]?\s*([\-]?(?:Rs\.?\s*|[₹£$€])?\s*[0-9,]+\.[0-9]{2})/i);
  const taxAmount = taxMatch ? parseMoney(taxMatch[1]) : null;
  fieldConfidence.tax_amount = taxAmount !== null
    ? { level: 'high', note: 'Matched tax/VAT/GST line.' }
    : { level: 'medium', note: 'Tax/VAT/GST amount not explicitly labelled.' };

  // Prefer "Total Due" / "Grand Total" / "Balance Due" / "Invoice Total" / standalone "Total:"
  const totalRegexes = [
    /(?:Grand\s*Total|Invoice\s*Total|Total\s*Due|Amount\s*Due|Balance\s*Due|Total\s*Payable)\s*[:\-]?\s*([\-]?(?:Rs\.?\s*|[₹£$€])?\s*[0-9,]+\.[0-9]{2})/i,
    /^Total\s*[:\-]?\s*([\-]?(?:Rs\.?\s*|[₹£$€])?\s*[0-9,]+\.[0-9]{2})/im,
  ];
  let totalAmount = null;
  for (const re of totalRegexes) {
    const m = text.match(re);
    if (m) {
      totalAmount = parseMoney(m[1]);
      break;
    }
  }
  fieldConfidence.total_amount = totalAmount !== null
    ? { level: 'high', note: 'Matched total amount line.' }
    : { level: 'low', note: 'Total amount could not be reliably extracted.' };

  // Line items parsing: supports pipe/tab/multi-space separated columns:
  // Description | Qty | Unit Price | Line Total
  // Also supports inline patterns like "12 x £45.00 = £540.00"
  const lineItems = [];
  for (const line of lines) {
    if (/^(description|item|qty|quantity|subtotal|sub-total|vat|tax|total|grand total|amount due|balance due|invoice|date|due|po\b)/i.test(line)) {
      continue;
    }

    // Pattern A: "Description | 10 | £45.00 | £450.00" or separated by 2+ spaces/tabs
    const cols = line.split(/\s*\|\s*|\t+|\s{2,}/).map((c) => c.trim()).filter(Boolean);
    if (cols.length >= 4) {
      const qty = Number(cols[cols.length - 3].replace(/[^0-9.\-]/g, ''));
      const unitPrice = parseMoney(cols[cols.length - 2]);
      const lineTotal = parseMoney(cols[cols.length - 1]);
      const desc = cols.slice(0, cols.length - 3).join(' ');
      if (desc && Number.isFinite(qty) && unitPrice !== null && lineTotal !== null) {
        const hasSmudge = /\?|\bOCR\b/i.test(line);
        lineItems.push({
          description: desc,
          quantity: qty,
          unit_price: unitPrice,
          line_total: lineTotal,
          confidence: hasSmudge ? 'low' : 'high',
        });
        continue;
      }
    }

    // Pattern B: "Road grit salt bags - 20 x 18.50 = 370.00" or "Consulting (4 hrs @ 120.00) 480.00"
    const inlineMatch = line.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*[x×@]\s*(?:Rs\.?\s*|[₹£$€])?([0-9,]+\.[0-9]{2})\s*(?:=|\s)\s*([\-]?(?:Rs\.?\s*|[₹£$€])?[0-9,]+\.[0-9]{2})$/i);
    if (inlineMatch) {
      lineItems.push({
        description: inlineMatch[1].replace(/[-–:\s]+$/, '').trim(),
        quantity: Number(inlineMatch[2]),
        unit_price: parseMoney(inlineMatch[3]),
        line_total: parseMoney(inlineMatch[4]),
        confidence: 'high',
      });
      continue;
    }

    // Pattern C: OCR table row with optional qty and currency-prefixed Unit Price + Line Total
    // e.g. "Storm Drain Clearance - High St 4 £285.00 £1,140.00" or "Road Patching 5 Rs. 1,200.00 Rs. 6,000.00"
    const ocrRowMatch = line.match(/^(.+?)\s+(?:(\d+(?:\.\d+)?)\s+)?((?:Rs\.?\s*|[₹£$€])\s*[0-9,]+\.[0-9]{2})\s+([\-]?(?:Rs\.?\s*|[₹£$€])\s*[0-9,]+\.[0-9]{2})$/i);
    if (ocrRowMatch) {
      const desc = ocrRowMatch[1].trim();
      const explicitQty = ocrRowMatch[2] ? Number(ocrRowMatch[2]) : null;
      const unitPrice = parseMoney(ocrRowMatch[3]);
      const lineTotal = parseMoney(ocrRowMatch[4]);
      if (desc && unitPrice !== null && lineTotal !== null) {
        let qty = explicitQty;
        let confLevel = 'high';
        if (qty === null && unitPrice !== 0) {
          const ratio = lineTotal / unitPrice;
          if (Math.abs(ratio - Math.round(ratio * 100) / 100) < 0.01) {
            qty = Math.round(ratio * 100) / 100;
            confLevel = 'medium';
          }
        }
        lineItems.push({
          description: desc,
          quantity: qty,
          unit_price: unitPrice,
          line_total: lineTotal,
          confidence: confLevel,
        });
      }
    }
  }

  // Flag messy scan hints if text explicitly contains common OCR degradation patterns
  if (/\[illegible\]|\?\?\?|scan\s*quality:\s*poor/i.test(text)) {
    if (fieldConfidence.total_amount.level === 'high') {
      fieldConfidence.total_amount = { level: 'medium', note: 'Document contains illegible/noisy OCR regions; verify figures.' };
    }
  }

  return {
    provider: text.trim() ? 'local-heuristic' : 'local-heuristic-empty',
    raw_text: text || `[No extractable text layer found in ${fileName}. Configure GEMINI_API_KEY for Vision OCR on scanned images.]`,
    extracted: {
      vendor_name: vendorName,
      vendor_tax_id: vendorTaxId,
      invoice_number: invoiceNumber,
      po_number: poNumber,
      invoice_date: invoiceDate,
      due_date: dueDate,
      currency,
      subtotal,
      tax_amount: taxAmount,
      total_amount: totalAmount,
      line_items: lineItems,
      field_confidence: fieldConfidence,
    },
  };
}

function sanitizeAiPayload(rawJson) {
  return {
    vendor_name: rawJson.vendor_name || null,
    vendor_tax_id: rawJson.vendor_tax_id || null,
    invoice_number: rawJson.invoice_number || null,
    po_number: rawJson.po_number || null,
    invoice_date: rawJson.invoice_date || null,
    due_date: rawJson.due_date || null,
    currency: rawJson.currency || 'INR',
    subtotal: parseMoney(rawJson.subtotal),
    tax_amount: parseMoney(rawJson.tax_amount),
    total_amount: parseMoney(rawJson.total_amount),
    line_items: Array.isArray(rawJson.line_items)
      ? rawJson.line_items.map((item) => ({
          description: item.description || '',
          quantity: item.quantity !== null && item.quantity !== undefined ? Number(item.quantity) : null,
          unit_price: parseMoney(item.unit_price),
          line_total: parseMoney(item.line_total),
          confidence: ['high', 'medium', 'low'].includes(item.confidence) ? item.confidence : 'medium',
        }))
      : [],
    field_confidence: rawJson.field_confidence || {},
  };
}

async function extractWithGemini({ buffer, mimeType, textFallback, apiKey, model }) {
  const parts = [{ text: EXTRACTION_PROMPT }];
  if (mimeType === 'application/pdf' || mimeType.startsWith('image/')) {
    parts.push({
      inlineData: {
        mimeType,
        data: buffer.toString('base64'),
      },
    });
  } else {
    parts.push({ text: `INVOICE TEXT:\n${textFallback}` });
  }

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const content = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!content) {
    throw new Error('Gemini returned an empty extraction response.');
  }

  const parsed = JSON.parse(content);
  return {
    provider: `gemini (${model})`,
    raw_text: parsed.raw_text_summary || textFallback || '[Extracted visually via Gemini multimodal]',
    extracted: sanitizeAiPayload(parsed),
  };
}

async function extractWithOpenAI({ buffer, mimeType, textFallback, apiKey, model }) {
  const userContent = [{ type: 'text', text: EXTRACTION_PROMPT }];

  if (mimeType.startsWith('image/')) {
    userContent.push({
      type: 'image_url',
      image_url: { url: `data:${mimeType};base64,${buffer.toString('base64')}` },
    });
  } else {
    userContent.push({ type: 'text', text: `INVOICE TEXT:\n${textFallback}` });
  }

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: 'json_object' },
      messages: [{ role: 'user', content: userContent }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`OpenAI API error (${res.status}): ${errText.slice(0, 300)}`);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('OpenAI returned an empty extraction response.');
  }

  const parsed = JSON.parse(content);
  return {
    provider: `openai (${model})`,
    raw_text: parsed.raw_text_summary || textFallback || '[Extracted via OpenAI]',
    extracted: sanitizeAiPayload(parsed),
  };
}

async function ocrImageWithTesseract(buffer) {
  fs.mkdirSync(TESS_CACHE_DIR, { recursive: true });
  let worker = null;

  const runOcr = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Local OCR timed out (language model download requires internet on first run).'));
    }, 30000);

    createWorker('eng', 1, {
      cachePath: TESS_CACHE_DIR,
      errorHandler: (err) => {
        clearTimeout(timer);
        reject(new Error(typeof err === 'string' ? err : err?.message || 'OCR worker error'));
      },
    })
      .then(async (w) => {
        worker = w;
        const {
          data: { text, confidence },
        } = await w.recognize(buffer);
        clearTimeout(timer);
        resolve({ text: text || '', confidence: Number(confidence || 0) });
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });

  try {
    return await runOcr;
  } finally {
    if (worker) {
      await worker.terminate().catch(() => {});
    }
  }
}

async function extractInvoice({ buffer, originalName, mimeType, overrideGeminiKey, overrideOpenAiKey }) {
  let rawText = '';
  let ocrConfidence = null;

  if (mimeType === 'application/pdf') {
    try {
      // Copy into a 0-offset Uint8Array so pdf-parse's pdf.js does not misread pooled Buffer slabs
      const pdfData = await pdfParse(new Uint8Array(buffer));
      rawText = pdfData.text || '';
    } catch {
      rawText = '';
    }
  } else if (mimeType.startsWith('text/') || /\.(txt|csv|md)$/i.test(originalName)) {
    rawText = buffer.toString('utf8');
  }

  const geminiKey = (overrideGeminiKey || process.env.GEMINI_API_KEY || '').trim();
  const openaiKey = (overrideOpenAiKey || process.env.OPENAI_API_KEY || '').trim();
  const geminiModel = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const openaiModel = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  if (geminiKey) {
    try {
      return await extractWithGemini({
        buffer,
        mimeType,
        textFallback: rawText,
        apiKey: geminiKey,
        model: geminiModel,
      });
    } catch (err) {
      const fallback = extractWithLocalHeuristics(rawText, originalName);
      fallback.provider = `local-fallback (Gemini error: ${err.message.slice(0, 80)})`;
      return fallback;
    }
  }

  if (openaiKey) {
    try {
      return await extractWithOpenAI({
        buffer,
        mimeType,
        textFallback: rawText,
        apiKey: openaiKey,
        model: openaiModel,
      });
    } catch (err) {
      const fallback = extractWithLocalHeuristics(rawText, originalName);
      fallback.provider = `local-fallback (OpenAI error: ${err.message.slice(0, 80)})`;
      return fallback;
    }
  }

  if (mimeType.startsWith('image/')) {
    try {
      const ocr = await ocrImageWithTesseract(buffer);
      rawText = ocr.text;
      ocrConfidence = ocr.confidence;
    } catch (err) {
      rawText = '';
      const emptyLocal = extractWithLocalHeuristics('', originalName);
      emptyLocal.provider = `local-ocr-error (${err.message.slice(0, 70)})`;
      return emptyLocal;
    }
  }

  const localResult = extractWithLocalHeuristics(rawText, originalName);
  if (mimeType === 'application/pdf' && rawText.trim()) {
    localResult.provider = 'local-pdf-parser';
  } else if (mimeType.startsWith('image/')) {
    localResult.provider = `local-tesseract-ocr (${Math.round(ocrConfidence || 0)}% conf.)`;
    if (ocrConfidence !== null && ocrConfidence < 85) {
      localResult.extracted.field_confidence.total_amount = {
        level: 'medium',
        note: `Overall OCR confidence was ${Math.round(ocrConfidence)}%; verify scanned figures.`,
      };
    }
  }
  return localResult;
}

module.exports = {
  extractInvoice,
  extractWithLocalHeuristics,
  normalizeDateString,
  parseMoney,
};
