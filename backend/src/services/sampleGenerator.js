const fs = require('node:fs');
const path = require('node:path');
const PDFDocument = require('pdfkit');

const SAMPLES_DIR = path.resolve(__dirname, '../../../sample-invoices');

function createPdfFile(filePath, lines) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 50, size: 'A4' });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    doc.font('Courier').fontSize(11);
    for (const line of lines) {
      if (line.startsWith('# ')) {
        doc.font('Courier-Bold').fontSize(15).text(line.slice(2));
        doc.moveDown(0.4);
        doc.font('Courier').fontSize(10.5);
      } else if (line === '---') {
        doc.moveDown(0.3);
        doc.text('----------------------------------------------------------------');
        doc.moveDown(0.3);
      } else {
        doc.text(line);
      }
    }

    doc.end();
    stream.on('finish', () => resolve(filePath));
    stream.on('error', reject);
  });
}

async function generateSamples() {
  fs.mkdirSync(SAMPLES_DIR, { recursive: true });

  // 1. Clean digital supplier invoice PDF (should pass as SAFE_TO_APPROVE)
  await createPdfFile(path.join(SAMPLES_DIR, '01-clean-oakwood-highways.pdf'), [
    '# TAX INVOICE',
    'Vendor: Oakwood Highways & Gritting Ltd',
    'VAT Reg No: GB 482910442',
    'Invoice Number: INV-2026-0412',
    'Purchase Order: PO-CC-8821',
    'Invoice Date: 2026-12-01',
    'Due Date: 2026-12-31',
    'Bill To: Meadowbrook City Council - Accounts Payable',
    '---',
    'Description                        Qty     Unit Price     Line Total',
    'Rock Salt Bulk Tonne Bags          10      £145.00        £1450.00',
    'Emergency Gritter Callout          2       £320.00        £640.00',
    'Reflective Road Cones (Set of 20)  4       £85.00         £340.00',
    '---',
    'Subtotal: £2,430.00',
    'VAT (20%): £486.00',
    'Grand Total: £2,916.00',
  ]);

  // 2. Duplicate of invoice #01 with slightly different filename / formatting (should trigger BLOCKED duplicate!)
  await createPdfFile(path.join(SAMPLES_DIR, '02-duplicate-oakwood-resubmission.pdf'), [
    '# REMINDER / COPY TAX INVOICE',
    'Vendor: Oakwood Highways & Gritting Limited',
    'VAT Reg No: GB 482910442',
    'Invoice Number: INV-2026-0412',
    'Purchase Order: PO-CC-8821',
    'Invoice Date: 2026-12-01',
    'Due Date: 2026-12-31',
    '---',
    'Rock Salt Bulk Tonne Bags          10      £145.00        £1450.00',
    'Emergency Gritter Callout          2       £320.00        £640.00',
    'Reflective Road Cones (Set of 20)  4       £85.00         £340.00',
    '---',
    'Subtotal: £2,430.00',
    'VAT (20%): £486.00',
    'Grand Total: £2,916.00',
  ]);

  // 3. Arithmetic mismatch invoice PDF (line items sum to 1120, subtotal says 1220 -> BLOCKED)
  await createPdfFile(path.join(SAMPLES_DIR, '03-math-error-civic-print.pdf'), [
    '# INVOICE',
    'Vendor: Civic Print & Signage Co',
    'VAT Reg No: GB 910332190',
    'Invoice Number: CP-9084',
    'Purchase Order: PO-CC-9104',
    'Invoice Date: 2026-12-03',
    'Due Date: 2027-01-02',
    '---',
    'Public Consultation Leaflets (5k)  2       £380.00        £760.00',
    'Weatherproof Noticeboard Posters   12      £30.00         £360.00',
    '---',
    'Subtotal: £1,220.00',
    'VAT (20%): £244.00',
    'Total Due: £1,464.00',
  ]);

  // 4. Messy OCR-degraded scan text invoice (missing PO, ambiguous date 04/05/2026, OCR O/0 noise -> NEEDS_HUMAN_LOOK)
  fs.writeFileSync(
    path.join(SAMPLES_DIR, '04-messy-ocr-scan-waste-services.txt'),
`SCAN QUALITY: POOR (Skewed thermal print)
Thames Valley Waste & Recycling Ltd
Tax ID: GB77320911
Inv No: TVW-2026-0O71
Invoice Date: 04/05/2026
Due Date: 03/06/2026
PO: N/A

Skip Hire 8yd (Park Depot) | 3 | £210.00 | £630.00
Green Waste Disposal Tonnage | 4.5 | £68.00 | £306.00
[illegible] surcharge ??? | 1 | £45.00 | £45.00

Subtotal: £981.00
VAT (20%): £196.20
Amount Due: £1,177.20
`,
    'utf8'
  );

  // 5. High-value invoice exceeding £5,000 dual-approval threshold + stale date (> 90 days) -> NEEDS_HUMAN_LOOK
  await createPdfFile(path.join(SAMPLES_DIR, '05-high-value-roof-repairs.pdf'), [
    '# COMMERCIAL INVOICE',
    'Vendor: Northgate Structural Roofing Ltd',
    'VAT Reg No: GB 551029381',
    'Invoice Number: NSR-4410',
    'Purchase Order: PO-CC-7705',
    'Invoice Date: 2026-07-10',
    'Due Date: 2026-08-09',
    '---',
    'Town Hall Annex Slate Roof Strip   1       £4200.00       £4200.00',
    'Lead Flashing & Ridge Repointing   1       £2150.00       £2150.00',
    '---',
    'Subtotal: £6,350.00',
    'VAT (20%): £1,270.00',
    'Total Due: £7,620.00',
  ]);

  // 6. Missing Invoice Number + Credit Note style negative adjustment -> BLOCKED
  await createPdfFile(path.join(SAMPLES_DIR, '06-missing-number-credit-note.pdf'), [
    '# CREDIT ADJUSTMENT MEMO',
    'Vendor: Metro Fleet Maintenance Ltd',
    'Purchase Order: PO-CC-8400',
    'Invoice Date: 2026-12-10',
    '---',
    'Returned Brake Pad Kit             2       -£95.00        -£190.00',
    '---',
    'Subtotal: -£190.00',
    'VAT (20%): -£38.00',
    'Total Due: -£228.00',
  ]);

  // 8. Indian Rupee (INR / Rs.) GST Municipal Invoice -> SAFE_TO_APPROVE
  await createPdfFile(path.join(SAMPLES_DIR, '08-indian-rupee-gst-invoice.pdf'), [
    '# GST TAX INVOICE (INR)',
    'Vendor: Deccan Civic Infra Pvt Ltd',
    'VAT Reg No: 36AABCD1234E1Z5',
    'Invoice Number: DCI-2026-0891',
    'Purchase Order: PO-MC-4412',
    'Invoice Date: 2026-12-12',
    'Due Date: 2027-01-11',
    '---',
    'LED Streetlight Fixture 90W        4       Rs. 850.00     Rs. 3400.00',
    'Pole Mounting Bracket Kit          4       Rs. 150.00     Rs. 600.00',
    '---',
    'Subtotal: Rs. 4,000.00',
    'GST (18%): Rs. 720.00',
    'Grand Total: Rs. 4,720.00',
  ]);

  return fs.readdirSync(SAMPLES_DIR).sort();
}

if (require.main === module) {
  generateSamples()
    .then((files) => {
      console.log('Generated sample invoices:', files);
    })
    .catch((err) => {
      console.error('Failed to generate samples:', err);
      process.exit(1);
    });
}

module.exports = { generateSamples, SAMPLES_DIR };
