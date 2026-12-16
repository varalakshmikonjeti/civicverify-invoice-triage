import { useId, useState } from 'react';
import { UploadCloud, FileText } from 'lucide-react';

export function UploadPanel({ samples, onUploadFile, onRunSample, busy }) {
  const fileInputId = useId();
  const [dragging, setDragging] = useState(false);

  const handleFiles = (fileList) => {
    const file = fileList?.[0];
    if (file) onUploadFile(file);
  };

  return (
    <section className="upload-box" aria-label="Invoice upload">
      <div
        className={`dropzone${dragging ? ' dragging' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
      >
        <UploadCloud size={26} aria-hidden="true" />
        <div>
          <label htmlFor={fileInputId} style={{ fontWeight: 700, fontSize: '0.88rem', display: 'block', marginTop: '0.25rem' }}>
            Upload Supplier Invoice (PDF, PNG, JPG, TXT)
          </label>
          <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
            Drag and drop a file here, or choose from your computer
          </span>
        </div>
        <input
          id={fileInputId}
          name="invoice"
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
          disabled={busy}
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
      </div>

      {samples.length > 0 && (
        <div className="samples-row">
          <span className="samples-label">Test with Council Verification Samples:</span>
          <div className="sample-chips">
            {samples.map((filename) => (
              <button
                key={filename}
                type="button"
                className="chip-btn"
                disabled={busy}
                onClick={() => onRunSample(filename)}
                title={`Run verification test with ${filename}`}
              >
                <FileText size={12} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 4 }} />
                {filename.replace(/\.(pdf|txt)$/i, '')}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
