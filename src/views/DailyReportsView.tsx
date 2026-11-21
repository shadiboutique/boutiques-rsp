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
  createAuditReportPdfDoc,
  downloadAuditReportPdf,
} from '../lib/pdfExportUtils';
import { ReportPeriodFilterBar } from '../components/ReportPeriodFilterBar';
import { ReportPdfModal } from '../components/ReportPdfModal';
import {
  FileSpreadsheet,
  Printer,
  Download,
  FileText,
  Mail,
} from 'lucide-react';

export const DailyReportsView: React.FC = () => {
  const { bookings, payments, sales, expenses, formatPKR, settings, language } = useBoutique();

  const todayStr = getKarachiDateString();
  const currentYearStr = todayStr.slice(0, 4);

  const [periodState, setPeriodState] = useState(() => createInitialReportPeriod('daily'));
  const [pdfModalOpen, setPdfModalOpen] = useState(false);

  const availableYears = useMemo(() => {
    const yrs = new Set<string>([currentYearStr, '2025', '2026', '2027']);
    payments.forEach((p) => p.date && yrs.add(p.date.slice(0, 4)));
    expenses.forEach((e) => e.date && yrs.add(e.date.slice(0, 4)));
    bookings.forEach((b) => b.createdAt && yrs.add(b.createdAt.slice(0, 4)));
    sales.forEach((s) => s.saleDate && yrs.add(s.saleDate.slice(0, 4)));
    return Array.from(yrs).filter((y) => /^\d{4}$/.test(y)).sort().reverse();
  }, [payments, expenses, bookings, sales, currentYearStr]);

  const periodBounds = useMemo(() => resolveReportPeriodBounds(periodState), [periodState]);
  const periodDisplay = periodBounds.label;
  const periodSlug = periodBounds.slug;

  // Period filter
  const periodBookings = useMemo(
    () => bookings.filter((b) => matchesReportPeriod(b.createdAt, periodState)),
    [bookings, periodState]
  );
  const periodSales = useMemo(
    () => sales.filter((s) => matchesReportPeriod(s.saleDate, periodState)),
    [sales, periodState]
  );
  const periodPayments = useMemo(
    () => payments.filter((p) => matchesReportPeriod(p.date, periodState)),
    [payments, periodState]
  );
  const periodExpenses = useMemo(
    () => expenses.filter((e) => matchesReportPeriod(e.date, periodState)),
    [expenses, periodState]
  );

  // Rental Income (Advance + Clearance + Late fees + Damage fees + Custom Order Rentals)
  const periodRentalIncome = periodPayments
    .filter((p) =>
      ['advance', 'remaining_rental', 'late_fee', 'damage_deduction', 'custom_advance'].includes(
        p.type
      )
    )
    .reduce((sum, p) => sum + p.amount, 0);

  // Sales Income (Direct sales + Custom orders balance/sale)
  const periodSalesIncome = periodPayments
    .filter((p) => ['sale_full', 'sale_partial', 'custom_balance'].includes(p.type))
    .reduce((sum, p) => sum + p.amount, 0);

  // Total Real Revenue
  const periodTotalRevenue = periodRentalIncome + periodSalesIncome;

  // Cash vs Bank (exclude escrow-settled deductions already counted when deposit was received)
  const periodCashReceived = periodPayments
    .filter((p) => p.method === 'cash' && p.type !== 'security_refund')
    .reduce((sum, p) => sum + Math.max(0, p.amount - (p.settledFromEscrow || 0)), 0);

  const periodBankReceived = periodPayments
    .filter(
      (p) =>
        ['bank_transfer', 'easypaisa', 'jazzcash', 'credit_card'].includes(p.method) &&
        p.type !== 'security_refund'
    )
    .reduce((sum, p) => sum + Math.max(0, p.amount - (p.settledFromEscrow || 0)), 0);

  // Expenses
  const periodTotalExpenses = periodExpenses.reduce((sum, e) => sum + e.amount, 0);

  // Security Escrow (Strictly segregated from revenue!)
  const periodSecurityDepositsReceived = periodPayments
    .filter((p) => p.type === 'security_deposit')
    .reduce((sum, p) => sum + p.amount, 0);

  const periodSecurityDepositsRefunded = periodPayments
    .filter((p) => p.type === 'security_refund')
    .reduce((sum, p) => sum + p.amount, 0);

  // Net Cash Flow: (All Inflows - All Outflows)
  const totalInflows = periodCashReceived + periodBankReceived;
  const totalOutflows = periodTotalExpenses + periodSecurityDepositsRefunded;
  const netCashFlow = totalInflows - totalOutflows;

  // Period Operating Profit: Revenue - Operating Expenses
  const periodProfit = periodTotalRevenue - periodTotalExpenses;

  // Pending payments from period bookings
  const periodPendingPayments = periodBookings.reduce((sum, b) => sum + b.remainingBalance, 0);

  const exportToCSV = () => {
    const rows: unknown[][] = [
      [`${settings.businessName || 'BOUTIQUE RSP'} - AUDIT REPORT`],
      ['Period', periodDisplay],
      ['Generated At', new Date().toLocaleString()],
      [''],
      ['METRIC', 'VALUE (PKR)'],
      ['Total Rental Bookings Created', periodBookings.length],
      ['Total Direct Sales Count', periodSales.length],
      ['Rental Income (Advance + Clearance)', periodRentalIncome],
      ['Sales Income Received', periodSalesIncome],
      ['Total Operating Revenue', periodTotalRevenue],
      ['Cash Received in Hand', periodCashReceived],
      ['Bank & Digital Transfers', periodBankReceived],
      ['Total Operating Expenses', periodTotalExpenses],
      ['Refundable Security Deposits Received', periodSecurityDepositsReceived],
      ['Security Deposits Refunded to Clients', periodSecurityDepositsRefunded],
      ['Net Cash Flow', netCashFlow],
      ['Operating Net Profit', periodProfit],
      ['Pending Balances on Period Bookings', periodPendingPayments],
      [''],
      ['INDIVIDUAL PAYMENTS AUDIT FOR ' + periodDisplay],
      ['Date', 'Receipt #', 'Client', 'Type', 'Method', 'Amount'],
      ...periodPayments.map((p) => [
        p.date,
        p.receiptNumber,
        p.customerName,
        p.type,
        p.method,
        p.amount,
      ]),
      [''],
      ['INDIVIDUAL EXPENSES AUDIT FOR ' + periodDisplay],
      ['Date', 'Title', 'Category', 'Method', 'Amount'],
      ...periodExpenses.map((e) => [e.date, e.title, e.category, e.paymentMethod, e.amount]),
    ];

    const brandSlug = (settings.businessName || 'boutique-rsp')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    downloadCsvFile(`${brandSlug || 'boutique-rsp'}-audit-${periodSlug}.csv`, rows);
  };

  const handleQuickDownloadPdf = () => {
    downloadAuditReportPdf({
      settings,
      periodDisplay,
      periodSlug,
      bookingsCount: periodBookings.length,
      salesCount: periodSales.length,
      rentalIncome: periodRentalIncome,
      salesIncome: periodSalesIncome,
      cashReceived: periodCashReceived,
      bankReceived: periodBankReceived,
      totalExpenses: periodTotalExpenses,
      securityHeld: periodSecurityDepositsReceived,
      securityRefunded: periodSecurityDepositsRefunded,
      pendingPayments: periodPendingPayments,
      netCashFlow,
      operatingProfit: periodProfit,
      payments: periodPayments,
      expenses: periodExpenses,
    });
  };

  const emailSummaryText =
    `Audit Period: ${periodDisplay}\n` +
    `• Rental Bookings: ${periodBookings.length} | Direct Sales: ${periodSales.length}\n` +
    `• Rental Income: ${formatPKR(periodRentalIncome)}\n` +
    `• Sales Income: ${formatPKR(periodSalesIncome)}\n` +
    `• Cash In Hand: ${formatPKR(periodCashReceived)} | Bank/Digital: ${formatPKR(periodBankReceived)}\n` +
    `• Operating Expenses: ${formatPKR(periodTotalExpenses)}\n` +
    `• Net Cash Flow: ${formatPKR(netCashFlow)}\n` +
    `• Operating Net Profit: ${formatPKR(periodProfit)}`;

  const reportSubtitle =
    periodState.mode === 'daily'
      ? 'Daily End of Day Financial Audit Report'
      : periodState.mode === 'weekly'
      ? 'Weekly Financial Audit Report'
      : periodState.mode === 'monthly'
      ? 'Monthly Financial Audit Report'
      : periodState.mode === 'quarterly'
      ? 'Quarterly Financial Audit Report'
      : periodState.mode === 'yearly'
      ? 'Yearly Financial Audit Report'
      : periodState.mode === 'all'
      ? 'Cumulative All-Time Financial Audit Report'
      : 'Date-Range Financial Audit Report';

  return (
    <div className="space-y-6">
      {/* Title & Action Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3 no-print">
        <div>
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-xl font-bold font-cinzel text-white">
              {language === 'ur'
                ? 'روزانہ، ہفتہ وار، ماہانہ و سالانہ آڈٹ رپورٹس'
                : 'Daily, Weekly, Monthly & Yearly Audit Reports'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Reconcile cash drawer, operating revenue, expenses, security escrow &amp; net cash flow across any period, then print or email formatted PDFs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={exportToCSV}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:text-white hover:border-[#D4AF37] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={handleQuickDownloadPdf}
            className="flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/50 bg-[#18191D] px-3.5 py-1.5 text-xs font-bold text-[#F1D78A] hover:bg-[#D4AF37]/15 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setPdfModalOpen(true)}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3.5 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>Preview / Email PDF</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] px-4 py-1.5 text-xs font-bold text-black hover:brightness-110 transition shadow-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {/* Unified Period Filter Bar (Daily / Weekly / Monthly / Quarterly / Yearly / Custom Dates / All Time) */}
      <ReportPeriodFilterBar
        value={periodState}
        onChange={setPeriodState}
        availableYears={availableYears}
        allowAllTime={true}
        summaryText={`${periodPayments.length} payment(s) · ${periodExpenses.length} expense(s) · ${periodBookings.length} booking(s) · ${periodSales.length} sale(s)`}
      />

      {/* Printable Report Document Card */}
      <div className="printable-document rounded-2xl border border-zinc-800 bg-[#121212] p-6 sm:p-8 space-y-6">
        {/* Brand Print Header */}
        <div className="flex justify-between items-center pb-4 border-b border-[#D4AF37]/30">
          <div>
            <h1 className="text-xl font-black font-cinzel tracking-wider text-gold-gradient print:text-black">
              {settings.businessName || 'BOUTIQUE RSP'}
            </h1>
            <p className="text-[10px] uppercase font-cinzel text-zinc-400 print:text-zinc-600">
              {reportSubtitle}
            </p>
          </div>
          <div className="text-right text-xs">
            <span className="font-bold text-white print:text-black font-mono tabular-nums">
              {periodDisplay}
            </span>
            <p className="text-[10px] text-zinc-500">Timezone: Asia/Karachi (PKT)</p>
          </div>
        </div>

        {/* 12 Key Financial Reconciliations Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#171717] print:border-zinc-300 print:bg-white">
            <span className="text-[10px] text-zinc-500 uppercase block font-bold font-cinzel">Rental Bookings</span>
            <span className="text-lg font-bold text-white print:text-black tabular-nums">{periodBookings.length} Bookings</span>
          </div>

          <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#171717] print:border-zinc-300 print:bg-white">
            <span className="text-[10px] text-zinc-500 uppercase block font-bold font-cinzel">Direct Sales</span>
            <span className="text-lg font-bold text-white print:text-black tabular-nums">{periodSales.length} Orders</span>
          </div>

          <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#171717] print:border-zinc-300 print:bg-white">
            <span className="text-[10px] text-zinc-500 uppercase block font-bold font-cinzel">Rental Income</span>
            <span className="text-lg font-bold text-[#F1D78A] print:text-black tabular-nums">{formatPKR(periodRentalIncome)}</span>
          </div>

          <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#171717] print:border-zinc-300 print:bg-white">
            <span className="text-[10px] text-zinc-500 uppercase block font-bold font-cinzel">Sales Income</span>
            <span className="text-lg font-bold text-white print:text-black tabular-nums">{formatPKR(periodSalesIncome)}</span>
          </div>

          <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#171717] print:border-zinc-300 print:bg-white">
            <span className="text-[10px] text-zinc-500 uppercase block font-bold font-cinzel">Cash In Hand</span>
            <span className="text-lg font-bold text-emerald-400 print:text-black tabular-nums">{formatPKR(periodCashReceived)}</span>
          </div>

          <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#171717] print:border-zinc-300 print:bg-white">
            <span className="text-[10px] text-zinc-500 uppercase block font-bold font-cinzel">Bank / Digital Transfers</span>
            <span className="text-lg font-bold text-sky-400 print:text-black tabular-nums">{formatPKR(periodBankReceived)}</span>
          </div>

          <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#171717] print:border-zinc-300 print:bg-white">
            <span className="text-[10px] text-zinc-500 uppercase block font-bold font-cinzel">Operating Expenses</span>
            <span className="text-lg font-bold text-rose-400 print:text-black tabular-nums">{formatPKR(periodTotalExpenses)}</span>
          </div>

          <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#171717] print:border-zinc-300 print:bg-white">
            <span className="text-[10px] text-zinc-500 uppercase block font-bold font-cinzel">Security Deposits Held</span>
            <span className="text-lg font-bold text-amber-300 print:text-black tabular-nums">{formatPKR(periodSecurityDepositsReceived)}</span>
          </div>

          <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#171717] print:border-zinc-300 print:bg-white">
            <span className="text-[10px] text-zinc-500 uppercase block font-bold font-cinzel">Security Deposits Refunded</span>
            <span className="text-lg font-bold text-purple-400 print:text-black tabular-nums">{formatPKR(periodSecurityDepositsRefunded)}</span>
          </div>

          <div className="p-3.5 rounded-xl border border-zinc-800 bg-[#171717] print:border-zinc-300 print:bg-white">
            <span className="text-[10px] text-zinc-500 uppercase block font-bold font-cinzel">Pending Customer Balances</span>
            <span className="text-lg font-bold text-amber-400 print:text-black tabular-nums">{formatPKR(periodPendingPayments)}</span>
          </div>

          <div className="p-3.5 rounded-xl border border-emerald-500/30 bg-emerald-950/20 print:border-zinc-300 print:bg-white">
            <span className="text-[10px] text-emerald-400 uppercase block font-bold font-cinzel">Net Cash Flow</span>
            <span className="text-lg font-black text-emerald-300 print:text-black tabular-nums">{formatPKR(netCashFlow)}</span>
          </div>

          <div className="p-3.5 rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/10 print:border-zinc-300 print:bg-white">
            <span className="text-[10px] text-[#F1D78A] uppercase block font-bold font-cinzel print:text-black">Operating Net Profit</span>
            <span className="text-lg font-black text-[#F1D78A] print:text-black tabular-nums">{formatPKR(periodProfit)}</span>
          </div>
        </div>

        {/* Payments Audit Table */}
        <div className="space-y-4 pt-4 border-t border-zinc-800 text-xs">
          <h3 className="font-bold uppercase tracking-wider text-white font-cinzel print:text-black">
            Payment Transactions ({periodDisplay}) — {periodPayments.length}
          </h3>

          {periodPayments.length === 0 ? (
            <p className="text-zinc-500 italic">No payment transactions recorded in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border border-zinc-800 print:border-zinc-300">
                <thead className="bg-[#1A1A1A] print:bg-zinc-100 uppercase text-[10px] text-zinc-400 print:text-black">
                  <tr>
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Receipt #</th>
                    <th className="p-2.5">Client</th>
                    <th className="p-2.5">Classification</th>
                    <th className="p-2.5">Channel</th>
                    <th className="p-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800 print:divide-zinc-300">
                  {periodPayments.map((p) => (
                    <tr key={p.id}>
                      <td className="p-2.5 font-mono tabular-nums text-zinc-400 print:text-black">{p.date}</td>
                      <td className="p-2.5 font-mono font-bold text-zinc-300 print:text-black">{p.receiptNumber}</td>
                      <td className="p-2.5 text-white print:text-black">{p.customerName}</td>
                      <td className="p-2.5 uppercase text-[10px] text-zinc-400 print:text-zinc-700">{p.type.replace(/_/g, ' ')}</td>
                      <td className="p-2.5 uppercase text-[10px] text-zinc-400 print:text-zinc-700">{p.method.replace(/_/g, ' ')}</td>
                      <td className="p-2.5 text-right font-bold tabular-nums text-white print:text-black">{formatPKR(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Expenses Audit Table */}
        <div className="space-y-4 pt-4 border-t border-zinc-800 text-xs">
          <h3 className="font-bold uppercase tracking-wider text-white font-cinzel print:text-black">
            Expenses Recorded ({periodDisplay}) — {periodExpenses.length}
          </h3>

          {periodExpenses.length === 0 ? (
            <p className="text-zinc-500 italic">No expenses recorded in this period.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border border-zinc-800 print:border-zinc-300">
                <thead className="bg-[#1A1A1A] print:bg-zinc-100 uppercase text-[10px] text-zinc-400 print:text-black">
                  <tr>
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Expense Title</th>
                    <th className="p-2.5">Category</th>
                    <th className="p-2.5">Method</th>
                    <th className="p-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800 print:divide-zinc-300">
                  {periodExpenses.map((e) => (
                    <tr key={e.id}>
                      <td className="p-2.5 font-mono tabular-nums text-zinc-400 print:text-black">{e.date}</td>
                      <td className="p-2.5 text-white print:text-black">{e.title}</td>
                      <td className="p-2.5 uppercase text-[10px] text-zinc-400 print:text-zinc-700">{e.category.replace(/_/g, ' ')}</td>
                      <td className="p-2.5 uppercase text-[10px] text-zinc-400 print:text-zinc-700">{e.paymentMethod.replace(/_/g, ' ')}</td>
                      <td className="p-2.5 text-right font-bold tabular-nums text-rose-400 print:text-black">{formatPKR(e.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Preview / Print / Email PDF Modal */}
      <ReportPdfModal
        isOpen={pdfModalOpen}
        onClose={() => setPdfModalOpen(false)}
        reportTitle={periodBounds.shortTitle}
        periodLabel={periodDisplay}
        summaryText={emailSummaryText}
        buildPdf={(opts) =>
          createAuditReportPdfDoc({
            settings,
            periodDisplay,
            periodSlug,
            bookingsCount: periodBookings.length,
            salesCount: periodSales.length,
            rentalIncome: periodRentalIncome,
            salesIncome: periodSalesIncome,
            cashReceived: periodCashReceived,
            bankReceived: periodBankReceived,
            totalExpenses: periodTotalExpenses,
            securityHeld: periodSecurityDepositsReceived,
            securityRefunded: periodSecurityDepositsRefunded,
            pendingPayments: periodPendingPayments,
            netCashFlow,
            operatingProfit: periodProfit,
            payments: periodPayments,
            expenses: periodExpenses,
            recipientName: opts.recipientName,
            recipientEmail: opts.recipientEmail,
            customNote: opts.customNote,
          })
        }
      />
    </div>
  );
};
