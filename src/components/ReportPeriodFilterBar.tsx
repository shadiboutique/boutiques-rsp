import React from 'react';
import {
  ReportPeriodMode,
  ReportPeriodState,
  addDaysToDateStr,
  getKarachiDateString,
  getQuarterFromMonth,
  getWeekStartMonday,
  resolveReportPeriodBounds,
  stepReportPeriod,
} from '../lib/dateUtils';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

interface ReportPeriodFilterBarProps {
  value: ReportPeriodState;
  onChange: (next: ReportPeriodState) => void;
  availableYears: string[];
  allowAllTime?: boolean;
  summaryText?: string;
}

const MODE_OPTIONS: Array<{ id: ReportPeriodMode; label: string }> = [
  { id: 'daily', label: 'Daily' },
  { id: 'weekly', label: 'Weekly' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'quarterly', label: 'Quarterly' },
  { id: 'yearly', label: 'Yearly' },
  { id: 'range', label: 'Custom Dates' },
  { id: 'all', label: 'All Time' },
];

export const ReportPeriodFilterBar: React.FC<ReportPeriodFilterBarProps> = ({
  value,
  onChange,
  availableYears,
  allowAllTime = true,
  summaryText,
}) => {
  const todayStr = getKarachiDateString();
  const bounds = resolveReportPeriodBounds(value);
  const visibleModes = allowAllTime
    ? MODE_OPTIONS
    : MODE_OPTIONS.filter((m) => m.id !== 'all');

  const applyPreset = (
    preset:
      | 'today'
      | 'yesterday'
      | 'this_week'
      | 'last_week'
      | 'this_month'
      | 'last_month'
      | 'this_quarter'
      | 'this_year'
  ) => {
    const base = { ...value };
    if (preset === 'today') {
      onChange({ ...base, mode: 'daily', date: todayStr });
      return;
    }
    if (preset === 'yesterday') {
      onChange({ ...base, mode: 'daily', date: addDaysToDateStr(todayStr, -1) });
      return;
    }
    if (preset === 'this_week') {
      onChange({ ...base, mode: 'weekly', weekStart: getWeekStartMonday(todayStr) });
      return;
    }
    if (preset === 'last_week') {
      onChange({
        ...base,
        mode: 'weekly',
        weekStart: addDaysToDateStr(getWeekStartMonday(todayStr), -7),
      });
      return;
    }
    if (preset === 'this_month') {
      onChange({ ...base, mode: 'monthly', month: todayStr.slice(0, 7) });
      return;
    }
    if (preset === 'last_month') {
      const [yrStr, moStr] = todayStr.slice(0, 7).split('-');
      const dt = new Date(Date.UTC(Number(yrStr), Number(moStr) - 2, 1));
      const lastMo = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
      onChange({ ...base, mode: 'monthly', month: lastMo });
      return;
    }
    if (preset === 'this_quarter') {
      const moNum = parseInt(todayStr.slice(5, 7), 10) || 1;
      onChange({
        ...base,
        mode: 'quarterly',
        quarter: getQuarterFromMonth(moNum),
        quarterYear: todayStr.slice(0, 4),
      });
      return;
    }
    onChange({ ...base, mode: 'yearly', year: todayStr.slice(0, 4) });
  };

  const canStep = ['daily', 'weekly', 'monthly', 'quarterly', 'yearly'].includes(value.mode);

  return (
    <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-4 space-y-3 no-print">
      {/* Row 1: Period Mode Tabs + Specific Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-zinc-900/90 border border-zinc-800">
          {visibleModes.map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onChange({ ...value, mode: mode.id })}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                value.mode === mode.id
                  ? 'bg-[#D4AF37] text-black font-bold shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {/* Period Input + Prev/Next Steppers */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Calendar className="w-4 h-4 text-[#D4AF37] shrink-0 hidden sm:block" />

          {canStep && (
            <button
              type="button"
              onClick={() => onChange(stepReportPeriod(value, -1))}
              className="p-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white hover:border-[#D4AF37] transition cursor-pointer shrink-0"
              title="Previous period"
              aria-label="Previous period"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}

          {value.mode === 'all' && (
            <span className="text-zinc-300 font-medium px-1">
              Cumulative lifetime ledger across all dates
            </span>
          )}

          {value.mode === 'daily' && (
            <input
              type="date"
              value={value.date}
              onChange={(e) => e.target.value && onChange({ ...value, date: e.target.value })}
              className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white font-mono tabular-nums focus:border-[#D4AF37] focus:outline-none"
            />
          )}

          {value.mode === 'weekly' && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={value.weekStart}
                onChange={(e) =>
                  e.target.value &&
                  onChange({ ...value, weekStart: getWeekStartMonday(e.target.value) })
                }
                title="Pick any date inside the desired week (Mon–Sun)"
                className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white font-mono tabular-nums focus:border-[#D4AF37] focus:outline-none"
              />
              <span className="text-[11px] text-zinc-400 font-mono tabular-nums whitespace-nowrap">
                {bounds.startDate} to {bounds.endDate}
              </span>
            </div>
          )}

          {value.mode === 'monthly' && (
            <input
              type="month"
              value={value.month}
              onChange={(e) => e.target.value && onChange({ ...value, month: e.target.value })}
              className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white font-mono tabular-nums focus:border-[#D4AF37] focus:outline-none"
            />
          )}

          {value.mode === 'quarterly' && (
            <div className="flex items-center gap-1.5">
              <select
                value={value.quarter}
                onChange={(e) =>
                  onChange({ ...value, quarter: Number(e.target.value) || 1 })
                }
                className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white focus:border-[#D4AF37] focus:outline-none cursor-pointer"
              >
                <option value={1}>Q1 (Jan – Mar)</option>
                <option value={2}>Q2 (Apr – Jun)</option>
                <option value={3}>Q3 (Jul – Sep)</option>
                <option value={4}>Q4 (Oct – Dec)</option>
              </select>
              <select
                value={value.quarterYear}
                onChange={(e) => onChange({ ...value, quarterYear: e.target.value })}
                className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white font-mono focus:border-[#D4AF37] focus:outline-none cursor-pointer"
              >
                {availableYears.map((yr) => (
                  <option key={yr} value={yr}>
                    {yr}
                  </option>
                ))}
              </select>
            </div>
          )}

          {value.mode === 'yearly' && (
            <select
              value={value.year}
              onChange={(e) => onChange({ ...value, year: e.target.value })}
              className="rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs text-white font-mono focus:border-[#D4AF37] focus:outline-none cursor-pointer"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Year {yr}
                </option>
              ))}
            </select>
          )}

          {value.mode === 'range' && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={value.rangeStart}
                onChange={(e) =>
                  e.target.value && onChange({ ...value, rangeStart: e.target.value })
                }
                className="rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white font-mono tabular-nums focus:border-[#D4AF37] focus:outline-none"
              />
              <span className="text-zinc-500">to</span>
              <input
                type="date"
                value={value.rangeEnd}
                onChange={(e) =>
                  e.target.value && onChange({ ...value, rangeEnd: e.target.value })
                }
                className="rounded-xl border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-white font-mono tabular-nums focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          )}

          {canStep && (
            <button
              type="button"
              onClick={() => onChange(stepReportPeriod(value, 1))}
              className="p-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white hover:border-[#D4AF37] transition cursor-pointer shrink-0"
              title="Next period"
              aria-label="Next period"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Quick Period Presets + Active Period Summary */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 pt-2.5 border-t border-zinc-800/80 text-[11px]">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-zinc-500 mr-1 whitespace-nowrap">Quick Jump:</span>
          {(
            [
              { id: 'today', label: 'Today' },
              { id: 'yesterday', label: 'Yesterday' },
              { id: 'this_week', label: 'This Week' },
              { id: 'last_week', label: 'Last Week' },
              { id: 'this_month', label: 'This Month' },
              { id: 'last_month', label: 'Last Month' },
              { id: 'this_quarter', label: 'This Quarter' },
              { id: 'this_year', label: 'This Year' },
            ] as const
          ).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => applyPreset(p.id)}
              className="px-2.5 py-1 rounded-md bg-zinc-900/80 hover:bg-zinc-800 border border-zinc-800 hover:border-[#D4AF37]/50 text-zinc-300 hover:text-[#F1D78A] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-zinc-400">
          <span>
            Period: <strong className="text-[#F1D78A]">{bounds.label}</strong>
          </span>
          {summaryText && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-zinc-400">{summaryText}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
