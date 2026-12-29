/** Which single kind of dress this is. Category decides; the name is only used when the category says nothing. */
const KINDS: [string, RegExp][] = [
  ['SHERWANI', /SH[EA]RWANI|KULLA/],
  ['MAXI', /MAXI/],
  ['MEHNDI', /MEHNDI|MAYON|GHARARA|SHARARA/],
  ['LEHENGA', /LEH[AE]?NG/],
  ['SUITS', /SUIT|PARTY ?WEAR|FORMAL|GOWN/],
];

export function dressKind(p: { category?: string; subcategory?: string; name?: string }): string {
  for (const text of [p.category, p.subcategory, p.name]) {
    const found = KINDS.find(([, pattern]) => pattern.test((text || '').toUpperCase()));
    if (found) return found[0];
  }
  return '';
}

interface Hire {
  productId?: string;
  items?: { productId?: string }[];
  status: string;
  rentalStartDate?: string;
  deliveryDate?: string;
  expectedReturnDate?: string;
}

const nextDay = (date: string) => new Date(Date.parse(date + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10);

/** '' when free today, a date when it becomes free, 'ask' when it is late coming back. */
export function availableFrom(dressId: string, bookings: Hire[], today = new Date().toLocaleDateString('en-CA')): string {
  const open = bookings
    .filter((b) => (b.productId === dressId || b.items?.some((i) => i.productId === dressId)) && !/cancel|returned|complete|closed/i.test(b.status))
    .map((b) => ({ start: b.deliveryDate || b.rentalStartDate || '', end: b.expectedReturnDate || '', out: /out|rented|handed|overdue/i.test(b.status) }))
    .filter((b) => b.start && b.end)
    .sort((a, b) => a.start.localeCompare(b.start));
  if (open.some((b) => b.out && b.end < today)) return 'ask';
  let free = today;
  for (const b of open) {
    if (b.start <= free && b.end >= free) free = nextDay(b.end);
  }
  return free === today ? '' : free;
}
