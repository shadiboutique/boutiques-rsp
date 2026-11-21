import React, { useMemo, useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import {
  createInitialReportPeriod,
  downloadCsvFile,
  getKarachiDateString,
  matchesReportPeriod,
  resolveReportPeriodBounds,
} from '../lib/dateUtils';
import {
  createFinancialPnlPdfDoc,
  downloadFinancialPnlPdf,
} from '../lib/pdfExportUtils';
import { ReportPeriodFilterBar } from '../components/ReportPeriodFilterBar';
import { ReportPdfModal } from '../components/ReportPdfModal';
import {
  TrendingUp,
  Download,
  Printer,
  FileText,
  Mail,
} from 'lucide-react';

export const FinancialReportsView: React.FC = () => {
  const {
    payments,
    expenses,
    products,
    bookings,
    sales,
    getBookingCashSecurityHeld,
    formatPKR,
    language,
    settings,
  } = useBoutique();

  const todayStr = getKarachiDateString();
  const currentYearStr = todayStr.slice(0, 4);

  const [periodState, setPeriodState] = useState(() => createInitialReportPeriod('all'));
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  // Collect available years from records
  const availableYears = useMemo(() => {
    const yrs = new Set<string>([currentYearStr, '2025', '2026', '2027']);
    payments.forEach((p) => p.date && yrs.add(p.date.slice(0, 4)));
    expenses.forEach((e) => e.date && yrs.add(e.date.slice(0, 4)));
    bookings.forEach((b) => b.createdAt && yrs.add(b.createdAt.slice(0, 4)));
    sales.forEach((s) => s.saleDate && yrs.add(s.saleDate.slice(0, 4)));
    return Array.from(yrs).filter((y) => /^\d{4}$/.test(y)).sort().reverse();
  }, [payments, expenses, bookings, sales, currentYearStr]);

  const filteredPayments = useMemo(
    () => payments.filter((p) => matchesReportPeriod(p.date, periodState)),
    [payments, periodState]
  );
  const filteredExpenses = useMemo(
    () => expenses.filter((e) => matchesReportPeriod(e.date, periodState)),
    [expenses, periodState]
  );
  const filteredBookings = useMemo(
    () => bookings.filter((b) => matchesReportPeriod(b.createdAt, periodState)),
    [bookings, periodState]
  );
  const filteredSales = useMemo(
    () => sales.filter((s) => matchesReportPeriod(s.saleDate, periodState)),
    [sales, periodState]
  );

  const periodBounds = useMemo(() => resolveReportPeriodBounds(periodState), [periodState]);
  const periodLabel = periodBounds.label;
  const periodSlug = periodBounds.slug;

  // Revenue Streams
  const rentalRevenue = filteredPayments
    .filter((p) =>
      ['advance', 'remaining_rental', 'late_fee', 'damage_deduction', 'custom_advance'].includes(
        p.type
      )
    )
    .reduce((sum, p) => sum + p.amount, 0);

  const salesRevenue = filteredPayments
    .filter((p) => ['sale_full', 'sale_partial', 'custom_balance'].includes(p.type))
    .reduce((sum, p) => sum + p.amount, 0);

  const totalOperatingRevenue = rentalRevenue + salesRevenue;

  // Operating Expenses
  const totalOperatingExpenses = filteredExpenses.reduce((sum, e) => sum + e.amount, 0);

  // Asset Purchase Costs
  const totalCapitalInvested = products.reduce((sum, p) => sum + p.purchasePrice, 0);

  // Net Operating Profit
  const netOperatingProfit = totalOperatingRevenue - totalOperatingExpenses;

  // Security Escrow (Strictly Segregated)
  const totalSecurityReceived = filteredPayments
    .filter((p) => p.type === 'security_deposit')
    .reduce((sum, p) => sum + p.amount, 0);
  const totalSecurityRefunded = filteredPayments
    .filter((p) => p.type === 'security_refund')
    .reduce((sum, p) => sum + p.amount, 0);
  const activeSecurityEscrow = totalSecurityReceived - totalSecurityRefunded;
  const activeBookingsHeldEscrow = bookings
    .filter((b) => !['returned', 'cancelled'].includes(b.status))
    .reduce((sum, b) => sum + getBookingCashSecurityHeld(b.id), 0);

  // Expense breakdown by category
  const expenseByCategory = filteredExpenses.reduce((acc, e) => {
    acc[e.category] = (acc[e.category] || 0) + e.amount;
    return acc;
  }, {} as Record<string, number>);

  const handleExportCsv = () => {
    const rows: unknown[][] = [
      [`${settings.businessName || 'BOUTIQUE RSP'} - FINANCIAL PROFIT & LOSS STATEMENT`],
      ['Period', periodLabel],
      ['Generated At', new Date().toLocaleString()],
      [''],
      ['LINE ITEM', 'AMOUNT (PKR)'],
      ['Rental Gross Income', rentalRevenue],
      ['Direct Sales Income', salesRevenue],
      ['Total Operating Revenue', totalOperatingRevenue],
      ['Total Operating Expenses', totalOperatingExpenses],
      ['Net Operating Profit / (Loss)', netOperatingProfit],
      ['Security Deposits Received (Escrow)', totalSecurityReceived],
      ['Security Deposits Refunded', totalSecurityRefunded],
      ['Net Escrow Change', activeSecurityEscrow],
      ['Currently Held Live Security Escrow', activeBookingsHeldEscrow],
      ['Bookings Created in Period', filteredBookings.length],
      ['Direct Sales in Period', filteredSales.length],
      [''],
      ['EXPENSE BREAKDOWN BY CATEGORY', 'AMOUNT (PKR)'],
      ...Object.entries(expenseByCategory).map(([cat, amt]) => [
        cat.replace(/_/g, ' ').toUpperCase(),
        amt,
      ]),
    ];

    const brandSlug = (settings.businessName || 'boutique-rsp')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    downloadCsvFile(`${brandSlug || 'boutique-rsp'}-financial-${periodSlug}.csv`, rows);
  };

  const handleQuickDownloadPdf = () => {
    downloadFinancialPnlPdf({
      settings,
      periodLabel,
      periodSlug,
      rentalRevenue,
      salesRevenue,
      totalOperatingRevenue,
      totalOperatingExpenses,
      netOperatingProfit,
      expenseByCategory,
      totalCapitalInvested,
      activeBookingsHeldEscrow,
      activeSecurityEscrow,
      counts: {
        payments: filteredPayments.length,
        expenses: filteredExpenses.length,
        bookings: filteredBookings.length,
        sales: filteredSales.length,
      },
      payments: filteredPayments,
      expenses: filteredExpenses,
      includeTransactionDetails: true,
    });
  };

  const emailSummaryText =
    `Statement Period: ${periodLabel}\n` +
    `• Gross Rental Revenue: ${formatPKR(rentalRevenue)}\n` +
    `• Direct Sales Revenue: ${formatPKR(salesRevenue)}\n` +
    `• Total Operating Revenue: ${formatPKR(totalOperatingRevenue)}\n` +
    `• Total Operating Expenses: ${formatPKR(totalOperatingExpenses)}\n` +
    `• Net Operating Profit / (Loss): ${formatPKR(netOperatingProfit)}\n` +
    `• Activity: ${filteredBookings.length} booking(s), ${filteredSales.length} sale(s), ${filteredPayments.length} receipt(s)`;

  return (
    <div className="space-y-6">
      {/* Title & Action Buttons */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3 no-print">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-xl font-bold font-cinzel text-white">
              {language === 'ur'
                ? 'جامع مالیاتی گوشوارے و منافع (P&L)'
                : 'Financial Reports & Profit & Loss'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Analyze Daily, Weekly, Monthly, Quarterly, Yearly, or Custom Date P&amp;L statements and print or email formatted PDFs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3.5 py-2 text-xs font-semibold text-zinc-200 hover:text-white hover:border-[#D4AF37] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={handleQuickDownloadPdf}
            className="flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/50 bg-[#18191D] px-3.5 py-2 text-xs font-bold text-[#F1D78A] hover:bg-[#D4AF37]/15 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setPdfModalOpen(true)}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Preview / Email PDF</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] px-4 py-2 text-xs font-bold text-black hover:brightness-110 transition shadow-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Statement</span>
          </button>
        </div>
      </div>

      {/* Unified Period Filter Bar */}
      <ReportPeriodFilterBar
        value={periodState}
        onChange={setPeriodState}
        availableYears={availableYears}
        allowAllTime={true}
        summaryText={`${filteredPayments.length} payment(s) · ${filteredExpenses.length} expense(s) · ${filteredBookings.length} booking(s) · ${filteredSales.length} sale(s)`}
      />

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5">
          <span className="text-xs uppercase font-bold text-zinc-400 font-cinzel block mb-1">
            Rental Gross Income
          </span>
          <p className="text-2xl font-black text-[#F1D78A] font-cinzel tabular-nums">
            {formatPKR(rentalRevenue)}
          </p>
          <span className="text-[11px] text-zinc-500">Advance + clearance receipts</span>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5">
          <span className="text-xs uppercase font-bold text-zinc-400 font-cinzel block mb-1">
            Direct Sales Income
          </span>
          <p className="text-2xl font-black text-white font-cinzel tabular-nums">
            {formatPKR(salesRevenue)}
          </p>
          <span className="text-[11px] text-zinc-500">Boutique direct sales</span>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5">
          <span className="text-xs uppercase font-bold text-zinc-400 font-cinzel block mb-1">
            Total Operational Expenses
          </span>
          <p className="text-2xl font-black text-rose-400 font-cinzel tabular-nums">
            {formatPKR(totalOperatingExpenses)}
          </p>
          <span className="text-[11px] text-zinc-500">Shop rent, dry cleaning, salaries</span>
        </div>

        <div className="rounded-2xl border border-emerald-500/40 bg-gradient-to-b from-emerald-950/20 to-[#141414] p-5">
          <span className="text-xs uppercase font-bold text-emerald-400 font-cinzel block mb-1">
            Net Operating Profit
          </span>
          <p
            className={`text-2xl font-black font-cinzel tabular-nums ${
              netOperatingProfit >= 0 ? 'text-emerald-300' : 'text-rose-400'
            }`}
          >
            {formatPKR(netOperatingProfit)}
          </p>
          <span className="text-[11px] text-zinc-400">Total Revenue - Total Expenses</span>
        </div>
      </div>

      {/* Formal Profit & Loss Statement Table */}
      <div className="printable-document rounded-2xl border border-zinc-800 bg-[#141414] p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-2 pb-4 border-b border-zinc-800">
          <div>
            <h3 className="text-sm font-bold uppercase tracking-wider text-white font-cinzel print:text-black">
              Statement of Profit &amp; Loss
            </h3>
            <p className="text-xs text-[#F1D78A] print:text-black font-semibold mt-0.5">
              {periodLabel}
            </p>
          </div>
          <div className="text-left sm:text-right text-xs text-zinc-400 print:text-zinc-700 font-mono tabular-nums">
            <p>Currency: PKR (Pakistani Rupees)</p>
            <p className="text-[11px]">Inventory Capital Base: {formatPKR(totalCapitalInvested)}</p>
          </div>
        </div>

        <div className="space-y-4 text-xs">
          {/* Revenue Section */}
          <div>
            <h4 className="font-bold text-[#F1D78A] print:text-black font-cinzel uppercase text-xs pb-1 border-b border-zinc-800">
              1. Operating Revenue &amp; Income
            </h4>
            <div className="divide-y divide-zinc-800/80 pt-2 space-y-1">
              <div className="flex justify-between py-1 text-zinc-300 print:text-black">
                <span>Gross Rental Income (Lehengas, Maxis, Shararas, Sherwanis)</span>
                <span className="font-bold tabular-nums text-white print:text-black">
                  {formatPKR(rentalRevenue)}
                </span>
              </div>
              <div className="flex justify-between py-1 text-zinc-300 print:text-black">
                <span>Gross Direct Sales Income</span>
                <span className="font-bold tabular-nums text-white print:text-black">
                  {formatPKR(salesRevenue)}
                </span>
              </div>
              <div className="flex justify-between py-2 text-sm font-bold text-[#F1D78A] print:text-black border-t border-zinc-700">
                <span>Total Operating Revenue</span>
                <span className="tabular-nums">{formatPKR(totalOperatingRevenue)}</span>
              </div>
            </div>
          </div>

          {/* Expenses Section */}
          <div className="pt-4">
            <h4 className="font-bold text-rose-400 print:text-black font-cinzel uppercase text-xs pb-1 border-b border-zinc-800">
              2. Operating Overhead &amp; Expenses
            </h4>
            <div className="divide-y divide-zinc-800/80 pt-2 space-y-1">
              {Object.entries(expenseByCategory).length === 0 ? (
                <p className="py-2 text-zinc-500 italic">No expenses recorded in this period.</p>
              ) : (
                Object.entries(expenseByCategory).map(([cat, amount]) => (
                  <div key={cat} className="flex justify-between py-1 text-zinc-300 print:text-black">
                    <span className="capitalize">{cat.replace(/_/g, ' ')}</span>
                    <span className="font-mono tabular-nums text-zinc-200 print:text-black">
                      {formatPKR(amount)}
                    </span>
                  </div>
                ))
              )}
              <div className="flex justify-between py-2 text-sm font-bold text-rose-400 print:text-black border-t border-zinc-700">
                <span>Total Operating Overhead</span>
                <span className="tabular-nums">-{formatPKR(totalOperatingExpenses)}</span>
              </div>
            </div>
          </div>

          {/* Bottom Line Net Operating Profit */}
          <div className="pt-4 border-t-2 border-[#D4AF37]/50">
            <div className="flex justify-between items-center py-2 text-base font-black text-emerald-400 print:text-black">
              <span className="font-cinzel">Net Operating Income / (Loss)</span>
              <span className="text-lg tabular-nums">{formatPKR(netOperatingProfit)}</span>
            </div>
          </div>

          {/* Segregated Escrow Disclosure */}
          <div className="mt-6 p-4 rounded-xl border border-zinc-800 bg-[#171717] print:bg-zinc-50 print:border-zinc-300 space-y-1.5 text-zinc-400 print:text-black">
            <span className="font-bold text-zinc-300 print:text-black font-cinzel uppercase text-[11px] block">
              Accounting Policy Note: Security Escrow Segregation
            </span>
            <p className="text-[11px]">
              Live currently held security deposits across active bookings total{' '}
              {formatPKR(activeBookingsHeldEscrow)} (period escrow delta:{' '}
              {formatPKR(activeSecurityEscrow)}). All security deposits are held in strict fiduciary
              trust escrow, excluded from operating income, and not recognized as revenue until
              forfeited for verified damages or late fees.
            </p>
          </div>
        </div>
      </div>

      {/* Preview / Print / Email PDF Modal */}
      <ReportPdfModal
        isOpen={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        reportTitle="Statement of Profit & Loss"
        periodLabel={periodLabel}
        summaryText={emailSummaryText}
        supportsClientSafeToggle={true}
        supportsTransactionToggle={true}
        buildPdf={(opts) =>
          createFinancialPnlPdfDoc({
            settings,
            periodLabel,
            periodSlug,
            rentalRevenue,
            salesRevenue,
            totalOperatingRevenue,
            totalOperatingExpenses,
            netOperatingProfit,
            expenseByCategory,
            totalCapitalInvested,
            activeBookingsHeldEscrow,
            activeSecurityEscrow,
            counts: {
              payments: filteredPayments.length,
              expenses: filteredExpenses.length,
              bookings: filteredBookings.length,
              sales: filteredSales.length,
            },
            payments: filteredPayments,
            expenses: filteredExpenses,
            includeTransactionDetails: opts.includeTransactionDetails,
            recipientName: opts.recipientName,
            recipientEmail: opts.recipientEmail,
            customNote: opts.customNote,
            clientSafeMode: opts.clientSafeMode,
          })
        }
      />
    </div>
  );
};
