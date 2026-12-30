import React from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { PWAInstallButton } from './PWAInstallButton';
import { downloadUserManualPdf } from '../lib/userManualPdf';
import {
  LayoutDashboard,
  Shirt,
  Tags,
  CalendarDays,
  PlusCircle,
  Truck,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Users,
  CreditCard,
  Receipt,
  FileSpreadsheet,
  TrendingUp,
  DollarSign,
  BellRing,
  UserCheck,
  Settings,
  Scissors,
  X,
  Globe,
  Crown,
  Lock,
  Sparkles,
  ListChecks,
  BookOpen,
  LogOut,
  ExternalLink,
} from 'lucide-react';

export type NavTab =
  | 'dashboard'
  | 'inventory'
  | 'categories'
  | 'list_of_values'
  | 'bookings'
  | 'new_booking'
  | 'custom_orders'
  | 'workshop_trials'
  | 'handover'
  | 'returns'
  | 'security_deposits'
  | 'sales'
  | 'new_sale'
  | 'customers'
  | 'calendar'
  | 'payments'
  | 'expenses'
  | 'scheme'
  | 'daily_reports'
  | 'financial_reports'
  | 'product_profitability'
  | 'reminders'
  | 'notifications'
  | 'staff'
  | 'settings'
  | 'website_preview';

export interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  highlight?: boolean;
  badge?: number;
  gold?: boolean;
  visible?: boolean;
}

export interface NavGroup {
  group: string;
  items: NavItem[];
}

export interface SidebarProps {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab, isOpen, onClose }) => {
  const {
    language,
    setLanguage,
    currentUser,
    staffMembers,
    switchStaffMember,
    bookings,
    customOrders,
    reminders,
    trials,
    workshopTasks,
    settings,
    lockApp,
    hasPermission,
    firebaseUser,
    accountStatus,
    isLocalOfflineSession,
    shopId,
    logout,
  } = useBoutique();

  const isCloudActive = Boolean(firebaseUser && accountStatus === 'active');

  // Active counts
  const pendingHandovers = bookings.filter((b) =>
    ['confirmed', 'partially_paid', 'fully_paid', 'ready_for_pickup'].includes(b.status)
  ).length;
  const activeRentals = bookings.filter((b) => b.status === 'rented_out').length;
  const inProductionOrders = customOrders.filter(
    (o) => !['delivered', 'completed', 'cancelled'].includes(o.productionStatus)
  ).length;
  const activeReminders = reminders.filter((r) => !r.isCompleted).length;
  const pendingTrialsAndWorkshop =
    trials.filter((t) => t.status === 'scheduled' || t.status === 'rescheduled').length +
    workshopTasks.filter((w) => w.status !== 'completed').length;

  const navGroups: NavGroup[] = [
    {
      group: language === 'ur' ? 'جائزہ' : 'Executive Overview',
      items: [
        { id: 'dashboard', label: language === 'ur' ? 'ڈیش بورڈ' : 'Dashboard', icon: LayoutDashboard, visible: true },
        { id: 'calendar', label: language === 'ur' ? 'شیڈول و کیلنڈر' : 'Master Calendar', icon: CalendarDays, visible: true },
        {
          id: 'reminders',
          label: language === 'ur' ? 'یاد دہانیاں و الرٹس' : 'Reminders & Alerts',
          icon: BellRing,
          badge: activeReminders,
          visible: true,
        },
        {
          id: 'website_preview',
          label: language === 'ur' ? 'آن لائن ویب سائٹ شوروم' : 'Public Website Showroom',
          icon: ExternalLink,
          gold: true,
          visible: true,
        },
      ],
    },
    {
      group: language === 'ur' ? 'کسٹم برائیڈل آرڈرز' : 'Bespoke Bridal Orders',
      items: [
        {
          id: 'custom_orders',
          label: language === 'ur' ? 'کسٹم ڈریس آرڈرز (13 مراحل)' : 'Custom Dress Orders',
          icon: Scissors,
          gold: true,
          badge: inProductionOrders,
          visible: hasPermission('canManageCustomOrders'),
        },
      ],
    },
    {
      group: language === 'ur' ? 'کرایہ و سپردگی آپریشنز' : 'Rental Operations',
      items: [
        {
          id: 'bookings',
          label: language === 'ur' ? 'کرائے کی بکنگز' : 'Rental Bookings',
          icon: CalendarDays,
          visible: hasPermission('canManageBookings'),
        },
        {
          id: 'new_booking',
          label: language === 'ur' ? 'نئی بکنگ درج کریں' : '+ New Booking',
          icon: PlusCircle,
          highlight: true,
          visible: hasPermission('canManageBookings'),
        },
        {
          id: 'workshop_trials',
          label: language === 'ur' ? 'ٹرائلز، ڈرائی کلین و درزی' : 'Trials, Dry-Clean & Tailor',
          icon: Sparkles,
          badge: pendingTrialsAndWorkshop,
          visible: hasPermission('canManageBookings') || hasPermission('canManageHandoversReturns'),
        },
        {
          id: 'handover',
          label: language === 'ur' ? 'لباس سپردگی' : 'Dress Handover',
          icon: Truck,
          badge: pendingHandovers,
          visible: hasPermission('canManageHandoversReturns'),
        },
        {
          id: 'returns',
          label: language === 'ur' ? 'لباس واپسی و معائنہ' : 'Dress Returns',
          icon: RotateCcw,
          badge: activeRentals,
          visible: hasPermission('canManageHandoversReturns'),
        },
        {
          id: 'security_deposits',
          label: language === 'ur' ? 'سیکیورٹی امانتیں' : 'Security Deposits',
          icon: ShieldCheck,
          visible: hasPermission('canManageHandoversReturns') || hasPermission('canViewFinancials'),
        },
      ],
    },
    {
      group: language === 'ur' ? 'براہ راست فروخت و شاپنگ' : 'Direct Sales & Retail Portal',
      items: [
        {
          id: 'new_sale',
          label: language === 'ur' ? 'نئی فروخت درج کریں (POS)' : '+ New Sale / POS',
          icon: PlusCircle,
          highlight: true,
          visible: hasPermission('canManageSales'),
        },
        {
          id: 'sales',
          label: language === 'ur' ? 'فروخت شدہ ریکارڈز و انوائسز' : 'Sales Records & Invoices',
          icon: ShoppingBag,
          visible: hasPermission('canManageSales'),
        },
      ],
    },
    {
      group: language === 'ur' ? 'کیٹلاگ و کلائنٹس' : 'Catalog & CRM',
      items: [
        {
          id: 'inventory',
          label: language === 'ur' ? 'انونٹری و پیمائش' : 'Inventory & Sizes',
          icon: Shirt,
          visible: hasPermission('canManageInventory') || hasPermission('canManageBookings'),
        },
        {
          id: 'categories',
          label: language === 'ur' ? 'کیٹیگریز و لوازامات' : 'Categories & Accessories',
          icon: Tags,
          visible: hasPermission('canManageInventory'),
        },
        {
          id: 'list_of_values',
          label: language === 'ur' ? 'فہرستِ اقدار و کسٹم لوازمات' : 'List of Values (Accessories)',
          icon: ListChecks,
          visible: hasPermission('canManageInventory'),
        },
        {
          id: 'customers',
          label: language === 'ur' ? 'گاہکوں کا ریکارڈ (CRM)' : 'Clients & Profiles (CRM)',
          icon: Users,
          visible: hasPermission('canManageCustomers'),
        },
      ],
    },
    {
      group: language === 'ur' ? 'مالیات و رپورٹس' : 'Financials & Audits',
      items: [
        {
          id: 'payments',
          label: language === 'ur' ? 'ادائیگیوں کا لیجر' : 'Payments Ledger',
          icon: CreditCard,
          visible: hasPermission('canViewFinancials'),
        },
        {
          id: 'scheme',
          label: language === 'ur' ? 'لیبر اسکیم' : 'Labour Scheme',
          icon: Receipt,
          visible: hasPermission('canViewFinancials'),
        },
        {
          id: 'expenses',
          label: language === 'ur' ? 'اخراجات و لاگت' : 'Expenses & Workshop',
          icon: Receipt,
          visible: hasPermission('canViewFinancials'),
        },
        {
          id: 'daily_reports',
          label: language === 'ur' ? 'روزانہ، ہفتہ وار، ماہانہ و سالانہ رپورٹس' : 'Daily, Weekly & Period Audits',
          icon: FileSpreadsheet,
          visible: hasPermission('canViewFinancials'),
        },
        {
          id: 'financial_reports',
          label: language === 'ur' ? 'مالیاتی گوشوارے' : 'Financial Reports (P&L)',
          icon: TrendingUp,
          visible: hasPermission('canViewFinancials'),
        },
        {
          id: 'product_profitability',
          label: language === 'ur' ? 'ملبوسات کا منافع (ROI)' : 'Product Profitability',
          icon: DollarSign,
          visible: hasPermission('canViewFinancials'),
        },
      ],
    },
    {
      group: language === 'ur' ? 'انتظامیہ' : 'Administration',
      items: [
        {
          id: 'staff',
          label: language === 'ur' ? 'عملہ و اختیارات' : 'Staff & Roles',
          icon: UserCheck,
          visible: currentUser.role === 'owner' || currentUser.role === 'manager',
        },
        {
          id: 'settings',
          label: language === 'ur' ? 'ترتیبات و شرائط' : 'Boutique Settings',
          icon: Settings,
          visible: hasPermission('canManageSettings') || currentUser.role === 'owner',
        },
      ],
    },
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-40 bg-black/85 backdrop-blur-sm lg:hidden transition-opacity"
        />
      )}

      {/* Main Sidebar */}
      <aside
        className={`fixed top-0 bottom-0 z-50 flex flex-col w-72 max-w-[85vw] bg-[#0E0F12] border-r border-[#C5A85C]/20 transition-transform duration-300 ease-in-out lg:translate-x-0 ${
          language === 'ur'
            ? isOpen
              ? 'translate-x-0 right-0 border-l border-r-0'
              : 'translate-x-full right-0'
            : isOpen
            ? 'translate-x-0 left-0'
            : '-translate-x-full left-0'
        }`}
      >
        {/* Brand Banner */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800/80 bg-[#121316]">
          <div className="flex items-center gap-3 min-w-0">
            {settings.logoUrl ? (
              <img
                src={settings.logoUrl}
                alt={settings.businessName}
                className="w-9 h-9 rounded-full object-cover border border-[#C5A85C] shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-full border border-[#C5A85C] bg-[#17181C] flex items-center justify-center shadow-lg shadow-amber-950/20 shrink-0">
                <span className="font-cinzel text-sm font-black text-[#DFCA95]">RSP</span>
              </div>
            )}
            <div className="min-w-0">
              <h1 className="text-sm font-black font-cinzel tracking-wider text-[#DFCA95] truncate">
                {settings.businessName || 'BOUTIQUE RSP'}
              </h1>
              <p className="text-[9px] uppercase tracking-widest text-zinc-400 font-cinzel truncate">
                {settings.ownerName || 'RANA ASIM'} • Couture
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 lg:hidden cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Authenticated User & Language Bar */}
        <div className="px-4 py-2.5 border-b border-zinc-800/60 bg-[#141518] flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <Crown className="w-3.5 h-3.5 text-[#C5A85C] shrink-0" />
            {isCloudActive ? (
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#DFCA95] truncate">{currentUser.name}</p>
                <p className="text-[10px] text-zinc-400 uppercase truncate">
                  {currentUser.role} • {shopId}
                </p>
              </div>
            ) : (
              <select
                value={currentUser.uid}
                onChange={(e) => switchStaffMember(e.target.value)}
                className="bg-transparent text-xs font-semibold text-[#DFCA95] focus:outline-none cursor-pointer truncate max-w-[145px]"
              >
                {staffMembers.map((m) => (
                  <option key={m.uid} value={m.uid} className="bg-zinc-900 text-white">
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
            className="flex items-center gap-1 text-[11px] px-2 py-1 rounded border border-zinc-700 bg-zinc-900 text-zinc-300 hover:border-[#C5A85C] hover:text-[#DFCA95] transition cursor-pointer shrink-0"
            title="Switch Language (English / اردو)"
          >
            <Globe className="w-3 h-3 text-[#C5A85C]" />
            <span>{language === 'en' ? 'اردو' : 'English'}</span>
          </button>
        </div>

        {/* Scrollable Navigation List */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {navGroups.map((group, gIdx) => {
            const visibleItems = group.items.filter((it) => it.visible !== false);
            if (visibleItems.length === 0) return null;
            return (
              <div key={gIdx} className="space-y-1">
                <h2 className="px-3 text-[10px] font-bold uppercase tracking-wider text-zinc-500 font-cinzel">
                  {group.group}
                </h2>
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        if (window.innerWidth < 1024) onClose();
                      }}
                      className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition cursor-pointer ${
                        isActive
                          ? 'bg-[#C5A85C]/15 text-[#DFCA95] border border-[#C5A85C]/40 shadow-sm'
                          : item.gold
                          ? 'bg-[#C5A85C]/10 text-amber-200 border border-[#C5A85C]/30 hover:bg-[#C5A85C]/20'
                          : item.highlight
                          ? 'bg-zinc-800/80 text-amber-300 border border-amber-500/20 hover:bg-zinc-800'
                          : 'text-zinc-300 hover:bg-[#16171B] hover:text-white'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive
                              ? 'text-[#C5A85C]'
                              : item.gold
                              ? 'text-[#DFCA95]'
                              : 'text-zinc-400'
                          }`}
                        />
                        <span className="truncate">{item.label}</span>
                      </div>

                      {item.badge !== undefined && item.badge > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#C5A85C] text-black shrink-0">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* Bottom User Manual, PWA Install, Lock, Logout & Footer */}
        <div className="p-4 border-t border-zinc-800/80 bg-[#121316] space-y-2">
          <button
            type="button"
            onClick={() => downloadUserManualPdf(settings.businessName, settings.ownerName)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[#C5A85C]/40 bg-[#C5A85C]/10 text-[#DFCA95] hover:bg-[#C5A85C]/20 text-xs font-bold transition cursor-pointer"
            title={`Download complete ${settings.businessName || 'BOUTIQUE RSP'} User Manual PDF`}
          >
            <BookOpen className="w-3.5 h-3.5 text-[#C5A85C]" />
            <span>{language === 'ur' ? 'صارف مینوئل (PDF)' : 'User Manual (PDF)'}</span>
          </button>

          <div className="flex items-center justify-between gap-2 flex-wrap">
            <PWAInstallButton />
            <div className="flex items-center gap-1.5">
              <button
                onClick={lockApp}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-[#DFCA95] hover:border-[#C5A85C] text-[11px] font-semibold transition cursor-pointer"
                title="Quick Lock App Screen"
              >
                <Lock className="w-3 h-3 text-[#C5A85C]" />
                <span>Lock</span>
              </button>
              {(isCloudActive || isLocalOfflineSession) && (
                <button
                  onClick={logout}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 text-[11px] font-semibold transition cursor-pointer"
                  title={isCloudActive ? 'Sign out of Cloud Session' : 'Exit to Login Screen'}
                >
                  <LogOut className="w-3 h-3" />
                  <span>Out</span>
                </button>
              )}
            </div>
          </div>
          <p className="text-[10px] text-center text-zinc-500 font-cinzel truncate">
            {settings.ownerName || 'RANA ASIM'} • Asia/Karachi
          </p>
        </div>
      </aside>
    </>
  );
};
