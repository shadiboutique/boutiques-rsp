import React, { useMemo, useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { Expense, ExpenseCategory, PaymentMethod } from '../types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ReportPeriodFilterBar } from '../components/ReportPeriodFilterBar';
import {
  createInitialReportPeriod,
  downloadCsvFile,
  getKarachiDateString,
  matchesReportPeriod,
  resolveReportPeriodBounds,
} from '../lib/dateUtils';
import { downloadExpensesPdf } from '../lib/pdfExportUtils';
import { Receipt, Plus, Search, Trash2, X, FileText, Download } from 'lucide-react';

export const ExpensesView: React.FC = () => {
  const { expenses, addExpense, deleteExpense, formatPKR, currentUser, language, settings } = useBoutique();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [periodState, setPeriodState] = useState(() => createInitialReportPeriod('all'));
  const [expenseToDelete, setExpenseToDelete] = useState<Expense | null>(null);

  const [formData, setFormData] = useState({
    title: '',
    category: 'dry_cleaning' as ExpenseCategory,
    amount: 5000,
    date: getKarachiDateString(),
    paymentMethod: 'cash' as PaymentMethod,
    description: '',
  });

  const categoriesList: { id: ExpenseCategory; label: string }[] = [
    { id: 'shop_rent', label: 'Shop Rent' },
    { id: 'electricity', label: 'Electricity & Utilities' },
    { id: 'salaries', label: 'Staff Salaries' },
    { id: 'cleaning', label: 'Boutique Cleaning' },
    { id: 'dress_repair', label: 'Dress Alteration & Repair' },
    { id: 'dry_cleaning', label: 'Dry Cleaning Services' },
    { id: 'packaging', label: 'Garment Bags & Packaging' },
    { id: 'marketing', label: 'Marketing & Photoshoots' },
    { id: 'transport', label: 'Transport & Logistics' },
    { id: 'other', label: 'Other Operational Expenses' },
  ];

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title || !formData.amount) return;

    await addExpense({
      title: formData.title,
      category: formData.category,
      amount: Number(formData.amount),
      date: formData.date,
      paymentMethod: formData.paymentMethod,
      description: formData.description,
    });

    setFormData({
      title: '',
      category: 'dry_cleaning',
      amount: 5000,
      date: getKarachiDateString(),
      paymentMethod: 'cash',
      description: '',
    });
    setIsModalOpen(false);
  };

  const availableYears = useMemo(() => {
    const years = new Set<string>([getKarachiDateString().slice(0, 4)]);
    expenses.forEach((e) => {
      if (e.date && /^\d{4}/.test(e.date)) years.add(e.date.slice(0, 4));
    });
    return Array.from(years).sort().reverse();
  }, [expenses]);

  const periodBounds = useMemo(() => resolveReportPeriodBounds(periodState), [periodState]);

  const filteredExpenses = expenses.filter((e) => {
    const matchesPeriod = matchesReportPeriod(e.date, periodState);
    const matchesSearch =
      e.title.toLowerCase().includes(search.toLowerCase()) ||
      (e.description && e.description.toLowerCase().includes(search.toLowerCase()));

    const matchesCategory = categoryFilter === 'All' || e.category === categoryFilter;
    return matchesPeriod && matchesSearch && matchesCategory;
  });

  const totalExpenseAmount = filteredExpenses.reduce((sum, e) => sum + e.amount, 0);

  const categoryTotals = Object.entries(
    filteredExpenses.reduce((acc, e) => {
      acc[e.category] = (acc[e.category] || 0) + e.amount;
      return acc;
    }, {} as Record<string, number>)
  ).sort((a, b) => b[1] - a[1]);

  const activeCategoryLabel =
    categoryFilter === 'All'
      ? 'All Categories'
      : categoriesList.find((c) => c.id === categoryFilter)?.label || categoryFilter;

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Receipt className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-xl font-bold font-cinzel text-white">
              {language === 'ur' ? 'دکان کے اخراجات' : 'Boutique Expenses'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Log and categorize shop operational costs: rent, dry cleaning, salaries, packaging, and marketing.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const rows: unknown[][] = [
                [`${settings.businessName || 'BOUTIQUE RSP'} - EXPENSES LEDGER`],
                ['Period', periodBounds.label, 'Category Filter', activeCategoryLabel],
                [],
                ['Date', 'Title', 'Category', 'Method', 'Authorized By', 'Amount (PKR)', 'Details'],
                ...filteredExpenses.map((e) => [
                  e.date,
                  e.title,
                  e.category,
                  e.paymentMethod,
                  e.staffName,
                  e.amount,
                  e.description || '',
                ]),
              ];
              const brandSlug = (settings.businessName || 'boutique-rsp').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
              downloadCsvFile(`${brandSlug || 'boutique-rsp'}-expenses-${periodBounds.slug}.csv`, rows);
            }}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:text-white hover:border-[#D4AF37] transition cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadExpensesPdf({
                expenses: filteredExpenses,
                settings,
                categoryLabel: `${activeCategoryLabel} · ${periodBounds.label}`,
              })
            }
            className="flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/50 bg-[#18191D] px-3.5 py-2 text-xs font-bold text-[#F1D78A] hover:bg-[#D4AF37]/15 transition cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Export PDF</span>
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] px-4 py-2 text-xs font-bold text-black hover:brightness-110 transition shadow-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Expense Voucher</span>
          </button>
        </div>
      </div>

      {/* Unified Period Filter Bar */}
      <ReportPeriodFilterBar
        value={periodState}
        onChange={setPeriodState}
        availableYears={availableYears}
        allowAllTime={true}
        summaryText={`${filteredExpenses.length} expense vouchers`}
      />

      {/* Expense Summary Header + Top Categories Breakdown */}
      <div className="p-4 rounded-xl border border-rose-500/30 bg-rose-500/5 space-y-3">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
          <div>
            <span className="text-[10px] uppercase font-bold text-zinc-400 font-cinzel">
              Total Filtered Expenses · {periodBounds.label}
            </span>
            <p className="text-2xl font-black text-rose-400 font-cinzel tabular-nums">{formatPKR(totalExpenseAmount)}</p>
          </div>
          <span className="text-xs text-zinc-400 tabular-nums">{filteredExpenses.length} Expense entries</span>
        </div>

        {categoryTotals.length > 0 && (
          <div className="pt-2.5 border-t border-rose-500/20 flex flex-wrap gap-2">
            {categoryTotals.slice(0, 5).map(([cat, amt]) => (
              <div
                key={cat}
                className="px-2.5 py-1 rounded-lg bg-[#161616] border border-zinc-800 text-[11px] flex items-center gap-2"
              >
                <span className="text-zinc-400 uppercase font-medium">{cat.replace(/_/g, ' ')}</span>
                <span className="font-bold text-rose-300 font-mono">{formatPKR(amt)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row justify-between items-center gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search expense title..."
            className="w-full rounded-xl border border-zinc-800 bg-[#161616] pl-9 pr-3 py-2 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#D4AF37] focus:outline-none"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-xl border border-zinc-800 bg-[#161616] px-3 py-2 text-xs text-zinc-300 focus:border-[#D4AF37] focus:outline-none cursor-pointer"
        >
          <option value="All">All Categories</option>
          {categoriesList.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </div>

      {/* Expenses Table */}
      <div className="rounded-2xl border border-zinc-800 bg-[#141414] overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1A1A1A] text-[#F1D78A] uppercase font-cinzel text-[11px] border-b border-zinc-800">
              <tr>
                <th className="p-3.5">Expense Title</th>
                <th className="p-3.5">Category</th>
                <th className="p-3.5">Date</th>
                <th className="p-3.5">Payment Method</th>
                <th className="p-3.5">Authorized By</th>
                <th className="p-3.5 text-right">Amount (PKR)</th>
                <th className="p-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {filteredExpenses.map((e) => (
                <tr key={e.id} className="hover:bg-[#1A1A1A]/50">
                  <td className="p-3.5 font-bold text-white">
                    {e.title}
                    {e.description && <span className="block text-[10px] text-zinc-400 font-normal">{e.description}</span>}
                  </td>
                  <td className="p-3.5">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-zinc-800 text-zinc-300 uppercase">
                      {e.category.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="p-3.5 text-zinc-400 font-mono tabular-nums">{e.date}</td>
                  <td className="p-3.5 text-zinc-300 uppercase font-mono text-[11px]">{e.paymentMethod}</td>
                  <td className="p-3.5 text-zinc-400">{e.staffName}</td>
                  <td className="p-3.5 text-right font-bold text-rose-400 text-sm tabular-nums">{formatPKR(e.amount)}</td>
                  <td className="p-3.5 text-right">
                    {currentUser.role === 'owner' && (
                      <button
                        type="button"
                        onClick={() => setExpenseToDelete(e)}
                        className="p-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-500 hover:text-rose-400 hover:border-rose-500 transition cursor-pointer"
                        title="Delete expense"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filteredExpenses.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-zinc-500">
                    No expense vouchers recorded for {periodBounds.label} matching current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Expense Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-[#161616] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
              <h3 className="text-sm font-bold font-cinzel text-white">Record Expense Voucher</h3>
              <button onClick={() => setIsModalOpen(false)} className="text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddExpense} className="space-y-3 text-xs">
              <div>
                <label className="block text-zinc-400 mb-1 font-bold">Expense Title *</label>
                <input
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  placeholder="e.g. Dry Cleaning for Sultana & Emerald Sets"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value as any })}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                  >
                    {categoriesList.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Amount (PKR) *</label>
                  <input
                    type="number"
                    required
                    value={formData.amount}
                    onChange={(e) => setFormData({ ...formData, amount: Number(e.target.value) })}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Date</label>
                  <input
                    type="date"
                    required
                    value={formData.date}
                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Payment Method</label>
                  <select
                    value={formData.paymentMethod}
                    onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value as any })}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="credit_card">Company Card</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Details / Notes</label>
                <textarea
                  rows={2}
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Additional details..."
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] text-black font-bold"
                >
                  Record Expense
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog
        isOpen={Boolean(expenseToDelete)}
        title="Delete Expense Voucher"
        itemName={expenseToDelete ? `${expenseToDelete.title} (${formatPKR(expenseToDelete.amount)})` : ''}
        message="Are you sure you want to permanently remove this expense record?"
        confirmLabel="Delete Expense"
        onCancel={() => setExpenseToDelete(null)}
        onConfirm={async () => {
          if (expenseToDelete) {
            await deleteExpense(expenseToDelete.id);
            setExpenseToDelete(null);
          }
        }}
      />
    </div>
  );
};
