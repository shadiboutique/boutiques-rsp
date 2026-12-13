import type { NewProductInput } from '../types';

/** Minimal RFC-4180 CSV parser (quotes, escaped quotes, CRLF, BOM). */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQuotes = false;
      } else cell += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

const num = (v: string | undefined): number => {
  const n = parseFloat((v || '').replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

export interface InventoryImportResult {
  items: NewProductInput[];
  errors: string[];
  lowRentalCount: number;
}

/**
 * Converts an inventory CSV (code, name, brand, section, category, subcategory, size, color,
 * rental_price, security_deposit, turn_buffer_days, purchase_price, sale_price, stock_quantity,
 * size_quantities) into new products. Nothing is written here.
 */
export function parseInventoryCsv(text: string): InventoryImportResult {
  const rows = parseCsv(text);
  const errors: string[] = [];
  if (rows.length < 2) return { items: [], errors: ['The file has no data rows.'], lowRentalCount: 0 };
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => header.indexOf(name);
  if (col('code') < 0 || col('name') < 0) {
    return { items: [], errors: ['This does not look like an inventory file (needs "code" and "name" columns).'], lowRentalCount: 0 };
  }
  const get = (r: string[], name: string) => (col(name) >= 0 ? (r[col(name)] || '').trim() : '');

  const items: NewProductInput[] = [];
  let lowRentalCount = 0;
  rows.slice(1).forEach((r, idx) => {
    const code = get(r, 'code');
    const name = get(r, 'name');
    if (!code || !name) {
      errors.push(`Row ${idx + 2}: skipped (missing code or name).`);
      return;
    }
    let sizeParts: { size_label?: string; quantity?: number }[] = [];
    try {
      const parsed = JSON.parse(get(r, 'size_quantities') || '[]');
      if (Array.isArray(parsed)) sizeParts = parsed;
    } catch {
      /* ignore bad JSON, fall back to the plain size column */
    }
    const labels = Array.from(new Set(sizeParts.map((s) => (s.size_label || '').trim()).filter(Boolean)));
    const sizeSum = sizeParts.reduce((a, s) => a + (Number(s.quantity) || 0), 0);
    const stock = Math.max(0, Math.round(num(get(r, 'stock_quantity')) || sizeSum));
    const rental = num(get(r, 'rental_price'));
    const sale = num(get(r, 'sale_price'));
    if (rental > 0 && rental <= 1) lowRentalCount++;

    const noteParts: string[] = [];
    if (sizeParts.length > 0) {
      noteParts.push(
        'Stock by size: ' +
          sizeParts
            .filter((s) => s.size_label)
            .map((s) => `${s.size_label} x${s.quantity ?? 0}`)
            .join(', ')
      );
    }
    if (num(get(r, 'security_deposit')) > 0) noteParts.push(`Security deposit: ${num(get(r, 'security_deposit'))}`);
    if (num(get(r, 'turn_buffer_days')) > 0) noteParts.push(`Turn buffer days: ${num(get(r, 'turn_buffer_days'))}`);

    items.push({
      sku: code,
      name,
      brand: get(r, 'brand') || undefined,
      section: get(r, 'section') || undefined,
      category: get(r, 'category') || get(r, 'section') || 'Uncategorized',
      subcategory: get(r, 'subcategory'),
      fabric: '',
      color: get(r, 'color'),
      size: labels.length > 0 ? labels.join(', ') : get(r, 'size'),
      description: '',
      purchasePrice: num(get(r, 'purchase_price')),
      defaultRentalPrice: rental,
      defaultSellingPrice: sale,
      availableQuantity: stock,
      condition: 'Pristine / New',
      status: 'available',
      availableFor: sale > 0 && rental > 0 ? 'both' : sale > 0 ? 'sale_only' : 'rental_only',
      images: [],
      notes: noteParts.join(' | ') || undefined,
    });
  });
  return { items, errors, lowRentalCount };
}
