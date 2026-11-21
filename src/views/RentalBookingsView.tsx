import React, { useEffect, useMemo, useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { Booking, BookingStatus } from '../types';
import { InvoiceModal, InvoiceDocType } from '../components/InvoiceModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EditBookingModal } from '../components/EditBookingModal';
import { CloudImage } from '../components/CloudImage';
import { downloadCsvFile, getKarachiDateString } from '../lib/dateUtils';
import { downloadBookingsSchedulePdf } from '../lib/pdfExportUtils';
import {
  Calendar,
  Search,
  Filter,
  Eye,
  Printer,
  Share2,
  Phone,
  Shield,
  CreditCard,
  Truck,
  RotateCcw,
  Sparkles,
  CheckCircle,
  Clock,
  XCircle,
  AlertTriangle,
  Trash2,
  Banknote,
  Edit3,
  X,
  FileText,
  Download,
  CalendarClock,
  Shirt,
} from 'lucide-react';
import { Payment } from '../types';

interface RentalBookingsViewProps {
  presetFilter?: { filter: 'All' | 'pending_pickup' | 'returnable'; seq: number };
  onNewBookingClick: () => void;
  onHandoverClick: () => void;
  onReturnClick: () => void;
  onOpenBookingDetail: (bookingId: string) => void;
}

export const RentalBookingsView: React.FC<RentalBookingsViewProps> = ({
  presetFilter,
  onNewBookingClick,
  onHandoverClick,
  onReturnClick,
  onOpenBookingDetail,
}) => {
  const {
    bookings,
    products,
    getBookingItemsList,
    deleteBooking,
    collectPayment,
    getBookingCashSecurityHeld,
    getBookingRentalPaid,
    formatPKR,
    generateWhatsAppLink,
    settings,
    language,
  } = useBoutique();

  const [viewMode, setViewMode] = useState<'list' | 'dress_dates'>('list');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(presetFilter?.filter || 'All');

  useEffect(() => {
    if (presetFilter) {
      setStatusFilter(presetFilter.filter);
    }
  }, [presetFilter?.seq, presetFilter?.filter]);
  const [dateField, setDateField] = useState<'any' | 'deliveryDate' | 'eventDate' | 'expectedReturnDate'>('any');
  const [dateFilterMode, setDateFilterMode] = useState<'all' | 'today' | 'month' | 'custom'>('all');
  const [customDate, setCustomDate] = useState<string>('');
  const [balanceFilter, setBalanceFilter] = useState<'all' | 'due' | 'paid'>('all');

  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [bookingToEdit, setBookingToEdit] = useState<Booking | null>(null);
  const [bookingToDelete, setBookingToDelete] = useState<Booking | null>(null);
  const [editToast, setEditToast] = useState<string | null>(null);
  const [modalDocType, setModalDocType] = useState<InvoiceDocType>('booking_confirmation');
  const [isInvoiceOpen, setIsInvoiceOpen] = useState(false);

  // Collect Balance Modal
  const [collectTarget, setCollectTarget] = useState<Booking | null>(null);
  const [collectAmount, setCollectAmount] = useState<number>(0);
  const [collectMethod, setCollectMethod] = useState<Payment['method']>('cash');
  const [collectRef, setCollectRef] = useState('');
  const [collectNotes, setCollectNotes] = useState('');
  const [collectedPaymentReceipt, setCollectedPaymentReceipt] = useState<Payment | null>(null);

  const todayStr = getKarachiDateString();
  const monthPrefix = todayStr.slice(0, 7);

  const filteredBookings = bookings.filter((b) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      b.bookingNumber.toLowerCase().includes(q) ||
      b.customerName.toLowerCase().includes(q) ||
      b.customerPhone.toLowerCase().includes(q) ||
      (b.idCardNumberMasked || '').toLowerCase().includes(q) ||
      b.productName.toLowerCase().includes(q) ||
      Boolean(b.items?.some((item) => item.productName.toLowerCase().includes(q) || (item.category || '').toLowerCase().includes(q)));

    const matchesStatus =
      statusFilter === 'All'
        ? true
        : statusFilter === 'pending_pickup'
        ? ['confirmed', 'partially_paid', 'fully_paid', 'ready_for_pickup'].includes(b.status)
        : statusFilter === 'returnable'
        ? ['rented_out', 'overdue'].includes(b.status)
        : b.status === statusFilter;

    let matchesDate = true;
    if (dateFilterMode !== 'all') {
      const targetFields =
        dateField === 'any'
          ? [b.deliveryDate, b.eventDate, b.expectedReturnDate]
          : [b[dateField]];

      if (dateFilterMode === 'today') {
        matchesDate = targetFields.some((d) => d === todayStr);
      } else if (dateFilterMode === 'month') {
        matchesDate = targetFields.some((d) => d?.startsWith(monthPrefix));
      } else if (dateFilterMode === 'custom' && customDate) {
        matchesDate = targetFields.some((d) => d === customDate);
      }
    }

    const matchesBalance =
      balanceFilter === 'all'
        ? true
        : balanceFilter === 'due'
        ? b.remainingBalance > 0
        : b.remainingBalance === 0;

    return matchesSearch && matchesStatus && matchesDate && matchesBalance;
  });

  const hasActiveFilters =
    Boolean(search.trim()) || statusFilter !== 'All' || dateFilterMode !== 'all' || balanceFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setStatusFilter('All');
    setDateField('any');
    setDateFilterMode('all');
    setCustomDate('');
    setBalanceFilter('all');
  };

  const formatShortDate = (dateStr?: string): string => {
    if (!dateStr) return '—';
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
    if (!match) return dateStr;
    const d = new Date(`${match[1]}-${match[2]}-${match[3]}T00:00:00Z`);
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  };

  const dressBookedSchedules = useMemo(() => {
    const map = new Map<
      string,
      {
        productId: string;
        productName: string;
        productImage: string;
        sku?: string;
        category?: string;
        totalStock: number;
        bookings: Booking[];
      }
    >();

    const sourceBookings = filteredBookings
      .filter((b) => !['cancelled', 'returned'].includes(b.status))
      .slice()
      .sort((a, b) => (a.rentalStartDate || '').localeCompare(b.rentalStartDate || ''));

    sourceBookings.forEach((b) => {
      const seen = new Set<string>();
      getBookingItemsList(b).forEach((item) => {
        if (!item.productId || seen.has(item.productId)) return;
        seen.add(item.productId);
        const prod = products.find((p) => p.id === item.productId);
        const existing = map.get(item.productId);
        if (existing) {
          existing.bookings.push(b);
        } else {
          map.set(item.productId, {
            productId: item.productId,
            productName: prod?.name || item.productName,
            productImage: prod?.images?.[0] || item.productImage || '',
            sku: prod?.sku,
            category: prod?.category || item.category,
            totalStock: prod?.availableQuantity || 1,
            bookings: [b],
          });
        }
      });
    });

    return Array.from(map.values()).sort((a, b) =>
      (a.bookings[0]?.rentalStartDate || '').localeCompare(b.bookings[0]?.rentalStartDate || '')
    );
  }, [filteredBookings, products, getBookingItemsList]);

  const getStatusBadge = (status: BookingStatus) => {
    switch (status) {
      case 'confirmed':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">Confirmed</span>;
      case 'partially_paid':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">Partially Paid</span>;
      case 'fully_paid':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Fully Paid</span>;
      case 'ready_for_pickup':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">Ready for Pickup</span>;
      case 'rented_out':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D4AF37]/20 text-[#F1D78A] border border-[#D4AF37]/40">Rented Out</span>;
      case 'returned':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-700 text-zinc-300 border border-zinc-600">Returned</span>;
      case 'overdue':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse">Overdue</span>;
      case 'cancelled':
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-800 text-zinc-500">Cancelled</span>;
      default:
        return <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-zinc-800 text-zinc-300">{status}</span>;
    }
  };

  const handleOpenDoc = (booking: Booking, docType: InvoiceDocType) => {
    setSelectedBooking(booking);
    setModalDocType(docType);
    setIsInvoiceOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Title & Mode Switcher (Pickup <-> Return <-> All Bookings) */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3">
        <div>
          <h2 className="text-xl font-bold font-cinzel text-white">
            {statusFilter === 'pending_pickup'
              ? 'Bookings Ready for Pickup'
              : statusFilter === 'returnable'
              ? 'Bookings Out / Due for Return'
              : language === 'ur'
              ? 'کرائے کی تمام بکنگز'
              : 'Rental Bookings Management'}
          </h2>
          <p className="text-xs text-zinc-400">
            {statusFilter === 'pending_pickup'
              ? 'Select a booking below to collect remaining balance, save ID/cash security, and mark picked up.'
              : statusFilter === 'returnable'
              ? 'Select a booking below to inspect dress, charge any damage, return ID/cash security, and mark returned.'
              : 'Track client reservations, custom negotiated rates, delivery schedules, and official receipts.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center rounded-xl border border-zinc-800 bg-[#141414] p-1">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#D4AF37] text-black font-bold'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              Bookings List
            </button>
            <button
              type="button"
              onClick={() => setViewMode('dress_dates')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                viewMode === 'dress_dates'
                  ? 'bg-[#D4AF37] text-black font-bold'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              <CalendarClock className="w-3.5 h-3.5" />
              <span>Booked Dress Dates ({dressBookedSchedules.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const rows: unknown[][] = [
                [`${settings.businessName || 'BOUTIQUE RSP'} - BOOKINGS SCHEDULE`],
                ['Filter', statusFilter, 'Generated Date (PKT)', todayStr],
                [],
                ['Booking #', 'Client', 'Phone', 'Dress(es)', 'Pickup', 'Event', 'Return', 'Net Total', 'Paid', 'Remaining', 'Status'],
                ...filteredBookings.map((b) => [
                  b.bookingNumber,
                  b.customerName,
                  b.customerPhone,
                  b.productName,
                  b.deliveryDate,
                  b.eventDate,
                  b.expectedReturnDate,
                  b.negotiatedRentalPrice + (b.additionalCharges || 0) - (b.discount || 0),
                  b.advancePaid,
                  b.remainingBalance,
                  b.status,
                ]),
              ];
              const brandSlug = (settings.businessName || 'boutique-rsp').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
              downloadCsvFile(`${brandSlug || 'boutique-rsp'}-bookings-${todayStr}.csv`, rows);
            }}
            className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:text-white hover:border-[#D4AF37] transition cursor-pointer"
            title="Export filtered bookings schedule to CSV"
          >
            <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadBookingsSchedulePdf({
                bookings: filteredBookings,
                settings,
                filterLabel:
                  statusFilter === 'pending_pickup'
                    ? 'Ready for Pickup'
                    : statusFilter === 'returnable'
                    ? 'Due for Return'
                    : statusFilter === 'All'
                    ? 'All Bookings'
                    : statusFilter.replace(/_/g, ' ').toUpperCase(),
              })
            }
            className="flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/50 bg-[#18191D] px-3.5 py-2 text-xs font-bold text-[#F1D78A] hover:bg-[#D4AF37]/15 transition cursor-pointer"
            title="Download filtered dispatch / return schedule as PDF"
          >
            <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Export PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('pending_pickup')}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              statusFilter === 'pending_pickup'
                ? 'bg-amber-400 text-black shadow-lg'
                : 'border border-amber-500/40 bg-[#16171B] text-amber-300 hover:bg-amber-500/10'
            }`}
          >
            <Truck className="w-3.5 h-3.5" />
            <span>
              Pickup Ready (
              {bookings.filter((b) => ['confirmed', 'partially_paid', 'fully_paid', 'ready_for_pickup'].includes(b.status)).length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setStatusFilter('returnable')}
            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition cursor-pointer ${
              statusFilter === 'returnable'
                ? 'bg-emerald-400 text-black shadow-lg'
                : 'border border-emerald-500/40 bg-[#16171B] text-emerald-300 hover:bg-emerald-500/10'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>
              Return Ready ({bookings.filter((b) => ['rented_out', 'overdue'].includes(b.status)).length})
            </span>
          </button>

          <button
            onClick={onNewBookingClick}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] px-4 py-2 text-xs font-bold text-black hover:brightness-110 transition shadow-lg cursor-pointer"
          >
            <span>+ Create New Booking</span>
          </button>
        </div>
      </div>

      {/* Search and Comprehensive Filters */}
      <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2.5 items-center">
          {/* Text search */}
          <div className="relative lg:col-span-4">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find by booking #, name, phone, ID card, or dress..."
              className="w-full rounded-xl border border-zinc-800 bg-[#1A1A1A] pl-9 pr-3 py-2 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          {/* Date Field selector */}
          <div className="lg:col-span-2">
            <select
              value={dateField}
              onChange={(e) => setDateField(e.target.value as any)}
              className="w-full rounded-xl border border-zinc-800 bg-[#1A1A1A] px-2.5 py-2 text-xs text-zinc-200 focus:border-[#D4AF37] focus:outline-none"
              title="Filter by Date Type"
            >
              <option value="any">Any Date</option>
              <option value="deliveryDate">Pickup Date</option>
              <option value="eventDate">Event Date</option>
              <option value="expectedReturnDate">Return Date</option>
            </select>
          </div>

          {/* Date Preset selector */}
          <div className="lg:col-span-2">
            <select
              value={dateFilterMode}
              onChange={(e) => setDateFilterMode(e.target.value as any)}
              className="w-full rounded-xl border border-zinc-800 bg-[#1A1A1A] px-2.5 py-2 text-xs text-zinc-200 focus:border-[#D4AF37] focus:outline-none"
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="month">This Month</option>
              <option value="custom">Specific Date</option>
            </select>
          </div>

          {dateFilterMode === 'custom' && (
            <div className="lg:col-span-2">
              <input
                type="date"
                value={customDate}
                onChange={(e) => setCustomDate(e.target.value)}
                className="w-full rounded-xl border border-[#D4AF37]/50 bg-[#1A1A1A] px-2.5 py-2 text-xs text-white focus:outline-none"
              />
            </div>
          )}

          {/* Balance filter */}
          <div className={dateFilterMode === 'custom' ? 'lg:col-span-2' : 'lg:col-span-2'}>
            <select
              value={balanceFilter}
              onChange={(e) => setBalanceFilter(e.target.value as any)}
              className="w-full rounded-xl border border-zinc-800 bg-[#1A1A1A] px-2.5 py-2 text-xs text-zinc-200 focus:border-[#D4AF37] focus:outline-none"
            >
              <option value="all">All Balances</option>
              <option value="due">Pending Balance Due</option>
              <option value="paid">Fully Paid</option>
            </select>
          </div>

          {dateFilterMode !== 'custom' && (
            <div className="lg:col-span-2 flex items-center justify-end gap-2 text-[11px] text-zinc-400">
              <span>
                Showing <strong className="text-[#F1D78A]">{filteredBookings.length}</strong> of {bookings.length}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-2 py-1 rounded-lg border border-zinc-700 text-zinc-300 hover:text-white cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          )}
        </div>

        {/* Status Filter Pills */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-zinc-800/80">
          <div className="flex flex-wrap gap-1.5">
            {[
              { id: 'All', label: `All (${bookings.length})` },
              {
                id: 'pending_pickup',
                label: `Ready for Pickup (${bookings.filter((b) => ['confirmed', 'partially_paid', 'fully_paid', 'ready_for_pickup'].includes(b.status)).length})`,
              },
              {
                id: 'returnable',
                label: `Due for Return (${bookings.filter((b) => ['rented_out', 'overdue'].includes(b.status)).length})`,
              },
              {
                id: 'overdue',
                label: `Overdue (${bookings.filter((b) => b.status === 'overdue').length})`,
              },
              {
                id: 'returned',
                label: `Returned (${bookings.filter((b) => b.status === 'returned').length})`,
              },
              {
                id: 'cancelled',
                label: `Cancelled (${bookings.filter((b) => b.status === 'cancelled').length})`,
              },
            ].map((st) => (
              <button
                key={st.id}
                onClick={() => setStatusFilter(st.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                  statusFilter === st.id
                    ? 'bg-[#D4AF37] text-black font-bold'
                    : 'bg-[#181818] border border-zinc-800 text-zinc-300 hover:text-white'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {dateFilterMode === 'custom' && (
            <div className="flex items-center gap-2 text-[11px] text-zinc-400">
              <span>
                Showing <strong className="text-[#F1D78A]">{filteredBookings.length}</strong> of {bookings.length}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-2 py-1 rounded-lg border border-zinc-700 text-zinc-300 hover:text-white cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {viewMode === 'dress_dates' ? (
        <div className="space-y-3">
          {dressBookedSchedules.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-12 text-center text-zinc-400">
              <Shirt className="w-10 h-10 mx-auto text-zinc-600 mb-2" />
              <p className="text-sm">No active or upcoming booked dress dates match your current filters.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {dressBookedSchedules.map((entry) => (
                <div
                  key={entry.productId}
                  className="rounded-2xl border border-zinc-800 bg-[#141414] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-3 pb-3 border-b border-zinc-800">
                    <div className="flex items-center gap-3 min-w-0">
                      <CloudImage
                        src={entry.productImage}
                        alt={entry.productName}
                        className="w-12 h-12 rounded-xl object-cover border border-zinc-700 shrink-0"
                      />
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-white truncate">
                          {entry.productName}
                        </h3>
                        <p className="text-[11px] text-zinc-400">
                          {entry.category || 'Bridal'}
                          {entry.sku ? ` • ${entry.sku}` : ''} • Stock: {entry.totalStock} pc(s)
                        </p>
                      </div>
                    </div>
                    <span className="text-xs font-bold text-[#F1D78A] shrink-0">
                      {entry.bookings.length} Booking{entry.bookings.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  <div className="space-y-2">
                    {entry.bookings.map((b) => (
                      <div
                        key={b.id}
                        className="rounded-xl border border-zinc-800/90 bg-[#1A1A1E] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="font-mono font-bold text-amber-300">
                              {b.bookingNumber}
                            </span>
                            <span className="text-zinc-600">•</span>
                            <span className="font-bold text-white truncate">{b.customerName}</span>
                            <span className="text-zinc-500 font-mono text-[11px]">
                              {b.customerPhone}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono tabular-nums text-zinc-300">
                            <span>Start: {formatShortDate(b.rentalStartDate)}</span>
                            <span>Pickup: {formatShortDate(b.deliveryDate)}</span>
                            <span className="text-amber-300 font-semibold">
                              Event: {formatShortDate(b.eventDate)}
                            </span>
                            <span className="text-white font-semibold">
                              Return: {formatShortDate(b.expectedReturnDate)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {getStatusBadge(b.status)}
                          <button
                            type="button"
                            onClick={() => onOpenBookingDetail(b.id)}
                            className="px-2.5 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 hover:border-[#D4AF37] text-[11px] font-bold text-[#F1D78A] cursor-pointer"
                          >
                            Open
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <>
          {/* Bookings Table */}
          <div className="rounded-2xl border border-zinc-800 bg-[#141414] overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#1A1A1A] text-[#F1D78A] uppercase font-cinzel text-[11px] border-b border-zinc-800">
                  <tr>
                    <th className="p-3.5">Booking Details</th>
                    <th className="p-3.5">Client Info</th>
                    <th className="p-3.5">Schedule</th>
                    <th className="p-3.5 text-right">Agreed Rate</th>
                    <th className="p-3.5 text-right">Balance Due</th>
                    <th className="p-3.5 text-center">Status</th>
                    <th className="p-3.5 text-right">Documents</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80">
                  {filteredBookings.map((b) => {
                    const cashHeld = getBookingCashSecurityHeld(b.id);
                    const secLabel =
                      b.idCardStatus === 'returned'
                        ? 'ID Returned'
                        : b.idCardStatus === 'held_by_studio'
                        ? cashHeld > 0
                          ? `ID Held + ${formatPKR(cashHeld)}`
                          : 'ID Card Held'
                        : b.holdOriginalIdCard
                        ? cashHeld > 0
                          ? `ID at Pickup + ${formatPKR(cashHeld)}`
                          : 'ID Expected at Pickup'
                        : cashHeld > 0
                        ? `Cash Held: ${formatPKR(cashHeld)}`
                        : 'Security: Collect at Pickup';

                    return (
                    <tr key={b.id} className="hover:bg-[#1A1A1A]/70 transition">
                      {/* Dress & Booking # (Click to open Counter Detail View) */}
                      <td
                        className="p-3.5 cursor-pointer group"
                        onClick={() => onOpenBookingDetail(b.id)}
                      >
                        <div className="flex items-center gap-3">
                          <img
                            src={b.productImage || 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=200&q=80'}
                            alt={b.productName}
                            className="w-10 h-10 object-cover rounded-lg border border-zinc-700"
                          />
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-mono font-bold text-amber-300 text-[11px] group-hover:underline">
                                {b.bookingNumber}
                              </span>
                              {(b.items?.length || 0) > 1 && (
                                <span className="px-1.5 py-0.5 rounded bg-[#D4AF37]/15 border border-[#D4AF37]/40 text-[#F1D78A] text-[9px] font-bold">
                                  {b.items!.length} items • {b.quantity || b.items!.length} pcs
                                </span>
                              )}
                            </div>
                            <p className="font-bold text-white line-clamp-1 group-hover:text-[#F1D78A] transition">{b.productName}</p>
                            <span className="text-[10px] text-zinc-400 font-mono">
                              {secLabel}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Customer */}
                      <td className="p-3.5">
                        <p className="font-bold text-white">{b.customerName}</p>
                        <p className="text-[11px] text-zinc-400 font-mono">{b.customerPhone}</p>
                        <p className="text-[10px] text-zinc-500 line-clamp-1">{b.customerAddress}</p>
                      </td>

                      {/* Schedule */}
                      <td className="p-3.5">
                        <div className="space-y-0.5 text-[11px]">
                          <p className="text-zinc-300">
                            Pickup: <strong className="text-white">{b.deliveryDate}</strong>
                          </p>
                          <p className="text-amber-400">
                            Event: <strong>{b.eventDate}</strong>
                          </p>
                          <p className="text-zinc-400">
                            Return: <strong className="text-zinc-200">{b.expectedReturnDate}</strong>
                          </p>
                        </div>
                      </td>

                      {/* Pricing */}
                      <td className="p-3.5 text-right">
                        <p className="font-bold text-[#F1D78A] text-sm">
                          {formatPKR(Math.max(0, b.negotiatedRentalPrice + (b.additionalCharges || 0) - (b.discount || 0)))}
                        </p>
                        {(b.discount || 0) > 0 ? (
                          <span className="text-[10px] text-zinc-400">
                            Rent {formatPKR(b.negotiatedRentalPrice)} - Disc {formatPKR(b.discount)}
                          </span>
                        ) : (
                          <span className="text-[10px] text-zinc-500 line-through">
                            Cat: {formatPKR(b.defaultRentalPrice)}
                          </span>
                        )}
                        <p className="text-[10px] text-emerald-400 font-medium">
                          Adv Paid: {formatPKR(getBookingRentalPaid(b.id))}
                        </p>
                      </td>

                      {/* Balance */}
                      <td className="p-3.5 text-right">
                        <p className={`font-bold ${b.remainingBalance > 0 ? 'text-amber-300' : 'text-zinc-500'}`}>
                          {formatPKR(b.remainingBalance)}
                        </p>
                        <span className="text-[9px] text-zinc-500">
                          {b.remainingBalance === 0 ? 'Cleared' : 'Due at pickup'}
                        </span>
                      </td>

                      {/* Status Badge */}
                      <td className="p-3.5 text-center">{getStatusBadge(b.status)}</td>

                      {/* Actions / Invoice Modal Trigger */}
                      <td className="p-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setBookingToEdit(b)}
                            className="flex items-center gap-1 px-2 py-1 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-[#D4AF37] hover:text-[#F1D78A] text-[10px] font-bold transition cursor-pointer"
                            title="Edit Booking Details (Dates, Client, Dress, Price, Accessories)"
                          >
                            <Edit3 className="w-3 h-3" />
                            <span>Edit</span>
                          </button>

                          <button
                            onClick={() => handleOpenDoc(b, 'booking_confirmation')}
                            className="p-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-[#D4AF37] hover:text-[#F1D78A] transition cursor-pointer"
                            title="Print / View Booking Confirmation"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>

                          <a
                            href={generateWhatsAppLink(
                              b.customerPhone,
                              `Assalam-o-Alaikum ${b.customerName}! Your booking ${b.bookingNumber} for ${b.productName} is confirmed at ${settings.businessName}. Pickup Date: ${b.deliveryDate}. Agreed Rental: ${formatPKR(b.negotiatedRentalPrice)}, Advance: ${formatPKR(b.advancePaid)}, Remaining: ${formatPKR(b.remainingBalance)}. Thank you!`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-emerald-400 hover:border-emerald-500 transition cursor-pointer"
                            title="Send confirmation via WhatsApp"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                          </a>

                          {b.remainingBalance > 0 && b.status !== 'cancelled' && (
                            <button
                              type="button"
                              onClick={() => {
                                setCollectTarget(b);
                                setCollectAmount(b.remainingBalance);
                                setCollectMethod('cash');
                                setCollectRef('');
                                setCollectNotes('');
                              }}
                              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30 text-[10px] font-bold transition cursor-pointer"
                              title="Collect installment / pending balance"
                            >
                              <Banknote className="w-3 h-3" />
                              <span>Collect</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => onOpenBookingDetail(b.id)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer flex items-center gap-1 ${
                              b.status === 'rented_out' || b.status === 'overdue'
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                : b.status === 'returned'
                                ? 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700'
                                : 'bg-[#D4AF37] hover:bg-[#AA7C11] text-black'
                            }`}
                            title="Open Booking Counter: Payment, Security Deposit, Pickup & Return"
                          >
                            <Eye className="w-3 h-3" />
                            <span>
                              {b.status === 'rented_out' || b.status === 'overdue'
                                ? 'Return & Settle'
                                : b.status === 'returned'
                                ? 'Details'
                                : 'Pickup & Security'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setBookingToDelete(b)}
                            className="p-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-rose-400 hover:border-rose-500 transition cursor-pointer"
                            title="Remove booking"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {filteredBookings.length === 0 && (
            <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-12 text-center text-zinc-400">
              <Calendar className="w-10 h-10 mx-auto text-zinc-600 mb-2" />
              <p className="text-sm">No bookings match the selected criteria.</p>
            </div>
          )}
        </>
      )}

      {/* Official Document Invoice Modal */}
      {selectedBooking && (
        <InvoiceModal
          isOpen={isInvoiceOpen}
          onClose={() => {
            setIsInvoiceOpen(false);
            setCollectedPaymentReceipt(null);
          }}
          docType={modalDocType}
          booking={selectedBooking}
          payment={collectedPaymentReceipt || undefined}
        />
      )}

      {/* Collect Installment / Balance Modal */}
      {collectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#D4AF37]/40 bg-[#141414] p-6 space-y-4 text-xs text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h3 className="text-sm font-bold font-cinzel text-[#F1D78A]">Collect Rental Balance / Installment</h3>
                <p className="text-[11px] text-zinc-400">
                  {collectTarget.bookingNumber} • {collectTarget.customerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#1A1A1A] border border-zinc-800 flex justify-between items-center">
              <span className="text-zinc-400">Pending Balance Due:</span>
              <span className="font-mono font-bold text-amber-300 text-sm">
                {formatPKR(collectTarget.remainingBalance)}
              </span>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await collectPayment({
                  targetType: 'booking',
                  targetId: collectTarget.id,
                  amount: collectAmount,
                  method: collectMethod,
                  transactionRef: collectRef,
                  notes: collectNotes,
                });
                if (res.success && res.payment) {
                  const updatedBooking: Booking = {
                    ...collectTarget,
                    advancePaid: collectTarget.advancePaid + res.payment.amount,
                    remainingBalance: Math.max(0, collectTarget.remainingBalance - res.payment.amount),
                  };
                  setCollectTarget(null);
                  setCollectedPaymentReceipt(res.payment);
                  setSelectedBooking(updatedBooking);
                  setModalDocType(updatedBooking.remainingBalance === 0 ? 'final_payment_receipt' : 'advance_receipt');
                  setIsInvoiceOpen(true);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-zinc-400 mb-1">Amount Received (PKR) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={collectTarget.remainingBalance}
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(Number(e.target.value))}
                  className="w-full rounded-xl border border-zinc-700 bg-[#1B1B1B] p-2.5 text-emerald-300 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">Method</label>
                  <select
                    value={collectMethod}
                    onChange={(e) => setCollectMethod(e.target.value as Payment['method'])}
                    className="w-full rounded-xl border border-zinc-700 bg-[#1B1B1B] p-2.5 text-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank Transfer / Raast</option>
                    <option value="easypaisa">EasyPaisa</option>
                    <option value="jazzcash">JazzCash</option>
                    <option value="credit_card">Credit / Debit Card</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Ref / Slip #</label>
                  <input
                    type="text"
                    value={collectRef}
                    onChange={(e) => setCollectRef(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-zinc-700 bg-[#1B1B1B] p-2.5 text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Notes</label>
                <input
                  type="text"
                  value={collectNotes}
                  onChange={(e) => setCollectNotes(e.target.value)}
                  placeholder="Installment received before pickup..."
                  className="w-full rounded-xl border border-zinc-700 bg-[#1B1B1B] p-2.5 text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCollectTarget(null)}
                  className="px-4 py-2 rounded-xl border border-zinc-700 text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] text-black font-bold cursor-pointer"
                >
                  Record &amp; Print Receipt
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <EditBookingModal
        isOpen={Boolean(bookingToEdit)}
        booking={bookingToEdit}
        onClose={() => setBookingToEdit(null)}
        onSaved={(updated) => {
          setEditToast(`Booking ${updated.bookingNumber} updated successfully.`);
          setTimeout(() => setEditToast(null), 4500);
        }}
      />

      {editToast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-xl px-4 py-3 text-xs font-bold shadow-2xl border bg-emerald-700 text-white border-emerald-500">
          <span>{editToast}</span>
          <button type="button" onClick={() => setEditToast(null)} className="opacity-80 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(bookingToDelete)}
        title="Remove Rental Booking"
        itemName={bookingToDelete ? `${bookingToDelete.bookingNumber} — ${bookingToDelete.customerName}` : ''}
        message="Are you sure you want to remove this rental booking? Any linked delivery/return reminders will also be cleared."
        confirmLabel="Remove Booking"
        onCancel={() => setBookingToDelete(null)}
        onConfirm={async () => {
          if (bookingToDelete) {
            await deleteBooking(bookingToDelete.id);
            setBookingToDelete(null);
          }
        }}
      />
    </div>
  );
};
