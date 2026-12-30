export interface SchemeLine { productId: string; name: string; price: number; rate: number; amount: number }
export interface Scheme { worker: string; lines: SchemeLine[] }

/** Splits the agreed price across the dresses and fixes each dress's percentage at the time of the order. */
export function buildScheme(
  worker: string | undefined,
  parts: { productId: string; quantity?: number }[],
  agreedPrice: number,
  products: any[],
  settings: any,
  kind: 'rent' | 'sale'
): Scheme | undefined {
  const name = (worker || '').trim().replace(/\s+/g, ' ');
  if (!name || parts.length === 0) return undefined;
  const found = parts.map((part) => products.find((p) => p.id === part.productId));
  const weights = found.map(
    (p, i) => ((kind === 'rent' ? p?.defaultRentalPrice : p?.defaultSellingPrice) || 1) * (parts[i].quantity || 1)
  );
  const sum = weights.reduce((a, b) => a + b, 0);
  return {
    worker: name,
    lines: parts.map((part, i) => {
      const price = Math.round((Math.max(0, agreedPrice) * weights[i]) / sum);
      const rate = Number(settings.schemeRates?.[part.productId] ?? settings.schemeRate ?? 1);
      return { productId: part.productId, name: found[i]?.name || 'Dress', price, rate, amount: Math.round(price * rate) / 100 };
    }),
  };
}
