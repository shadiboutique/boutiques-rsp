import React, { useState, useEffect, useRef } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { NavTab } from './Sidebar';
import { getKarachiDateString } from '../lib/dateUtils';
import {
  Menu,
  Search,
  Bell,
  Clock,
  PlusCircle,
  Scissors,
  ShoppingBag,
  AlertTriangle,
  Lock,
  Edit3,
  X,
  Cloud,
  CloudOff,
  RefreshCw,
  LogOut,
} from 'lucide-react';

interface HeaderProps {
  onOpenSidebar: () => void;
  setActiveTab: (tab: NavTab) => void;
  onSearchQuery?: (q: string) => void;
  onOpenBookingDetail?: (bookingId: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenSidebar,
  setActiveTab,
  onSearchQuery,
  onOpenBookingDetail,
}) => {
  const {
    language,
    currentUser,
    bookings,
    customOrders,
    reminders,
    products,
    customers,
    sales,
    lockApp,
    logout,
    syncStatus,
    hasPermission,
    firebaseUser,
    accountStatus,
    isLocalOfflineSession,
  } = useBoutique();
  const [currentTime, setCurrentTime] = useState('');
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target as Node)) {
        setSearchOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTime(
        now.toLocaleDateString('en-GB', {
          weekday: 'short',
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'Asia/Karachi',
        }) + ' (PKT)'
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 30000);
    return () => clearInterval(interval);
  }, []);

  const todayStr = getKarachiDateString();
  const overdueBookings = bookings.filter((b) => {
    if (b.status === 'overdue') return true;
    if (b.status !== 'rented_out') return false;
    return Boolean(b.expectedReturnDate && b.expectedReturnDate < todayStr);
  });

  const activeReminders = reminders.filter((r) => !r.isCompleted);
  const activeCustomInProduction = customOrders.filter(
    (o) => !['delivered', 'completed', 'cancelled'].includes(o.productionStatus)
  ).length;

  const trimmedQuery = search.trim().toLowerCase();
  const globalResults =
    trimmedQuery.length >= 2
      ? [
          ...products
            .filter(
              (p) =>
                p.name.toLowerCase().includes(trimmedQuery) ||
                (p.sku || '').toLowerCase().includes(trimmedQuery) ||
                p.category.toLowerCase().includes(trimmedQuery) ||
                p.color.toLowerCase().includes(trimmedQuery)
            )
            .slice(0, 3)
            .map((p) => ({
              id: p.id,
              title: p.name,
              subtitle: `Dress • ${p.sku ? p.sku + ' • ' : ''}${p.category} • ${p.status}`,
              tab: 'inventory' as NavTab,
              type: 'Dress',
            })),
          ...bookings
            .filter(
              (b) =>
                b.bookingNumber.toLowerCase().includes(trimmedQuery) ||
                b.customerName.toLowerCase().includes(trimmedQuery) ||
                b.customerPhone.includes(trimmedQuery) ||
                b.productName.toLowerCase().includes(trimmedQuery)
            )
            .slice(0, 3)
            .map((b) => ({
              id: b.id,
              title: `${b.bookingNumber} — ${b.customerName}`,
              subtitle: `Rental • ${b.productName} • Event ${b.eventDate}`,
              tab: 'bookings' as NavTab,
              type: 'Booking',
            })),
          ...customOrders
            .filter(
              (o) =>
                o.orderNumber.toLowerCase().includes(trimmedQuery) ||
                o.customerName.toLowerCase().includes(trimmedQuery) ||
                o.dressName.toLowerCase().includes(trimmedQuery)
            )
            .slice(0, 3)
            .map((o) => ({
              id: o.id,
              title: `${o.orderNumber} — ${o.dressName}`,
              subtitle: `Custom Order • ${o.customerName}`,
              tab: 'custom_orders' as NavTab,
              type: 'Custom',
            })),
          ...sales
            .filter(
              (s) =>
                s.invoiceNumber.toLowerCase().includes(trimmedQuery) ||
                s.customerName.toLowerCase().includes(trimmedQuery) ||
                s.productName.toLowerCase().includes(trimmedQuery)
            )
            .slice(0, 2)
            .map((s) => ({
              id: s.id,
              title: `${s.invoiceNumber} — ${s.customerName}`,
              subtitle: `Sale • ${s.productName}`,
              tab: 'sales' as NavTab,
              type: 'Sale',
            })),
          ...customers
            .filter(
              (c) =>
                c.name.toLowerCase().includes(trimmedQuery) || c.phone.includes(trimmedQuery)
            )
            .slice(0, 2)
            .map((c) => ({
              id: c.id,
              title: c.name,
              subtitle: `Client • ${c.phone}`,
              tab: 'customers' as NavTab,
              type: 'Client',
            })),
        ]
      : [];

  const renderSyncPill = () => {
    if (isLocalOfflineSession) {
      return (
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#C5A85C]/15 border border-[#C5A85C]/40 text-[#DFCA95] hover:bg-[#C5A85C]/25 text-[10px] font-bold transition cursor-pointer"
          title="Running locally — click to connect Firebase Cloud in App Settings"
        >
          <CloudOff className="w-3 h-3 text-[#C5A85C]" />
          <span className="hidden xs:inline">Local Mode • Setup Cloud</span>
        </button>
      );
    }
    if (syncStatus === 'paused') {
      return (
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-300 hover:bg-amber-500/25 text-[10px] font-bold transition cursor-pointer"
          title="Cloud auto-sync is OFF on this device — click to turn it back ON in Settings"
        >
          <CloudOff className="w-3 h-3" />
          <span className="hidden xs:inline">Sync Paused</span>
        </button>
      );
    }
    if (syncStatus === 'syncing') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-bold">
          <RefreshCw className="w-3 h-3 animate-spin" />
          <span className="hidden xs:inline">Syncing</span>
        </span>
      );
    }
    if (syncStatus === 'offline') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-zinc-800 border border-zinc-700 text-zinc-300 text-[10px] font-bold">
          <CloudOff className="w-3 h-3 text-amber-400" />
          <span className="hidden xs:inline">Offline</span>
        </span>
      );
    }
    if (syncStatus === 'error') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[10px] font-bold">
          <AlertTriangle className="w-3 h-3" />
          <span>Sync Issue</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
        <Cloud className="w-3 h-3" />
        <span className="hidden sm:inline">Cloud Live</span>
      </span>
    );
  };

  return (
    <header className="sticky top-0 z-30 flex flex-col gap-2 px-3 sm:px-6 lg:px-8 py-2.5 bg-[#0E0F12]/95 backdrop-blur-md border-b border-zinc-800/80">
      {/* Row 1: Controls, Sync Badge, Desktop Search, Quick Actions & Account */}
      <div className="flex items-center justify-between gap-2 w-full">
        {/* Left: Mobile Menu & Clock / Sync */}
        <div className="flex items-center gap-2 min-w-0">
          <button
            onClick={onOpenSidebar}
            className="p-2 rounded-xl border border-zinc-800 bg-[#16171B] text-zinc-300 hover:text-white lg:hidden cursor-pointer shrink-0"
            aria-label="Open Navigation Menu"
          >
            <Menu className="w-5 h-5 text-[#C5A85C]" />
          </button>

          {renderSyncPill()}

          <div className="hidden sm:flex items-center gap-1.5 text-xs text-zinc-400 ml-1 truncate">
            <Clock className="w-3.5 h-3.5 text-[#C5A85C] shrink-0" />
            <span className="font-mono text-zinc-300 truncate">{currentTime || 'Asia/Karachi'}</span>
          </div>
        </div>

        {/* Center: Search Bar (Visible inline on md+, below on mobile so nothing squeezes) */}
        <div className="hidden md:block flex-1 max-w-md mx-3" ref={searchContainerRef}>
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearch(e.target.value);
                setSearchOpen(true);
                if (onSearchQuery) onSearchQuery(e.target.value);
              }}
              placeholder={
                language === 'ur'
                  ? 'لباس، گاہک، یا بکنگ نمبر تلاش کریں...'
                  : 'Search dresses, SKU, clients, or booking #...'
              }
              className="w-full rounded-xl border border-zinc-800 bg-[#15161A] pl-9 pr-8 py-1.5 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none transition"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSearchOpen(false);
                  if (onSearchQuery) onSearchQuery('');
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}

            {searchOpen && trimmedQuery.length >= 2 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl border border-[#C5A85C]/40 bg-[#14151A] shadow-2xl overflow-hidden z-50 max-h-80 overflow-y-auto">
                {globalResults.length > 0 ? (
                  globalResults.map((res) => (
                    <button
                      key={`${res.type}-${res.id}`}
                      type="button"
                      onClick={() => {
                        if (res.type === 'Booking' && onOpenBookingDetail) {
                          onOpenBookingDetail(res.id);
                        } else {
                          setActiveTab(res.tab);
                        }
                        setSearchOpen(false);
                        setSearch('');
                      }}
                      className="w-full px-3.5 py-2.5 text-left hover:bg-[#1E2028] border-b border-zinc-800/70 last:border-b-0 flex items-center justify-between gap-2 cursor-pointer transition"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-white truncate">{res.title}</p>
                        <p className="text-[11px] text-zinc-400 truncate">{res.subtitle}</p>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-[#C5A85C]/15 border border-[#C5A85C]/30 text-[#DFCA95] text-[10px] font-bold uppercase shrink-0">
                        {res.type}
                      </span>
                    </button>
                  ))
                ) : (
                  <div className="p-4 text-center text-xs text-zinc-500">
                    No matching dresses, bookings, clients, or invoices for &ldquo;{search}&rdquo;.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Right: Quick Action Buttons & Alerts */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {hasPermission('canManageCustomOrders') && (
            <button
              onClick={() => setActiveTab('custom_orders')}
              className="hidden sm:flex items-center gap-1.5 rounded-lg border border-[#C5A85C]/40 bg-[#C5A85C]/10 px-2.5 py-1.5 text-xs font-semibold text-[#DFCA95] hover:bg-[#C5A85C]/20 transition cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5 text-[#C5A85C]" />
              <span className="hidden lg:inline">
                {language === 'ur' ? 'کسٹم آرڈر' : 'Custom Order'}
              </span>
              {activeCustomInProduction > 0 && (
                <span className="px-1.5 py-0.2 text-[9px] rounded-full bg-[#C5A85C] text-black font-bold">
                  {activeCustomInProduction}
                </span>
              )}
            </button>
          )}

          {hasPermission('canManageBookings') && (
            <button
              onClick={() => setActiveTab('new_booking')}
              className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-[#C5A85C] to-[#9E823E] px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-bold text-black hover:brightness-110 transition shadow-sm cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden xs:inline">
                {language === 'ur' ? 'نئی بکنگ' : '+ Booking'}
              </span>
            </button>
          )}

          {hasPermission('canManageBookings') && (
            <button
              onClick={() => setActiveTab('bookings')}
              className="hidden xl:flex items-center gap-1.5 rounded-lg border border-[#C5A85C]/50 bg-[#16171B] px-3 py-1.5 text-xs font-semibold text-[#DFCA95] hover:bg-[#C5A85C]/15 transition cursor-pointer"
              title="Open all bookings to filter, edit, mark pickup, or return"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#C5A85C]" />
              <span>{language === 'ur' ? 'بکنگ ترمیم' : 'Edit Booking'}</span>
            </button>
          )}

          {hasPermission('canManageSales') && (
            <button
              onClick={() => setActiveTab('new_sale')}
              className="hidden lg:flex items-center gap-1.5 rounded-lg border border-[#C5A85C]/50 bg-[#16171B] px-3 py-1.5 text-xs font-semibold text-[#DFCA95] hover:bg-[#C5A85C]/15 transition cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#C5A85C]" />
              <span>{language === 'ur' ? 'نئی فروخت' : '+ New Sale'}</span>
            </button>
          )}

          {overdueBookings.length > 0 && hasPermission('canManageHandoversReturns') && (
            <button
              onClick={() => setActiveTab('returns')}
              className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/15 border border-rose-500/40 text-rose-300 text-[11px] font-semibold animate-pulse cursor-pointer"
              title={`${overdueBookings.length} Overdue returns detected!`}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              <span className="hidden sm:inline">{overdueBookings.length}</span>
            </button>
          )}

          <button
            onClick={() => setActiveTab('reminders')}
            className="relative p-2 rounded-xl border border-zinc-800 bg-[#16171B] text-zinc-300 hover:text-white hover:border-zinc-700 transition cursor-pointer"
            title="Automated Reminders"
          >
            <Bell className="w-4 h-4 text-[#C5A85C]" />
            {activeReminders.length > 0 && (
              <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#C5A85C] text-black text-[10px] font-bold flex items-center justify-center">
                {activeReminders.length}
              </span>
            )}
          </button>

          <button
            onClick={lockApp}
            className="p-2 rounded-xl border border-zinc-800 bg-[#16171B] text-zinc-300 hover:text-[#DFCA95] hover:border-[#C5A85C]/50 transition cursor-pointer"
            title="Lock Boutique App Screen"
          >
            <Lock className="w-4 h-4 text-[#C5A85C]" />
          </button>

          {((firebaseUser && accountStatus === 'active') || isLocalOfflineSession) && (
            <button
              onClick={logout}
              className="hidden sm:flex p-2 rounded-xl border border-zinc-800 bg-[#16171B] text-zinc-400 hover:text-rose-300 hover:border-rose-500/40 transition cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}

          <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-zinc-800">
            <div className="text-right max-w-[110px]">
              <p className="text-xs font-bold text-[#F3EFE6] font-cinzel leading-none truncate">
                {currentUser.name}
              </p>
              <span className="text-[10px] uppercase font-bold text-[#C5A85C]">
                {currentUser.role}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Row 2 (Mobile < md): Full-width Search Bar */}
      <div className="md:hidden relative w-full" ref={searchContainerRef}>
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          value={search}
          onFocus={() => setSearchOpen(true)}
          onChange={(e) => {
            setSearch(e.target.value);
            setSearchOpen(true);
            if (onSearchQuery) onSearchQuery(e.target.value);
          }}
          placeholder={
            language === 'ur'
              ? 'لباس، گاہک، یا بکنگ نمبر تلاش کریں...'
              : 'Search dresses, SKU, clients, or booking #...'
          }
          className="w-full rounded-xl border border-zinc-800 bg-[#15161A] pl-9 pr-8 py-2 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none transition"
        />
        {search && (
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setSearchOpen(false);
              if (onSearchQuery) onSearchQuery('');
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}

        {searchOpen && trimmedQuery.length >= 2 && (
          <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl border border-[#C5A85C]/40 bg-[#14151A] shadow-2xl overflow-hidden z-50 max-h-72 overflow-y-auto">
            {globalResults.length > 0 ? (
              globalResults.map((res) => (
                <button
                  key={`mob-${res.type}-${res.id}`}
                  type="button"
                  onClick={() => {
                    if (res.type === 'Booking' && onOpenBookingDetail) {
                      onOpenBookingDetail(res.id);
                    } else {
                      setActiveTab(res.tab);
                    }
                    setSearchOpen(false);
                    setSearch('');
                  }}
                  className="w-full px-3.5 py-2.5 text-left hover:bg-[#1E2028] border-b border-zinc-800/70 last:border-b-0 flex items-center justify-between gap-2 cursor-pointer transition"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{res.title}</p>
                    <p className="text-[11px] text-zinc-400 truncate">{res.subtitle}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-[#C5A85C]/15 border border-[#C5A85C]/30 text-[#DFCA95] text-[10px] font-bold uppercase shrink-0">
                    {res.type}
                  </span>
                </button>
              ))
            ) : (
              <div className="p-4 text-center text-xs text-zinc-500">
                No matching records for &ldquo;{search}&rdquo;.
              </div>
            )}
          </div>
        )}
      </div>
    </header>
  );
};
