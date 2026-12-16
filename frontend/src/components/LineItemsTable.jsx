import { useId } from 'react';
import { Plus, Trash2 } from 'lucide-react';

export function LineItemsTable({ items, onChange }) {
  const captionId = useId();

  const updateItem = (idx, key, value) => {
    const next = items.map((item, i) => {
      if (i !== idx) return item;
      return { ...item, [key]: value };
    });
    onChange(next);
  };

  const addRow = () => {
    onChange([
      ...items,
      { description: '', quantity: 1, unit_price: 0, line_total: 0, confidence: 'high' },
    ]);
  };

  const removeRow = (idx) => {
    onChange(items.filter((_, i) => i !== idx));
  };

  return (
    <div>
      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="table-wrapper"
      >
        <table className="line-table">
          <caption id={captionId}>Extracted Line Items ({items.length})</caption>
          <thead>
            <tr>
              <th scope="col">Description</th>
              <th scope="col">Qty</th>
              <th scope="col">Unit Price</th>
              <th scope="col">Line Total</th>
              <th scope="col">Conf.</th>
              <th scope="col">Remove</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '1rem' }}>
                  No line items extracted. Click &ldquo;Add Line Item&rdquo; if you need to key them in manually.
                </td>
              </tr>
            ) : (
              items.map((item, idx) => (
                <tr key={idx}>
                  <th scope="row">
                    <input
                      type="text"
                      className="input"
                      aria-label={`Line ${idx + 1} description`}
                      value={item.description || ''}
                      onChange={(e) => updateItem(idx, 'description', e.target.value)}
                    />
                  </th>
                  <td>
                    <input
                      type="number"
                      step="any"
                      className="input tabular"
                      style={{ minWidth: 68 }}
                      aria-label={`Line ${idx + 1} quantity`}
                      value={item.quantity ?? ''}
                      onChange={(e) => updateItem(idx, 'quantity', e.target.value === '' ? null : Number(e.target.value))}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.01"
                      className="input tabular"
                      style={{ minWidth: 88 }}
                      aria-label={`Line ${idx + 1} unit price`}
                      value={item.unit_price ?? ''}
                      onChange={(e) => updateItem(idx, 'unit_price', e.target.value === '' ? null : Number(e.target.value))}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.01"
                      className="input tabular"
                      style={{ minWidth: 92 }}
                      aria-label={`Line ${idx + 1} line total`}
                      value={item.line_total ?? ''}
                      onChange={(e) => updateItem(idx, 'line_total', e.target.value === '' ? null : Number(e.target.value))}
                    />
                  </td>
                  <td>
                    <span className={`conf-pill conf-${item.confidence || 'high'}`}>
                      {item.confidence || 'high'}
                    </span>
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      aria-label={`Remove line item ${idx + 1}`}
                      onClick={() => removeRow(idx)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <button type="button" className="btn btn-secondary btn-sm" onClick={addRow}>
        <Plus size={14} aria-hidden="true" />
        Add Line Item
      </button>
    </div>
  );
}
