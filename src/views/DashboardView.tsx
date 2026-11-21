import React, { useEffect, useMemo, useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { NavTab } from '../components/Sidebar';
import { CoutureAtelierCanvas } from '../components/CoutureAtelierCanvas';
import { Couture3DModal } from '../components/Couture3DModal';
import { getKarachiDateString, addDaysToDateStr, diffDaysDateStr } from '../lib/dateUtils';
import {
  Shirt,
  Calendar,
  CreditCard,
  DollarSign,
  ShieldAlert,
  Users,
  TrendingUp,
  AlertCircle,
  Truck,
  RotateCcw,
  Scissors,
  ShoppingBag,
  Crown,
  ArrowUpRight,
  Receipt,
  CheckCircle2,
  Clock,
  Edit3,
  MessageCircle,
  Box,
} from 'lucide-react';

interface DashboardViewProps {
  setActiveTab: (tab: NavTab) => void;
  onOpenBookingsFilter?: (filter: 'All' | 'pending_pickup' | 'returnable') => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({ setActiveTab, onOpenBookingsFilter }) => {
  const { products, categories, bookings, payments, sales, expenses, customers, customOrders, getBookingCashSecurityHeld, formatPKR, generateWhatsAppLink, settings, language } = useBoutique();
  const [show3DShowcase, setShow3DShowcase] = useState(false);
  const [bannerCycleIdx, setBannerCycleIdx] = useState(0);

  const showcase3D = settings.showcase3D;
  const is3DEnabled = showcase3D?.enabled !== false;

  const connectedDresses = useMemo(() => {
    if (!showcase3D || showcase3D.connectAllCategories !== false) {
      return products;
    }
    const allowed = new Set((showcase3D.connectedCategories || []).map((c) => c.toLowerCase()));
    const filtered = products.filter((p) => allowed.has((p.category || '').toLowerCase()));
    return filtered.length > 0 ? filtered : products;
  }, [products, showcase3D]);

  useEffect(() => {
    if (!is3DEnabled || showcase3D?.autoCycleDresses === false || connectedDresses.length <= 1) return;
    const ms = Math.max(4000, (showcase3D?.cycleIntervalSeconds || 6) * 1000);
    const id = window.setInterval(() => {
      setBannerCycleIdx((i) => (i + 1) % connectedDresses.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [is3DEnabled, showcase3D?.autoCycleDresses, showcase3D?.cycleIntervalSeconds, connectedDresses.length]);

  const featuredBannerDress =
    connectedDresses[bannerCycleIdx % Math.max(1, connectedDresses.length)] || null;

  // Dynamic calculations from real database records
  const totalProducts = products.length;
  const availableDresses = products.filter((p) => p.status === 'available').length;
  const currentlyRented = products.filter((p) => p.status === 'rented').length;

  const todayStr = getKarachiDateString();
  const tomorrowStr = addDaysToDateStr(todayStr, 1);

  const todayBookings = bookings.filter((b) => b.createdAt.startsWith(todayStr)).length;
  const pickupReadyCount = bookings.filter((b) =>
    ['confirmed', 'partially_paid', 'fully_paid', 'ready_for_pickup'].includes(b.status)
  ).length;
  const returnReadyCount = bookings.filter((b) =>
    ['rented_out', 'overdue'].includes(b.status)
  ).length;
  const upcomingBookings = pickupReadyCount;

  // Revenues calculated from payments ledger
  const todayRentalPayments = payments
    .filter((p) => p.date === todayStr && ['advance', 'remaining_rental', 'late_fee', 'damage_deduction', 'custom_advance'].includes(p.type))
    .reduce((sum, p) => sum + p.amount, 0);

  const todaySalesRevenue = payments
    .filter((p) => p.date === todayStr && ['sale_full', 'sale_partial', 'custom_balance'].includes(p.type))
    .reduce((sum, p) => sum + p.amount, 0);

  // Current month revenue
  const currentMonth = todayStr.slice(0, 7);
  const monthlyRentalRevenue = payments
    .filter((p) => p.date.startsWith(currentMonth) && ['advance', 'remaining_rental', 'late_fee', 'damage_deduction', 'custom_advance'].includes(p.type))
    .reduce((sum, p) => sum + p.amount, 0);

  const monthlySalesRevenue = payments
    .filter((p) => p.date.startsWith(currentMonth) && ['sale_full', 'sale_partial', 'custom_balance'].includes(p.type))
    .reduce((sum, p) => sum + p.amount, 0);

  const monthlyTotalRevenue = monthlyRentalRevenue + monthlySalesRevenue;

  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);

  // Pending customer payments
  const pendingCustomerPayments = bookings
    .filter((b) => !['cancelled', 'returned'].includes(b.status))
    .reduce((sum, b) => sum + b.remainingBalance, 0);

  // Overdue returns (Asia/Karachi calendar date check)
  const overdueReturns = bookings.filter((b) => {
    if (b.status === 'overdue') return true;
    if (b.status !== 'rented_out') return false;
    return Boolean(b.expectedReturnDate && b.expectedReturnDate < todayStr);
  }).length;

  // Security deposits currently held across active rentals (strictly kept separate from revenue & excludes forfeited damage deductions!)
  const securityDepositsHeld = bookings
    .filter((b) => !['returned', 'cancelled'].includes(b.status))
    .reduce((sum, b) => sum + getBookingCashSecurityHeld(b.id), 0);

  const totalCustomersCount = customers.length;

  // Estimated Net Profit (Actual rental & sales revenue - Expenses)
  const totalRentalEarned = payments
    .filter((p) => ['advance', 'remaining_rental', 'late_fee', 'damage_deduction', 'custom_advance'].includes(p.type))
    .reduce((sum, p) => sum + p.amount, 0);
  const totalSalesEarned = payments
    .filter((p) => ['sale_full', 'sale_partial', 'custom_balance'].includes(p.type))
    .reduce((sum, p) => sum + p.amount, 0);
  const estimatedNetProfit = totalRentalEarned + totalSalesEarned - totalExpenses;

  // Pending preparations for upcoming deliveries
  const pendingPreparations = bookings.filter((b) => {
    if (b.status === 'rented_out' || b.status === 'returned' || b.status === 'cancelled') return false;
    const checklist = b.preparationChecklist;
    return !checklist || Object.values(checklist).some((v) => !v);
  });

  // Counter Priority Queues: Pickups Due Today/Tomorrow, Returns Due/Overdue, Top Pending Balances
  const pickupsDueSoon = bookings
    .filter(
      (b) =>
        ['confirmed', 'partially_paid', 'fully_paid', 'ready_for_pickup'].includes(b.status) &&
        b.deliveryDate &&
        b.deliveryDate <= tomorrowStr
    )
    .sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate));

  const returnsUrgent = bookings
    .filter(
      (b) =>
        ['rented_out', 'overdue'].includes(b.status) &&
        b.expectedReturnDate &&
        b.expectedReturnDate <= todayStr
    )
    .sort((a, b) => a.expectedReturnDate.localeCompare(b.expectedReturnDate));

  const topBalanceDueBookings = bookings
    .filter((b) => !['returned', 'cancelled'].includes(b.status) && b.remainingBalance > 0)
    .sort((a, b) => b.remainingBalance - a.remainingBalance);

  return (
    <div className="space-y-8">
      {/* Welcome Banner with Live 3D Atelier Sculpture Backdrop */}
      <div className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/35 bg-[#0D0E12] p-6 sm:p-8 min-h-[156px]">
        {is3DEnabled && (
          <div className="hidden md:block absolute inset-y-0 right-0 w-1/2 pointer-events-none opacity-90">
            <CoutureAtelierCanvas
              variant="banner"
              fabricPalette="crimson"
              dressCategory={featuredBannerDress?.category || showcase3D?.defaultCategory}
              dressColor={featuredBannerDress?.color}
            />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0D0E12] via-[#101116]/90 to-transparent pointer-events-none" />

        <div className="relative z-10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-[#D4AF37]" />
              <h2 className="text-xl sm:text-2xl font-black font-cinzel text-gold-gradient">
                {settings.businessName || 'BOUTIQUE RSP'} EXECUTIVE DASHBOARD
              </h2>
            </div>
            <p className="text-xs text-zinc-400 mt-1 max-w-xl">
              Live bridal couture operations, rental schedule, customer pricing negotiations, escrow security deposits, and net profit ledger.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShow3DShowcase(true)}
              className="flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/70 bg-[#171510]/95 px-3.5 py-2 text-xs font-bold text-[#F1D78A] hover:bg-[#D4AF37]/20 transition cursor-pointer"
              title="Launch Interactive 360° 3D Bridal Couture Atelier"
            >
              <Box className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>3D Atelier</span>
            </button>
            <button
              onClick={() => setActiveTab('new_booking')}
              className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] px-4 py-2 text-xs font-bold text-black hover:brightness-110 transition shadow-lg cursor-pointer"
            >
              <span>+ New Booking</span>
            </button>
            <button
              onClick={() => setActiveTab('new_sale')}
              className="flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/60 bg-[#16171B] px-3.5 py-2 text-xs font-bold text-[#F1D78A] hover:bg-[#202020] transition cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>+ New Sale</span>
            </button>
            <button
              onClick={() => setActiveTab('custom_orders')}
              className="flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/40 bg-[#141414] px-3.5 py-2 text-xs font-semibold text-[#F1D78A] hover:bg-[#202020] transition cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Custom Orders</span>
            </button>
            <button
              onClick={() => (onOpenBookingsFilter ? onOpenBookingsFilter('All') : setActiveTab('bookings'))}
              className="flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/50 bg-[#16171B] px-3.5 py-2 text-xs font-bold text-[#F1D78A] hover:bg-[#202020] transition cursor-pointer"
              title="Open all bookings to search, filter, edit, mark pickup, or process return"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Edit Booking</span>
            </button>
            <button
              onClick={() => (onOpenBookingsFilter ? onOpenBookingsFilter('pending_pickup') : setActiveTab('bookings'))}
              className="flex items-center gap-1.5 rounded-xl border border-amber-500/50 bg-[#16171B] px-3.5 py-2 text-xs font-bold text-amber-300 hover:bg-amber-500/10 transition cursor-pointer"
              title="Open only bookings ready for pickup (collect balance, security & mark picked up)"
            >
              <Truck className="w-3.5 h-3.5 text-amber-400" />
              <span>Pickup ({pickupReadyCount})</span>
            </button>
            <button
              onClick={() => (onOpenBookingsFilter ? onOpenBookingsFilter('returnable') : setActiveTab('bookings'))}
              className="flex items-center gap-1.5 rounded-xl border border-emerald-500/50 bg-[#16171B] px-3.5 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/10 transition cursor-pointer"
              title="Open only bookings out with customers ready for return & damage/security settlement"
            >
              <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
              <span>Return ({returnReadyCount})</span>
            </button>
          </div>
        </div>
      </div>

      {/* 14 Primary Live Statistics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        {/* Total Products */}
        <div className="rounded-xl border border-zinc-800 bg-[#141414] p-3.5 hover:border-[#D4AF37]/40 transition">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Total Products</span>
            <Shirt className="w-3.5 h-3.5 text-[#D4AF37]" />
          </div>
          <p className="text-lg font-bold text-white font-cinzel">{totalProducts}</p>
          <span className="text-[10px] text-zinc-500">In boutique catalog</span>
        </div>

        {/* Available Dresses */}
        <div className="rounded-xl border border-zinc-800 bg-[#141414] p-3.5 hover:border-emerald-500/40 transition">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Available</span>
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
          </div>
          <p className="text-lg font-bold text-emerald-300 font-cinzel">{availableDresses}</p>
          <span className="text-[10px] text-zinc-500">Ready for booking</span>
        </div>

        {/* Currently Rented */}
        <div className="rounded-xl border border-zinc-800 bg-[#141414] p-3.5 hover:border-amber-500/40 transition">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Rented Out</span>
            <Truck className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <p className="text-lg font-bold text-amber-300 font-cinzel">{currentlyRented}</p>
          <span className="text-[10px] text-zinc-500">With clients</span>
        </div>

        {/* Today's Bookings */}
        <div className="rounded-xl border border-zinc-800 bg-[#141414] p-3.5 hover:border-[#D4AF37]/40 transition">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Today Bookings</span>
            <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" />
          </div>
          <p className="text-lg font-bold text-white font-cinzel">{todayBookings}</p>
          <span className="text-[10px] text-zinc-500">Booked today</span>
        </div>

        {/* Upcoming Bookings */}
        <div className="rounded-xl border border-zinc-800 bg-[#141414] p-3.5 hover:border-sky-500/40 transition">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Upcoming</span>
            <Clock className="w-3.5 h-3.5 text-sky-400" />
          </div>
          <p className="text-lg font-bold text-sky-300 font-cinzel">{upcomingBookings}</p>
          <span className="text-[10px] text-zinc-500">Scheduled events</span>
        </div>

        {/* Today's Rental Revenue */}
        <div className="rounded-xl border border-zinc-800 bg-[#141414] p-3.5 hover:border-[#D4AF37]/40 transition">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Today Rental</span>
            <CreditCard className="w-3.5 h-3.5 text-[#D4AF37]" />
          </div>
          <p className="text-sm font-bold text-[#F1D78A]">{formatPKR(todayRentalPayments)}</p>
          <span className="text-[10px] text-zinc-500">Cash &amp; bank</span>
        </div>

        {/* Today's Sales Revenue */}
        <div className="rounded-xl border border-zinc-800 bg-[#141414] p-3.5 hover:border-[#D4AF37]/40 transition">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Today Sales</span>
            <TrendingUp className="w-3.5 h-3.5 text-[#D4AF37]" />
          </div>
          <p className="text-sm font-bold text-white">{formatPKR(todaySalesRevenue)}</p>
          <span className="text-[10px] text-zinc-500">Direct sales</span>
        </div>

        {/* Monthly Revenue */}
        <div className="rounded-xl border border-zinc-800 bg-[#141414] p-3.5 hover:border-[#D4AF37]/40 transition">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Month Revenue</span>
            <DollarSign className="w-3.5 h-3.5 text-[#D4AF37]" />
          </div>
          <p className="text-sm font-bold text-amber-300">{formatPKR(monthlyTotalRevenue)}</p>
          <span className="text-[10px] text-zinc-500">Rental + Sales</span>
        </div>

        {/* Total Expenses */}
        <div className="rounded-xl border border-zinc-800 bg-[#141414] p-3.5 hover:border-rose-500/40 transition">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Expenses</span>
            <Receipt className="w-3.5 h-3.5 text-rose-400" />
          </div>
          <p className="text-sm font-bold text-rose-300">{formatPKR(totalExpenses)}</p>
          <span className="text-[10px] text-zinc-500">Rent, dryclean, etc.</span>
        </div>

        {/* Pending Customer Payments */}
        <div className="rounded-xl border border-zinc-800 bg-[#141414] p-3.5 hover:border-amber-500/40 transition">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Pending Balances</span>
            <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <p className="text-sm font-bold text-amber-400">{formatPKR(pendingCustomerPayments)}</p>
          <span className="text-[10px] text-zinc-500">Due at handover</span>
        </div>

        {/* Overdue Returns */}
        <div className="rounded-xl border border-zinc-800 bg-[#141414] p-3.5 hover:border-rose-500/40 transition">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Overdue Returns</span>
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
          </div>
          <p className={`text-lg font-bold font-cinzel ${overdueReturns > 0 ? 'text-rose-400 animate-pulse' : 'text-zinc-400'}`}>
            {overdueReturns}
          </p>
          <span className="text-[10px] text-zinc-500">Late returns</span>
        </div>

        {/* Security Deposits Held */}
        <div className="rounded-xl border border-amber-500/30 bg-[#171717] p-3.5">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel text-amber-300">Deposits Held</span>
            <ShieldAlert className="w-3.5 h-3.5 text-[#D4AF37]" />
          </div>
          <p className="text-sm font-bold text-[#F1D78A]">{formatPKR(securityDepositsHeld)}</p>
          <span className="text-[9px] text-zinc-400">Escrow (Not Revenue)</span>
        </div>

        {/* Total Customers */}
        <div className="rounded-xl border border-zinc-800 bg-[#141414] p-3.5 hover:border-[#D4AF37]/40 transition">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Customers</span>
            <Users className="w-3.5 h-3.5 text-[#D4AF37]" />
          </div>
          <p className="text-lg font-bold text-white font-cinzel">{totalCustomersCount}</p>
          <span className="text-[10px] text-zinc-500">Registered CRM</span>
        </div>

        {/* Estimated Net Profit */}
        <div className="rounded-xl border border-emerald-500/40 bg-gradient-to-b from-emerald-950/30 to-[#141414] p-3.5">
          <div className="flex items-center justify-between text-emerald-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Est. Net Profit</span>
            <TrendingUp className="w-3.5 h-3.5" />
          </div>
          <p className="text-sm font-bold text-emerald-300">{formatPKR(estimatedNetProfit)}</p>
          <span className="text-[10px] text-emerald-500/80">Revenue - Expenses</span>
        </div>
      </div>

      {/* Section 1.5: Today's Counter Action Brief & Urgent Follow-Ups */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Pickups Due Today / Tomorrow */}
        <div className="rounded-2xl border border-amber-500/30 bg-[#141414] p-4 space-y-3">
          <div className="flex items-center justify-between pb-2.5 border-b border-zinc-800">
            <div className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-amber-400" />
              <h3 className="text-xs font-bold font-cinzel text-amber-300 uppercase">
                Pickups Due Today &amp; Tomorrow
              </h3>
            </div>
            <button
              type="button"
              onClick={() => (onOpenBookingsFilter ? onOpenBookingsFilter('pending_pickup') : setActiveTab('bookings'))}
              className="text-[11px] font-semibold text-[#F1D78A] hover:underline cursor-pointer"
            >
              View All ({pickupReadyCount})
            </button>
          </div>
          {pickupsDueSoon.length === 0 ? (
            <p className="text-xs text-zinc-500 py-3 text-center">No urgent handovers scheduled for today or tomorrow.</p>
          ) : (
            <div className="space-y-2">
              {pickupsDueSoon.slice(0, 3).map((b) => (
                <div key={b.id} className="p-2.5 rounded-xl border border-zinc-800 bg-[#19191C] flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-white truncate">{b.customerName}</p>
                    <p className="text-[11px] text-zinc-400 truncate">{b.productName}</p>
                    <div className="flex items-center gap-2 mt-0.5 text-[10px]">
                      <span className={b.deliveryDate <= todayStr ? 'text-amber-300 font-bold' : 'text-zinc-400'}>
                        {b.deliveryDate < todayStr ? `Past Due (${b.deliveryDate})` : b.deliveryDate === todayStr ? 'Today' : 'Tomorrow'}
                      </span>
                      {b.remainingBalance > 0 && (
                        <span className="text-rose-400 font-mono">Due: {formatPKR(b.remainingBalance)}</span>
                      )}
                    </div>
                  </div>
                  <a
                    href={generateWhatsAppLink(
                      b.customerPhone,
                      `Assalam-o-Alaikum ${b.customerName}, gentle reminder from ${settings.businessName}: your bridal outfit (${b.productName}, Booking ${b.bookingNumber}) is scheduled for pickup on ${b.deliveryDate}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 p-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 transition"
                    title="Send WhatsApp pickup reminder"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Returns Due Today & Overdue */}
        <div className="rounded-2xl border border-rose-500/30 bg-[#141414] p-4 space-y-3">
          <div className="flex items-center justify-between pb-2.5 border-b border-zinc-800">
            <div className="flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-rose-400" />
              <h3 className="text-xs font-bold font-cinzel text-rose-300 uppercase">
                Returns Due &amp; Overdue
              </h3>
            </div>
            <button
              type="button"
              onClick={() => (onOpenBookingsFilter ? onOpenBookingsFilter('returnable') : setActiveTab('returns'))}
              className="text-[11px] font-semibold text-rose-300 hover:underline cursor-pointer"
            >
              Return Queue ({returnReadyCount})
            </button>
          </div>
          {returnsUrgent.length === 0 ? (
            <p className="text-xs text-zinc-500 py-3 text-center">No rentals due or overdue today.</p>
          ) : (
            <div className="space-y-2">
              {returnsUrgent.slice(0, 3).map((b) => {
                const daysLate = diffDaysDateStr(b.expectedReturnDate, todayStr);
                return (
                  <div key={b.id} className="p-2.5 rounded-xl border border-zinc-800 bg-[#19191C] flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold text-white truncate">{b.customerName}</p>
                      <p className="text-[11px] text-zinc-400 truncate">{b.productName}</p>
                      <span className={`text-[10px] font-bold ${daysLate > 0 ? 'text-rose-400' : 'text-amber-300'}`}>
                        {daysLate > 0 ? `${daysLate} day(s) overdue (due ${b.expectedReturnDate})` : 'Return due today'}
                      </span>
                    </div>
                    <a
                      href={generateWhatsAppLink(
                        b.customerPhone,
                        `Assalam-o-Alaikum ${b.customerName}, reminder from ${settings.businessName}: your rented outfit (${b.productName}, Booking ${b.bookingNumber}) was scheduled for return on ${b.expectedReturnDate}. Kindly arrange return at your earliest.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="shrink-0 p-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 transition"
                      title="Send WhatsApp return reminder"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                    </a>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Pending Customer Balances */}
        <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#141414] p-4 space-y-3">
          <div className="flex items-center justify-between pb-2.5 border-b border-zinc-800">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[#D4AF37]" />
              <h3 className="text-xs font-bold font-cinzel text-[#F1D78A] uppercase">
                Pending Client Balances
              </h3>
            </div>
            <button
              type="button"
              onClick={() => (onOpenBookingsFilter ? onOpenBookingsFilter('All') : setActiveTab('bookings'))}
              className="text-[11px] font-semibold text-[#F1D78A] hover:underline cursor-pointer"
            >
              All ({topBalanceDueBookings.length})
            </button>
          </div>
          {topBalanceDueBookings.length === 0 ? (
            <p className="text-xs text-zinc-500 py-3 text-center">All active bookings are fully paid.</p>
          ) : (
            <div className="space-y-2">
              {topBalanceDueBookings.slice(0, 3).map((b) => (
                <div key={b.id} className="p-2.5 rounded-xl border border-zinc-800 bg-[#19191C] flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold text-white truncate">{b.customerName}</p>
                    <p className="text-[11px] text-zinc-400 truncate">{b.bookingNumber} • Pickup {b.deliveryDate}</p>
                    <span className="text-[11px] font-bold text-amber-400 font-mono">
                      Balance: {formatPKR(b.remainingBalance)}
                    </span>
                  </div>
                  <a
                    href={generateWhatsAppLink(
                      b.customerPhone,
                      `Assalam-o-Alaikum ${b.customerName}, from ${settings.businessName}: remaining balance for Booking ${b.bookingNumber} (${b.productName}) is ${formatPKR(b.remainingBalance)}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 p-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 transition"
                    title="Send WhatsApp balance follow-up"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                  </a>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Section 2: Visual Charts and Workflow Queues */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Revenue vs Expenses Breakdown & Most Rented */}
        <div className="lg:col-span-8 space-y-6">
          {/* Revenue & Cash Flow Visualization */}
          <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div>
                <h3 className="text-sm font-bold font-cinzel text-white">Financial Breakdown &amp; Performance</h3>
                <p className="text-xs text-zinc-400">Total earned revenues vs operational expenses ledger</p>
              </div>
              <span className="text-xs font-mono text-zinc-400">PKR Real Ledger</span>
            </div>

            {/* Custom Interactive Horizontal Bars */}
            <div className="space-y-4 pt-2">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-zinc-300 font-medium">Rental Revenue (Advance + Clearance)</span>
                  <span className="font-bold text-[#F1D78A]">{formatPKR(totalRentalEarned)}</span>
                </div>
                <div className="h-3 w-full bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(15, (totalRentalEarned / (totalRentalEarned + totalExpenses || 1)) * 100))}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-zinc-300 font-medium">Direct Sales Revenue</span>
                  <span className="font-bold text-white">{formatPKR(totalSalesEarned)}</span>
                </div>
                <div className="h-3 w-full bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-sky-500 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(5, (totalSalesEarned / (totalRentalEarned + totalSalesEarned || 1)) * 100))}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-zinc-300 font-medium">Operating Expenses (Rent, Salaries, Dry Clean, Packaging)</span>
                  <span className="font-bold text-rose-400">{formatPKR(totalExpenses)}</span>
                </div>
                <div className="h-3 w-full bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-rose-500 to-rose-700 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(10, (totalExpenses / (totalRentalEarned + totalExpenses || 1)) * 100))}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-zinc-300 font-medium">Refundable Security Escrow (Held in store vault)</span>
                  <span className="font-bold text-amber-400">{formatPKR(securityDepositsHeld)}</span>
                </div>
                <div className="h-3 w-full bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-500/60 rounded-full transition-all duration-500"
                    style={{ width: `${Math.min(100, Math.max(10, (securityDepositsHeld / (totalRentalEarned || 1)) * 100))}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Most Rented Dresses & Product Profitability Preview */}
          <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div>
                <h3 className="text-sm font-bold font-cinzel text-white">Top Performing Bridal Ensembles</h3>
                <p className="text-xs text-zinc-400">Total times rented, revenue earned, and return on investment (ROI)</p>
              </div>
              <button
                onClick={() => setActiveTab('product_profitability')}
                className="text-xs text-[#F1D78A] hover:underline flex items-center gap-1 cursor-pointer font-cinzel"
              >
                <span>Full ROI Report</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="divide-y divide-zinc-800/80">
              {products.slice(0, 4).map((p) => {
                const profit = p.totalRentalRevenue + p.totalSalesRevenue - (p.purchasePrice + p.maintenanceCosts);
                const roi = Math.round(((p.totalRentalRevenue + p.totalSalesRevenue) / (p.purchasePrice || 1)) * 100);
                return (
                  <div key={p.id} className="py-3 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-3">
                      <img
                        src={p.images[0] || 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=400&q=80'}
                        alt={p.name}
                        className="w-11 h-11 object-cover rounded-lg border border-zinc-700"
                      />
                      <div>
                        <p className="font-bold text-white">{p.name}</p>
                        <p className="text-[11px] text-zinc-400">
                          {p.category} • {p.subcategory} • {p.rentalCount} rentals
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="font-bold text-[#F1D78A]">{formatPKR(p.totalRentalRevenue)}</p>
                      <p className={`text-[10px] font-semibold ${profit >= 0 ? 'text-emerald-400' : 'text-amber-400'}`}>
                        {profit >= 0 ? `+${formatPKR(profit)} Profit` : `${roi}% Cost Recovered`}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Incomplete Dress Preparation Checklist & Active Handover Queue */}
        <div className="lg:col-span-4 space-y-6">
          {/* Dress Preparation Checklist Queue */}
          <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div className="flex items-center gap-2">
                <Shirt className="w-4 h-4 text-[#D4AF37]" />
                <h3 className="text-sm font-bold font-cinzel text-white">Preparation Checklist</h3>
              </div>
              <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30">
                {pendingPreparations.length} Pending
              </span>
            </div>

            {pendingPreparations.length === 0 ? (
              <p className="text-xs text-zinc-400 text-center py-4">All upcoming dresses are fully prepared and packaged.</p>
            ) : (
              <div className="space-y-3">
                {pendingPreparations.slice(0, 3).map((b) => (
                  <div key={b.id} className="p-3 rounded-xl border border-zinc-800 bg-[#1A1A1A] text-xs space-y-2">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="font-bold text-[#F1D78A]">{b.productName}</p>
                        <p className="text-[11px] text-zinc-400">Client: {b.customerName} ({b.customerPhone})</p>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 font-mono">
                        Due: {b.deliveryDate}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-1 text-[10px]">
                      <span className={b.preparationChecklist.dryCleaning ? 'text-emerald-400' : 'text-zinc-500'}>
                        ✓ Dry Cleaning
                      </span>
                      <span className={b.preparationChecklist.ironing ? 'text-emerald-400' : 'text-zinc-500'}>
                        ✓ Ironing
                      </span>
                      <span className={b.preparationChecklist.fittingCheck ? 'text-emerald-400' : 'text-zinc-500'}>
                        ✓ Fitting Check
                      </span>
                      <span className={b.preparationChecklist.packaging ? 'text-emerald-400' : 'text-zinc-500'}>
                        ✓ Packaging Bag
                      </span>
                    </div>

                    <button
                      onClick={() => setActiveTab('handover')}
                      className="w-full mt-1 text-center py-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#121212] text-[#F1D78A] text-[11px] hover:bg-[#202020] transition cursor-pointer"
                    >
                      Open Handover Portal
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Quick Actions & Short-Cuts */}
          <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 font-cinzel">
              Quick Operations
            </h3>

            <div className="space-y-2">
              <button
                onClick={() => setActiveTab('new_booking')}
                className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-800 bg-[#181818] hover:border-[#D4AF37]/50 hover:bg-[#222222] transition text-left cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-white">Create New Booking</p>
                  <p className="text-[10px] text-zinc-400">Flexible price negotiation &amp; advance receipt</p>
                </div>
                <ArrowUpRight className="w-4 h-4 text-[#D4AF37]" />
              </button>

              <button
                onClick={() => setActiveTab('handover')}
                className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-800 bg-[#181818] hover:border-[#D4AF37]/50 hover:bg-[#222222] transition text-left cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-white">Dress Handover Portal</p>
                  <p className="text-[10px] text-zinc-400">Payment clearance &amp; ID / cash security escrow</p>
                </div>
                <Truck className="w-4 h-4 text-amber-400" />
              </button>

              <button
                onClick={() => setActiveTab('returns')}
                className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-800 bg-[#181818] hover:border-[#D4AF37]/50 hover:bg-[#222222] transition text-left cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-white">Return &amp; Security Refund</p>
                  <p className="text-[10px] text-zinc-400">Condition inspection &amp; damage deduction</p>
                </div>
                <RotateCcw className="w-4 h-4 text-emerald-400" />
              </button>

              <button
                onClick={() => setActiveTab('daily_reports')}
                className="w-full flex items-center justify-between p-3 rounded-xl border border-zinc-800 bg-[#181818] hover:border-[#D4AF37]/50 hover:bg-[#222222] transition text-left cursor-pointer"
              >
                <div>
                  <p className="text-xs font-bold text-white">Daily End-of-Day Report</p>
                  <p className="text-[10px] text-zinc-400">Exportable cash flow &amp; daily ledger</p>
                </div>
                <ArrowUpRight className="w-4 h-4 text-[#D4AF37]" />
              </button>
            </div>
          </div>
        </div>
      </div>
      <Couture3DModal
        isOpen={show3DShowcase}
        onClose={() => setShow3DShowcase(false)}
        businessName={settings.businessName || 'BOUTIQUE RSP'}
        categories={categories}
        products={products}
        showcase3D={settings.showcase3D}
        formatPKR={formatPKR}
        onOpenSettings={() => setActiveTab('settings')}
      />
    </div>
  );
};
