// Date, ID, Sequence & CSV Utilities standardized on Asia/Karachi (PKT)

let idSequenceCounter = 0;

/**
 * Returns YYYY-MM-DD in Asia/Karachi timezone (PKT, UTC+5).
 * Prevents UTC midnight rollover bugs between 00:00 and 04:59 PKT.
 */
export function getKarachiDateString(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Karachi',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);

    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to UTC+5 offset arithmetic
  }
  const shifted = new Date(date.getTime() + 5 * 60 * 60 * 1000);
  return shifted.toISOString().split('T')[0];
}

/**
 * Pure calendar day arithmetic on YYYY-MM-DD strings without local/UTC drift.
 */
export function addDaysToDateStr(dateStr: string, deltaDays: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec((dateStr || '').trim());
  if (!match) {
    const base = getKarachiDateString();
    return addDaysToDateStr(base, deltaDays);
  }
  const y = Number(match[1]);
  const m = Number(match[2]) - 1;
  const d = Number(match[3]);
  const utc = Date.UTC(y, m, d + deltaDays);
  return new Date(utc).toISOString().split('T')[0];
}

/**
 * Returns integer days difference (endStr - startStr). Positive means endStr is after startStr.
 */
export function diffDaysDateStr(startStr: string, endStr: string): number {
  const s = /^(\d{4})-(\d{2})-(\d{2})/.exec((startStr || '').trim());
  const e = /^(\d{4})-(\d{2})-(\d{2})/.exec((endStr || '').trim());
  if (!s || !e) return 0;
  const sUtc = Date.UTC(Number(s[1]), Number(s[2]) - 1, Number(s[3]));
  const eUtc = Date.UTC(Number(e[1]), Number(e[2]) - 1, Number(e[3]));
  return Math.round((eUtc - sUtc) / (1000 * 60 * 60 * 24));
}

/**
 * Generates collision-free IDs even when multiple items are created in the same millisecond.
 */
export function createUniqueId(prefix: string): string {
  idSequenceCounter = (idSequenceCounter + 1) % 10000;
  const rand = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${Date.now()}-${idSequenceCounter.toString(36)}-${rand}`;
}

/**
 * Generates the next sequential document number based on max existing numeric suffix,
 * preventing duplicates when earlier records are deleted.
 */
export function nextSequentialCode(
  existingCodes: (string | undefined)[],
  prefix: string,
  startAt = 101
): string {
  let maxNum = startAt - 1;
  for (const code of existingCodes) {
    if (!code || !code.startsWith(prefix)) continue;
    const tail = code.slice(prefix.length);
    const parsed = parseInt(tail, 10);
    if (!Number.isNaN(parsed) && parsed > maxNum) {
      maxNum = parsed;
    }
  }
  return `${prefix}${maxNum + 1}`;
}

/**
 * Escapes a single CSV cell per RFC 4180 (handles commas, quotes, and newlines).
 */
export function escapeCsvCell(val: unknown): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Downloads a 2D array as a UTF-8 BOM CSV spreadsheet cleanly.
 */
export function downloadCsvFile(filename: string, rows: unknown[][]): void {
  const csvBody = rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csvBody], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ============================================================
// REPORT PERIOD FILTERING (Daily, Weekly, Monthly, Quarterly, Yearly, Range, All)
// ============================================================
export type ReportPeriodMode =
  | 'all'
  | 'daily'
  | 'weekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly'
  | 'range';

export interface ReportPeriodState {
  mode: ReportPeriodMode;
  date: string;        // YYYY-MM-DD
  weekStart: string;   // YYYY-MM-DD (Monday of selected week)
  month: string;       // YYYY-MM
  quarter: number;     // 1 | 2 | 3 | 4
  quarterYear: string; // YYYY
  year: string;        // YYYY
  rangeStart: string;  // YYYY-MM-DD
  rangeEnd: string;    // YYYY-MM-DD
}

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

const FULL_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/**
 * Returns the Monday (YYYY-MM-DD) of the week containing `dateStr`.
 */
export function getWeekStartMonday(dateStr: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((dateStr || '').trim());
  const base = m ? dateStr.slice(0, 10) : getKarachiDateString();
  const [y, mo, d] = base.split('-').map(Number);
  const utc = new Date(Date.UTC(y, mo - 1, d));
  const dayOfWeek = utc.getUTCDay(); // 0=Sun, 1=Mon, ... 6=Sat
  const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  return addDaysToDateStr(base, offsetToMonday);
}

export function getQuarterFromMonth(month1To12: number): number {
  return Math.min(4, Math.max(1, Math.ceil(month1To12 / 3)));
}

export function createInitialReportPeriod(defaultMode: ReportPeriodMode = 'daily'): ReportPeriodState {
  const today = getKarachiDateString();
  const currentMonth = today.slice(0, 7);
  const currentYear = today.slice(0, 4);
  const currentMoNum = parseInt(today.slice(5, 7), 10) || 1;
  return {
    mode: defaultMode,
    date: today,
    weekStart: getWeekStartMonday(today),
    month: currentMonth,
    quarter: getQuarterFromMonth(currentMoNum),
    quarterYear: currentYear,
    year: currentYear,
    rangeStart: `${currentMonth}-01`,
    rangeEnd: today,
  };
}

export function formatShortCalendarDate(dateStr: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((dateStr || '').trim());
  if (!m) return dateStr;
  const mon = SHORT_MONTHS[Math.max(0, Number(m[2]) - 1)] || m[2];
  return `${mon} ${Number(m[3])}, ${m[1]}`;
}

export function resolveReportPeriodBounds(state: ReportPeriodState): {
  startDate: string | null;
  endDate: string | null;
  label: string;
  slug: string;
  shortTitle: string;
} {
  switch (state.mode) {
    case 'all':
      return {
        startDate: null,
        endDate: null,
        label: 'All Time (Cumulative)',
        slug: 'all-time',
        shortTitle: 'Cumulative Financial Report',
      };
    case 'daily':
      return {
        startDate: state.date,
        endDate: state.date,
        label: `Daily: ${formatShortCalendarDate(state.date)} (${state.date})`,
        slug: `daily-${state.date}`,
        shortTitle: 'Daily Audit & Statement',
      };
    case 'weekly': {
      const start = getWeekStartMonday(state.weekStart);
      const end = addDaysToDateStr(start, 6);
      return {
        startDate: start,
        endDate: end,
        label: `Weekly: ${formatShortCalendarDate(start)} – ${formatShortCalendarDate(end)}`,
        slug: `weekly-${start}_to_${end}`,
        shortTitle: 'Weekly Financial & Audit Report',
      };
    }
    case 'monthly': {
      const [yrStr, moStr] = (state.month || getKarachiDateString().slice(0, 7)).split('-');
      const yr = Number(yrStr) || 2026;
      const mo = Number(moStr) || 1;
      const lastDay = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
      const start = `${yrStr}-${moStr.padStart(2, '0')}-01`;
      const end = `${yrStr}-${moStr.padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      const mName = FULL_MONTHS[Math.max(0, mo - 1)] || moStr;
      return {
        startDate: start,
        endDate: end,
        label: `Monthly: ${mName} ${yrStr}`,
        slug: `monthly-${state.month}`,
        shortTitle: 'Monthly Financial & Audit Report',
      };
    }
    case 'quarterly': {
      const q = Math.min(4, Math.max(1, state.quarter || 1));
      const startMo = (q - 1) * 3 + 1;
      const endMo = q * 3;
      const yr = Number(state.quarterYear) || 2026;
      const lastDay = new Date(Date.UTC(yr, endMo, 0)).getUTCDate();
      const start = `${state.quarterYear}-${String(startMo).padStart(2, '0')}-01`;
      const end = `${state.quarterYear}-${String(endMo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
      return {
        startDate: start,
        endDate: end,
        label: `Quarterly: Q${q} ${state.quarterYear} (${SHORT_MONTHS[startMo - 1]} – ${SHORT_MONTHS[endMo - 1]})`,
        slug: `quarterly-Q${q}-${state.quarterYear}`,
        shortTitle: `Q${q} Quarterly Financial Report`,
      };
    }
    case 'yearly': {
      const start = `${state.year}-01-01`;
      const end = `${state.year}-12-31`;
      return {
        startDate: start,
        endDate: end,
        label: `Yearly: ${state.year}`,
        slug: `yearly-${state.year}`,
        shortTitle: 'Annual Financial & Audit Report',
      };
    }
    case 'range': {
      const [from, to] =
        state.rangeStart <= state.rangeEnd
          ? [state.rangeStart, state.rangeEnd]
          : [state.rangeEnd, state.rangeStart];
      return {
        startDate: from,
        endDate: to,
        label: `Custom Range: ${formatShortCalendarDate(from)} – ${formatShortCalendarDate(to)}`,
        slug: `range-${from}_to_${to}`,
        shortTitle: 'Custom Period Financial & Audit Report',
      };
    }
  }
}

export function matchesReportPeriod(rawDate: string | undefined, state: ReportPeriodState): boolean {
  if (state.mode === 'all') return true;
  if (!rawDate) return false;
  const d = rawDate.slice(0, 10);
  const { startDate, endDate } = resolveReportPeriodBounds(state);
  if (!startDate || !endDate) return true;
  return d >= startDate && d <= endDate;
}

export function stepReportPeriod(state: ReportPeriodState, delta: -1 | 1): ReportPeriodState {
  if (state.mode === 'daily') {
    return { ...state, date: addDaysToDateStr(state.date, delta) };
  }
  if (state.mode === 'weekly') {
    return { ...state, weekStart: addDaysToDateStr(getWeekStartMonday(state.weekStart), delta * 7) };
  }
  if (state.mode === 'monthly') {
    const [yrStr, moStr] = state.month.split('-');
    const yr = Number(yrStr) || 2026;
    const mo = (Number(moStr) || 1) - 1 + delta;
    const dt = new Date(Date.UTC(yr, mo, 1));
    const nextMonth = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    return { ...state, month: nextMonth };
  }
  if (state.mode === 'quarterly') {
    const totalQ = (Number(state.quarterYear) || 2026) * 4 + (state.quarter - 1) + delta;
    const nextYear = Math.floor(totalQ / 4);
    const nextQ = (totalQ % 4) + 1;
    return { ...state, quarter: nextQ, quarterYear: String(nextYear) };
  }
  if (state.mode === 'yearly') {
    const yr = (Number(state.year) || 2026) + delta;
    return { ...state, year: String(yr) };
  }
  return state;
}

