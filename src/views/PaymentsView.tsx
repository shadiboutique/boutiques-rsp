import React, { useMemo, useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { PaymentType } from '../types';
import { ReportPeriodFilterBar } from '../components/ReportPeriodFilterBar';
import {
  createInitialReportPeriod,
  downloadCsvFile,
  getKarachiDateString,
  matchesReportPeriod,
  resolveReportPeriodBounds,
} from '../lib/dateUtils';
import {
  CreditCard,
  Search,
  DollarSign,
  Calendar,
  Download,
} from 'lucide-react';

export const PaymentsView: React.FC = () => {
  const { payments, formatPKR, language, settings } = useBoutique();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [periodState, setPeriodState] = useState(() => createInitialReportPeriod('all'));

  const availableYears = useMemo(() => {
    const years = new Set<string>([getKarachiDateString().slice(0, 4)]);
    payments.forEach((p) => {
      if (p.date && /^\d{4}/.test(p.date)) years.add(p.date.slice(0, 4));
    });
    return Array.from(years).sort().reverse();
  }, [payments]);

  const periodBounds = useMemo(() => resolveReportPeriodBounds(periodState), [periodState]);

  const periodPayments = useMemo(
    () => payments.filter((p) => matchesReportPeriod(p.date, periodState)),
    [payments, periodState]
  );

  const filteredPayments = periodPayments.filter((p) => {
    const matchesSearch =
      p.receiptNumber.toLowerCase().includes(search.toLowerCase()) ||
      p.customerName.toLowerCase().includes(search.toLowerCase()) ||
      p.staffName.toLowerCase().includes(search.toLowerCase()) ||
      (p.transactionRef && p.transactionRef.toLowerCase().includes(search.toLowerCase()));

    const matchesType = typeFilter === 'All' || p.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const totalCash = periodPayments
    .filter((p) => p.method === 'cash')
    .reduce(
      (sum, p) => (p.type === 'security_refund' ? sum - p.amount : sum + Math.max(0, p.amount - (p.settledFromEscrow || 0))),
      0
    );

  const totalBank = periodPayments
    .filter((p) => ['bank_transfer', 'easypaisa', 'jazzcash', 'credit_card'].includes(p.method))
    .reduce(
      (sum, p) => (p.type === 'security_refund' ? sum - p.amount : sum + Math.max(0, p.amount - (p.settledFromEscrow || 0))),
      0
    );

  const getTypeBadge = (type: PaymentType) => {
    switch (type) {
      case 'advance':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300">Advance</span>;
      case 'remaining_rental':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300">Rental Clearance</span>;
      case 'security_deposit':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300">Security Escrow</span>;
      case 'security_refund':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300">Security Refund</span>;
      case 'damage_deduction':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300">Damage Fee</span>;
      case 'late_fee':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-orange-500/20 text-orange-300">Late Fee</span>;
      case 'sale_full':
      case 'sale_partial':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-300">Direct Sale</span>;
      case 'custom_advance':
      case 'custom_balance':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#C5A85C]/20 text-[#DFCA95]">Custom Order</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-800 text-zinc-300">{type}</span>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CreditCard className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-xl font-bold font-cinzel text-white">
              {language === 'ur' ? 'ادائیگیوں و وصولیوں کا لیجر' : 'Financial Payments & Escrow Ledger'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Immutable audit record of all advance payments, rental settlements, security deposits, and refunds.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            const rows: unknown[][] = [
              [`${settings.businessName || 'BOUTIQUE RSP'} - PAYMENTS & ESCROW LEDGER`],
              ['Period', periodBounds.label, 'Type Filter', typeFilter],
              [],
              ['Receipt #', 'Date', 'Client', 'Type', 'Method', 'Reference', 'Staff Officer', 'Amount (PKR)'],
              ...filteredPayments.map((p) => [
                p.receiptNumber,
                p.date,
                p.customerName,
                p.type,
                p.method,
                p.transactionRef || '',
                p.staffName,
                p.type === 'security_refund' ? -p.amount : p.amount,
              ]),
            ];
            const brandSlug = (settings.businessName || 'boutique-rsp')
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '');
            downloadCsvFile(`${brandSlug || 'boutique-rsp'}-payments-${periodBounds.slug}.csv`, rows);
          }}
          className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:text-white hover:border-[#D4AF37] transition cursor-pointer shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Export CSV</span>
        </button>
      </div>

      {/* Unified Period Filter Bar */}
      <ReportPeriodFilterBar
        value={periodState}
        onChange={setPeriodState}
        availableYears={availableYears}
        allowAllTime={true}
        summaryText={`${filteredPayments.length} matching entries`}
      />

      {/* Cash vs Bank Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5">
          <div className="flex justify-between items-center text-zinc-400 mb-1">
            <span className="text-xs uppercase font-bold tracking-wider font-cinzel">Physical Store Cash</span>
            <DollarSign className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-black text-emerald-400 font-cinzel tabular-nums">{formatPKR(totalCash)}</p>
          <span className="text-[11px] text-zinc-500">Cash vault · {periodBounds.label}</span>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5">
          <div className="flex justify-between items-center text-zinc-400 mb-1">
            <span className="text-xs uppercase font-bold tracking-wider font-cinzel">Bank &amp; Digital Transfers</span>
            <CreditCard className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <p className="text-2xl font-black text-[#F1D78A] font-cinzel tabular-nums">{formatPKR(totalBank)}</p>
          <span className="text-[11px] text-zinc-500">Bank / EasyPaisa / JazzCash · {periodBounds.label}</span>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5 sm:col-span-2 lg:col-span-1">
          <div className="flex justify-between items-center text-zinc-400 mb-1">
            <span className="text-xs uppercase font-bold tracking-wider font-cinzel">Period Ledger Entries</span>
            <Calendar className="w-4 h-4 text-zinc-400" />
          </div>
          <p className="text-2xl font-black text-white font-cinzel tabular-nums">{filteredPayments.length}</p>
          <span className="text-[11px] text-zinc-500">
            {periodPayments.length} total in {periodBounds.label}
          </span>
        </div>
      </div>

      {/* Search & Category Type Filters */}
      <div className="flex flex-col sm:flex-row justify-between items-center gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search receipt #, client, ref..."
            className="w-full rounded-xl border border-zinc-800 bg-[#161616] pl-9 pr-3 py-2 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#D4AF37] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5 w-full sm:w-auto">
          {[
            'All',
            'advance',
            'remaining_rental',
            'security_deposit',
            'security_refund',
            'damage_deduction',
            'late_fee',
            'sale_full',
            'sale_partial',
            'custom_advance',
            'custom_balance',
          ].map((t) => (
            <button
              key={t}
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer capitalize whitespace-nowrap shrink-0 ${
                typeFilter === t
                  ? 'bg-[#D4AF37] text-black font-bold'
                  : 'bg-[#181818] border border-zinc-800 text-zinc-300 hover:text-white'
              }`}
            >
              {t.replace('_', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* Ledger Table */}
      <div className="rounded-2xl border border-zinc-800 bg-[#141414] overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1A1A1A] text-[#F1D78A] uppercase font-cinzel text-[11px] border-b border-zinc-800">
              <tr>
                <th className="p-3.5">Receipt #</th>
                <th className="p-3.5">Date</th>
                <th className="p-3.5">Client</th>
                <th className="p-3.5">Category Type</th>
                <th className="p-3.5">Method &amp; Ref</th>
                <th className="p-3.5">Staff Officer</th>
                <th className="p-3.5 text-right">Amount (PKR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {filteredPayments.map((p) => {
                const isDebit = p.type === 'security_refund';
                return (
                  <tr key={p.id} className="hover:bg-[#1A1A1A]/50">
                    <td className="p-3.5 font-mono font-bold text-amber-300 tabular-nums">{p.receiptNumber}</td>
                    <td className="p-3.5 text-zinc-400 font-mono tabular-nums">{p.date}</td>
                    <td className="p-3.5 font-bold text-white">{p.customerName}</td>
                    <td className="p-3.5">{getTypeBadge(p.type)}</td>
                    <td className="p-3.5 uppercase text-zinc-300 font-mono text-[11px]">
                      {p.method.replace('_', ' ')}
                      {p.transactionRef && <span className="block text-[10px] text-zinc-500">{p.transactionRef}</span>}
                    </td>
                    <td className="p-3.5 text-zinc-400">{p.staffName}</td>
                    <td className={`p-3.5 text-right font-bold text-sm tabular-nums ${isDebit ? 'text-purple-400' : 'text-emerald-400'}`}>
                      {isDebit ? `-${formatPKR(p.amount)}` : `+${formatPKR(p.amount)}`}
                    </td>
                  </tr>
                );
              })}
              {filteredPayments.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-zinc-500">
                    No payment transactions match the selected period ({periodBounds.label}) or filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
