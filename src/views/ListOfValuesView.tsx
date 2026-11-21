import React, { useMemo, useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { CollectionListValue, ListValueType } from '../types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  ListChecks,
  Plus,
  Search,
  Edit,
  Trash2,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  X,
  AlertCircle,
  CheckCircle2,
  Lock,
} from 'lucide-react';

const LIST_TYPE_OPTIONS: { id: ListValueType; label: string; hint: string }[] = [
  { id: 'section', label: 'Section', hint: 'e.g. BRIDAL, MEHNDI ARTICLES, PARTY WEAR, SAREE' },
  { id: 'category', label: 'Category', hint: 'e.g. LEHENGA, MAXI, SHARARA, SHERWANI' },
  { id: 'subcategory', label: 'Subcategory', hint: 'e.g. Velvet Lehenga, Pure Silk Maxi' },
  { id: 'brand', label: 'Brand / Company', hint: 'e.g. Boutique RSP Signature, Royal Studio' },
  { id: 'size', label: 'Size', hint: 'e.g. S, M, L, XL, Custom Tailored' },
  { id: 'color', label: 'Color', hint: 'e.g. Rose Pink, Deep Maroon, Emerald Green' },
  { id: 'invoice_item', label: 'Invoice items', hint: 'e.g. Double Dupatta, Face Veil, Heavy Can-Can' },
];

const LIST_TYPE_LABELS: Record<ListValueType, string> = {
  section: 'Section',
  category: 'Category',
  subcategory: 'Subcategory',
  brand: 'Brand / Company',
  size: 'Size',
  color: 'Color',
  invoice_item: 'Invoice items',
};

const ROWS_PER_PAGE = 8;

export const ListOfValuesView: React.FC = () => {
  const {
    listValues,
    addListValue,
    updateListValue,
    deleteListValue,
    products,
    bookings,
    sales,
    customOrders,
    language,
  } = useBoutique();

  // Add form states
  const [selectedListType, setSelectedListType] = useState<ListValueType>('invoice_item');
  const [newValue, setNewValue] = useState('');
  const [newPrintName, setNewPrintName] = useState('');
  const [formFeedback, setFormFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filter, search, sort & pagination
  const [filterListType, setFilterListType] = useState<'all' | ListValueType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<'default' | 'value' | 'printName' | 'assigned'>('default');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [currentPage, setCurrentPage] = useState(1);

  // Edit & delete states
  const [editingItem, setEditingItem] = useState<CollectionListValue | null>(null);
  const [editListType, setEditListType] = useState<ListValueType>('invoice_item');
  const [editValue, setEditValue] = useState('');
  const [editPrintName, setEditPrintName] = useState('');
  const [itemToDelete, setItemToDelete] = useState<CollectionListValue | null>(null);

  // Compute live Assigned To usage count across garments, bookings, sales & bespoke orders
  const assignedCounts = useMemo(() => {
    const map = new Map<string, number>();

    listValues.forEach((lv) => {
      const targetLower = lv.value.trim().toLowerCase();
      const printLower = (lv.printName || '').trim().toLowerCase();
      let count = 0;

      if (lv.listType === 'section') {
        count += products.filter(
          (p) =>
            (p.section || '').trim().toLowerCase() === targetLower ||
            (p.category || '').trim().toLowerCase() === targetLower
        ).length;
      } else if (lv.listType === 'category') {
        count += products.filter((p) => (p.category || '').trim().toLowerCase() === targetLower).length;
      } else if (lv.listType === 'subcategory') {
        count += products.filter((p) => (p.subcategory || '').trim().toLowerCase() === targetLower).length;
      } else if (lv.listType === 'brand') {
        count += products.filter((p) => (p.brand || '').trim().toLowerCase() === targetLower).length;
      } else if (lv.listType === 'size') {
        count += products.filter((p) => (p.size || '').trim().toLowerCase() === targetLower).length;
      } else if (lv.listType === 'color') {
        count += products.filter((p) => (p.color || '').trim().toLowerCase().includes(targetLower)).length;
      } else if (lv.listType === 'invoice_item') {
        const matchesAccessory = (accName?: string, accPrint?: string) => {
          const n = (accName || '').trim().toLowerCase();
          const pn = (accPrint || '').trim().toLowerCase();
          return (
            n === targetLower ||
            (printLower !== '' && n === printLower) ||
            pn === targetLower ||
            (printLower !== '' && pn === printLower)
          );
        };
        count += products.filter((p) => (p.accessories || []).some((a) => a.isIncluded && matchesAccessory(a.name, a.printName))).length;
        count += bookings.filter((b) => (b.accessories || []).some((a) => a.isIncluded && matchesAccessory(a.name, a.printName))).length;
        count += sales.filter((s) => (s.accessories || []).some((a) => a.isIncluded && matchesAccessory(a.name, a.printName))).length;
        count += customOrders.filter((c) => (c.accessories || []).some((a) => a.isIncluded && matchesAccessory(a.name, a.printName))).length;
      }

      map.set(lv.id, count);
    });

    return map;
  }, [listValues, products, bookings, sales, customOrders]);

  const filteredAndSortedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = listValues.filter((item) => {
      const matchesType = filterListType === 'all' || item.listType === filterListType;
      const matchesSearch =
        !q ||
        item.value.toLowerCase().includes(q) ||
        (item.printName || '').toLowerCase().includes(q) ||
        LIST_TYPE_LABELS[item.listType].toLowerCase().includes(q);
      return matchesType && matchesSearch;
    });

    if (sortBy === 'default') return filtered;

    return [...filtered].sort((a, b) => {
      let cmp = 0;
      if (sortBy === 'value') {
        cmp = a.value.localeCompare(b.value);
      } else if (sortBy === 'printName') {
        cmp = (a.printName || '').localeCompare(b.printName || '');
      } else if (sortBy === 'assigned') {
        cmp = (assignedCounts.get(a.id) || 0) - (assignedCounts.get(b.id) || 0);
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [listValues, filterListType, searchQuery, sortBy, sortDir, assignedCounts]);

  const totalRows = filteredAndSortedRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / ROWS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * ROWS_PER_PAGE;
  const endIndex = Math.min(startIndex + ROWS_PER_PAGE, totalRows);
  const pageRows = filteredAndSortedRows.slice(startIndex, endIndex);

  const toggleSort = (col: 'value' | 'printName' | 'assigned') => {
    if (sortBy === col) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(col);
      setSortDir('asc');
    }
    setCurrentPage(1);
  };

  const handleAddValue = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormFeedback(null);
    const trimmed = newValue.trim();
    if (!trimmed) {
      setFormFeedback({ type: 'error', text: 'Please enter a value before adding.' });
      return;
    }

    const exists = listValues.some(
      (item) => item.listType === selectedListType && item.value.trim().toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) {
      setFormFeedback({
        type: 'error',
        text: `"${trimmed}" already exists in ${LIST_TYPE_LABELS[selectedListType]}.`,
      });
      return;
    }

    await addListValue({
      listType: selectedListType,
      value: trimmed,
      printName: newPrintName.trim() || undefined,
    });

    setNewValue('');
    setNewPrintName('');
    setCurrentPage(1);
    setFormFeedback({
      type: 'success',
      text: `Added "${trimmed}" to ${LIST_TYPE_LABELS[selectedListType]}.`,
    });
  };

  const openEditModal = (item: CollectionListValue) => {
    setEditingItem(item);
    setEditListType(item.listType);
    setEditValue(item.value);
    setEditPrintName(item.printName || '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editValue.trim()) return;
    await updateListValue(editingItem.id, {
      listType: editListType,
      value: editValue.trim(),
      printName: editPrintName.trim(),
    });
    setEditingItem(null);
  };

  const activeHint = LIST_TYPE_OPTIONS.find((o) => o.id === selectedListType)?.hint || '';

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="pb-4 border-b border-zinc-800">
        <span className="text-[10px] font-bold uppercase tracking-widest text-[#C5A85C] font-cinzel block">
          COLLECTION SETUP
        </span>
        <h2 className="text-2xl font-bold font-cinzel text-[#DFCA95] mt-0.5">
          {language === 'ur' ? 'فہرستِ اقدار و کسٹم لوازمات (List of Values)' : 'List of Values'}
        </h2>
        <p className="text-xs text-zinc-400 mt-1">
          Manage reusable garment dropdown values and custom invoice accessories (like Double Dupatta, Face Veil, Can-Can) in one place.
        </p>
      </div>

      {/* Main Card */}
      <div className="rounded-2xl border border-zinc-800/90 bg-[#141518] p-5 sm:p-6 shadow-xl space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold font-cinzel text-white">List of Values</h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Add values once, then select them on garments or include custom accessories with bookings &amp; sales. A value can be deleted only when it is not in use.
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-[#C5A85C]/10 border border-[#C5A85C]/30 shrink-0">
            <ListChecks className="w-5 h-5 text-[#C5A85C]" />
          </div>
        </div>

        {/* Quick Add Form */}
        <form onSubmit={handleAddValue} className="space-y-3 p-4 rounded-xl border border-zinc-800 bg-[#101114]">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end text-xs">
            <div className="md:col-span-3">
              <label className="block text-zinc-300 font-semibold mb-1.5">List</label>
              <select
                value={selectedListType}
                onChange={(e) => {
                  setSelectedListType(e.target.value as ListValueType);
                  setFormFeedback(null);
                }}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-xs text-white focus:border-[#C5A85C] focus:outline-none cursor-pointer"
              >
                {LIST_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4">
              <label className="block text-zinc-300 font-semibold mb-1.5">New value *</label>
              <input
                type="text"
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder={activeHint}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <label className="block text-zinc-300 font-semibold mb-1.5">
                Name for print <span className="text-zinc-500 font-normal">(optional)</span>
              </label>
              <input
                type="text"
                value={newPrintName}
                onChange={(e) => setNewPrintName(e.target.value)}
                placeholder="e.g. Double Dupatta (Bridal)"
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] px-4 py-2.5 text-xs font-bold text-black hover:brightness-110 transition shadow-md cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add value</span>
              </button>
            </div>
          </div>

          {formFeedback && (
            <div
              className={`flex items-center gap-2 text-xs px-3 py-2 rounded-lg border ${
                formFeedback.type === 'success'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-rose-500/40 bg-rose-500/10 text-rose-300'
              }`}
            >
              {formFeedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0" />
              )}
              <span>{formFeedback.text}</span>
            </div>
          )}
        </form>

        {/* Search & Filter Row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search values or print names..."
                className="w-full rounded-xl border border-zinc-800 bg-[#101114] pl-9 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="text-zinc-400 whitespace-nowrap">Filter by list type</span>
              <select
                value={filterListType}
                onChange={(e) => {
                  setFilterListType(e.target.value as 'all' | ListValueType);
                  setCurrentPage(1);
                }}
                className="rounded-xl border border-zinc-800 bg-[#101114] px-3 py-2 text-xs text-zinc-200 focus:border-[#C5A85C] focus:outline-none cursor-pointer"
              >
                <option value="all">All lists</option>
                {LIST_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <span className="text-xs text-zinc-400 font-mono">
            {totalRows === 0
              ? 'Showing 0 rows'
              : `Showing ${startIndex + 1} to ${endIndex} of ${totalRows} rows`}
          </span>
        </div>

        {/* Table */}
        <div className="overflow-x-auto rounded-xl border border-zinc-800 bg-[#101114]">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#18191D] border-b border-zinc-800 text-[11px] uppercase tracking-wider text-zinc-400 font-cinzel">
              <tr>
                <th className="px-4 py-3">List</th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('value')}
                    className="inline-flex items-center gap-1 hover:text-[#DFCA95] cursor-pointer"
                  >
                    <span>Value</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('printName')}
                    className="inline-flex items-center gap-1 hover:text-[#DFCA95] cursor-pointer"
                  >
                    <span>Name for print</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleSort('assigned')}
                    className="inline-flex items-center gap-1 hover:text-[#DFCA95] cursor-pointer"
                  >
                    <span>Assigned to</span>
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {pageRows.map((item) => {
                const count = assignedCounts.get(item.id) || 0;
                const inUse = count > 0;
                return (
                  <tr key={item.id} className="hover:bg-[#17181D] transition">
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border ${
                          item.listType === 'invoice_item'
                            ? 'bg-[#C5A85C]/15 border-[#C5A85C]/40 text-[#DFCA95]'
                            : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                        }`}
                      >
                        {LIST_TYPE_LABELS[item.listType]}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-bold text-white">{item.value}</td>
                    <td className="px-4 py-3 text-zinc-300">{item.printName || '—'}</td>
                    <td className="px-4 py-3 font-mono text-zinc-300">{count}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(item)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 hover:text-white hover:border-[#C5A85C] transition cursor-pointer"
                        >
                          <Edit className="w-3 h-3" />
                          <span>Edit</span>
                        </button>

                        {inUse ? (
                          <button
                            type="button"
                            disabled
                            title={`In use across ${count} record(s). Remove assignments before deleting.`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-800 bg-zinc-900/50 text-zinc-600 cursor-not-allowed"
                          >
                            <Lock className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setItemToDelete(item)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 hover:border-rose-500/60 transition cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {pageRows.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-zinc-500">
                    No matching values found. Add a new value above or clear your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 text-xs">
          <span className="text-zinc-400">
            Page <strong className="text-white">{safePage}</strong> of <strong className="text-white">{totalPages}</strong>
          </span>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage(1)}
              className="p-1.5 rounded-lg border border-zinc-800 bg-[#101114] text-zinc-300 hover:border-[#C5A85C] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              title="First Page"
            >
              <ChevronsLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="p-1.5 rounded-lg border border-zinc-800 bg-[#101114] text-zinc-300 hover:border-[#C5A85C] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              title="Previous Page"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1)
              .filter((p) => p === 1 || p === totalPages || Math.abs(p - safePage) <= 1)
              .map((p, idx, arr) => (
                <React.Fragment key={p}>
                  {idx > 0 && arr[idx - 1] !== p - 1 && (
                    <span className="px-1 text-zinc-500">...</span>
                  )}
                  <button
                    type="button"
                    onClick={() => setCurrentPage(p)}
                    className={`min-w-[28px] h-7 px-2 rounded-lg border text-xs font-bold transition cursor-pointer ${
                      safePage === p
                        ? 'bg-[#C5A85C] border-[#C5A85C] text-black'
                        : 'border-zinc-800 bg-[#101114] text-zinc-300 hover:border-[#C5A85C]'
                    }`}
                  >
                    {p}
                  </button>
                </React.Fragment>
              ))}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="p-1.5 rounded-lg border border-zinc-800 bg-[#101114] text-zinc-300 hover:border-[#C5A85C] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              title="Next Page"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setCurrentPage(totalPages)}
              className="p-1.5 rounded-lg border border-zinc-800 bg-[#101114] text-zinc-300 hover:border-[#C5A85C] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
              title="Last Page"
            >
              <ChevronsRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Edit Modal */}
      {editingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#C5A85C]/40 bg-[#141518] p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <h3 className="text-sm font-bold font-cinzel text-[#DFCA95]">Edit List Value</h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div>
                <label className="block text-zinc-400 font-semibold mb-1">List Type</label>
                <select
                  value={editListType}
                  onChange={(e) => setEditListType(e.target.value as ListValueType)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                >
                  {LIST_TYPE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-zinc-400 font-semibold mb-1">Value *</label>
                <input
                  type="text"
                  required
                  value={editValue}
                  onChange={(e) => setEditValue(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-zinc-400 font-semibold mb-1">Name for print (optional)</label>
                <input
                  type="text"
                  value={editPrintName}
                  onChange={(e) => setEditPrintName(e.target.value)}
                  placeholder="Optional print label for customer invoice"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl border border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold hover:brightness-110 cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={Boolean(itemToDelete)}
        title="Delete List Value"
        itemName={itemToDelete?.value}
        message={`Are you sure you want to remove "${itemToDelete?.value}" from ${itemToDelete ? LIST_TYPE_LABELS[itemToDelete.listType] : 'this list'}?`}
        confirmLabel="Delete Value"
        onCancel={() => setItemToDelete(null)}
        onConfirm={async () => {
          if (itemToDelete) {
            await deleteListValue(itemToDelete.id);
            setItemToDelete(null);
          }
        }}
      />
    </div>
  );
};
