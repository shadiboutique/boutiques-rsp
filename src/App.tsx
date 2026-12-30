import { lazy, Suspense } from 'react';
import { DailySync } from './components/DailySync';
import { SyncAlert } from './components/SyncAlert';
import React, { useState, useMemo, useEffect } from 'react';
import { BoutiqueProvider, useBoutique, PermissionCheckKey } from './context/BoutiqueContext';
import { Sidebar, NavTab } from './components/Sidebar';
import { Header } from './components/Header';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AutoUrdu } from './components/AutoUrdu';
import { AppLockScreen } from './components/AppLockScreen';
import { AuthScreen } from './components/AuthScreen';
import { CloudMigrationModal } from './components/CloudMigrationModal';
import { Crown, ShieldAlert, CloudUpload, X } from 'lucide-react';

// Each screen is downloaded when first needed, so the app opens quickly
const viewLoaders = {
  SchemeView: () => import('./views/SchemeView'),
  DashboardView: () => import('./views/DashboardView'),
  InventoryView: () => import('./views/InventoryView'),
  CategoriesView: () => import('./views/CategoriesView'),
  ListOfValuesView: () => import('./views/ListOfValuesView'),
  NewBookingView: () => import('./views/NewBookingView'),
  RentalBookingsView: () => import('./views/RentalBookingsView'),
  BookingDetailView: () => import('./views/BookingDetailView'),
  DressHandoverView: () => import('./views/DressHandoverView'),
  DressReturnsView: () => import('./views/DressReturnsView'),
  SecurityDepositsView: () => import('./views/SecurityDepositsView'),
  CustomDressOrdersView: () => import('./views/CustomDressOrdersView'),
  SalesView: () => import('./views/SalesView'),
  NewSaleView: () => import('./views/NewSaleView'),
  CustomersView: () => import('./views/CustomersView'),
  CalendarView: () => import('./views/CalendarView'),
  PaymentsView: () => import('./views/PaymentsView'),
  ExpensesView: () => import('./views/ExpensesView'),
  DailyReportsView: () => import('./views/DailyReportsView'),
  FinancialReportsView: () => import('./views/FinancialReportsView'),
  ProductProfitabilityView: () => import('./views/ProductProfitabilityView'),
  RemindersView: () => import('./views/RemindersView'),
  WorkshopAndTrialsView: () => import('./views/WorkshopAndTrialsView'),
  StaffView: () => import('./views/StaffView'),
  SettingsView: () => import('./views/SettingsView'),
  StorefrontView: () => import('./views/StorefrontView'),
};
const DashboardView = lazy(() => viewLoaders.DashboardView().then((m) => ({ default: m.DashboardView })));
const InventoryView = lazy(() => viewLoaders.InventoryView().then((m) => ({ default: m.InventoryView })));
const CategoriesView = lazy(() => viewLoaders.CategoriesView().then((m) => ({ default: m.CategoriesView })));
const ListOfValuesView = lazy(() => viewLoaders.ListOfValuesView().then((m) => ({ default: m.ListOfValuesView })));
const NewBookingView = lazy(() => viewLoaders.NewBookingView().then((m) => ({ default: m.NewBookingView })));
const RentalBookingsView = lazy(() => viewLoaders.RentalBookingsView().then((m) => ({ default: m.RentalBookingsView })));
const BookingDetailView = lazy(() => viewLoaders.BookingDetailView().then((m) => ({ default: m.BookingDetailView })));
const DressHandoverView = lazy(() => viewLoaders.DressHandoverView().then((m) => ({ default: m.DressHandoverView })));
const DressReturnsView = lazy(() => viewLoaders.DressReturnsView().then((m) => ({ default: m.DressReturnsView })));
const SecurityDepositsView = lazy(() => viewLoaders.SecurityDepositsView().then((m) => ({ default: m.SecurityDepositsView })));
const CustomDressOrdersView = lazy(() => viewLoaders.CustomDressOrdersView().then((m) => ({ default: m.CustomDressOrdersView })));
const SalesView = lazy(() => viewLoaders.SalesView().then((m) => ({ default: m.SalesView })));
const NewSaleView = lazy(() => viewLoaders.NewSaleView().then((m) => ({ default: m.NewSaleView })));
const CustomersView = lazy(() => viewLoaders.CustomersView().then((m) => ({ default: m.CustomersView })));
const CalendarView = lazy(() => viewLoaders.CalendarView().then((m) => ({ default: m.CalendarView })));
const PaymentsView = lazy(() => viewLoaders.PaymentsView().then((m) => ({ default: m.PaymentsView })));
const ExpensesView = lazy(() => viewLoaders.ExpensesView().then((m) => ({ default: m.ExpensesView })));
const DailyReportsView = lazy(() => viewLoaders.DailyReportsView().then((m) => ({ default: m.DailyReportsView })));
const FinancialReportsView = lazy(() => viewLoaders.FinancialReportsView().then((m) => ({ default: m.FinancialReportsView })));
const ProductProfitabilityView = lazy(() => viewLoaders.ProductProfitabilityView().then((m) => ({ default: m.ProductProfitabilityView })));
const RemindersView = lazy(() => viewLoaders.RemindersView().then((m) => ({ default: m.RemindersView })));
const WorkshopAndTrialsView = lazy(() => viewLoaders.WorkshopAndTrialsView().then((m) => ({ default: m.WorkshopAndTrialsView })));
const StaffView = lazy(() => viewLoaders.StaffView().then((m) => ({ default: m.StaffView })));
const SettingsView = lazy(() => viewLoaders.SettingsView().then((m) => ({ default: m.SettingsView })));
const StorefrontView = lazy(() => viewLoaders.StorefrontView().then((m) => ({ default: m.StorefrontView })));

const SchemeView = lazy(() => viewLoaders.SchemeView().then((m) => ({ default: m.SchemeView })));

// Fetch the remaining screens quietly after start-up, so switching between them is instant
window.setTimeout(() => {
  Object.values(viewLoaders).reduce<Promise<unknown>>((chain, load) => chain.then((): Promise<unknown> => load()).catch(() => {}), Promise.resolve());
}, 6000);

const ScreenLoading = () => <div className="screen-loading" aria-label="Loading" />;

// Views

const TAB_PERMISSIONS: Partial<Record<NavTab, PermissionCheckKey>> = {
  inventory: 'canManageInventory',
  categories: 'canManageInventory',
  list_of_values: 'canManageInventory',
  bookings: 'canManageBookings',
  new_booking: 'canManageBookings',
  custom_orders: 'canManageCustomOrders',
  handover: 'canManageHandoversReturns',
  returns: 'canManageHandoversReturns',
  sales: 'canManageSales',
  new_sale: 'canManageSales',
  customers: 'canManageCustomers',
  payments: 'canViewFinancials',
  expenses: 'canViewFinancials',
  daily_reports: 'canViewFinancials',
  financial_reports: 'canViewFinancials',
  product_profitability: 'canViewFinancials',
};

const MainLayout: React.FC = () => {
  const {
    language,
    isSessionLocked,
    authReady,
    accountStatus,
    isLocalOfflineSession,
    currentUser,
    hasPermission,
    hasPendingMigration,
    dismissMigrationBanner,
    settings,
  } = useBoutique();

  const urlParams = useMemo(() => {
    if (typeof window === 'undefined') return { isWebsiteUrl: false, shopParam: undefined };
    const params = new URLSearchParams(window.location.search);
    const isWebsiteUrl =
      params.get('view') === 'website' || window.location.pathname.toLowerCase().startsWith('/shop');
    const shopParam = params.get('shop') || undefined;
    return { isWebsiteUrl, shopParam };
  }, []);

  const [publicWebsiteMode, setPublicWebsiteMode] = useState<boolean>(urlParams.isWebsiteUrl);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [preselectedSaleProductId, setPreselectedSaleProductId] = useState<string | undefined>();
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [migrationModalOpen, setMigrationModalOpen] = useState(false);
  const [bookingsPreset, setBookingsPreset] = useState<{
    filter: 'All' | 'pending_pickup' | 'returnable';
    seq: number;
  }>({ filter: 'All', seq: 0 });

  // Sync browser/website document title & metadata dynamically with store/shop name
  useEffect(() => {
    if (publicWebsiteMode || activeTab === 'website_preview') return;
    const shopTitle = (settings.businessName || '').trim() || 'BOUTIQUE RSP';
    const fullTitle = `${shopTitle} – Luxury Bridal & Partywear Rental & Sales Management`;
    document.title = fullTitle;
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', fullTitle);
    const appleTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (appleTitle) appleTitle.setAttribute('content', shopTitle.slice(0, 24));
  }, [settings.businessName, publicWebsiteMode, activeTab]);

  // Public Standalone Showroom Route (no login required)
  if (publicWebsiteMode) {
    return (
      <Suspense fallback={<ScreenLoading />}><StorefrontView
        shopIdParam={urlParams.shopParam}
        isPublicStandalone={true}
        // Customers who open the public website link (/shop or ?view=website) must NOT see the
        // "Admin Portal" button. It only appears when staff open the website from the login screen.
        onExitPreview={
          urlParams.isWebsiteUrl
            ? undefined
            : () => {
                setPublicWebsiteMode(false);
                if (window.location.search.includes('view=website')) {
                  const url = new URL(window.location.href);
                  url.searchParams.delete('view');
                  window.history.replaceState({}, '', url.toString());
                }
              }
        }
      /></Suspense>
    );
  }

  // Waiting for Firebase Auth persistence hydration
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#070709] text-[#EDE8DF] flex flex-col items-center justify-center p-6">
        <div className="w-16 h-16 rounded-full border-2 border-[#C5A85C]/70 bg-[#121318] flex items-center justify-center animate-pulse shadow-[0_0_30px_rgba(197,168,92,0.2)]">
          <Crown className="w-7 h-7 text-[#C5A85C]" />
        </div>
        <h2 className="mt-4 font-cinzel text-lg font-black tracking-widest text-[#DFCA95]">
          {settings.businessName || 'BOUTIQUE RSP'}
        </h2>
        <p className="mt-1 text-xs text-zinc-400">Connecting secure boutique cloud session...</p>
      </div>
    );
  }

  // Require Firebase Authentication & Active Shop Membership, OR Local Master/Password Session
  if (accountStatus !== 'active' && !isLocalOfflineSession) {
    return <AuthScreen onOpenWebsite={() => setPublicWebsiteMode(true)} />;
  }

  // Quick Counter Screen Lock
  if (isSessionLocked) {
    return <AppLockScreen />;
  }

  // Preview Online Showroom while signed in
  if (activeTab === 'website_preview') {
    return <Suspense fallback={<ScreenLoading />}><StorefrontView onExitPreview={() => setActiveTab('dashboard')} /></Suspense>;
  }

  const openBookingsFilter = (filter: 'All' | 'pending_pickup' | 'returnable') => {
    setSelectedBookingId(null);
    setBookingsPreset((prev) => ({ filter, seq: prev.seq + 1 }));
    setActiveTab('bookings');
  };

  const handleTabChange = (tab: NavTab) => {
    setSelectedBookingId(null);
    if (tab === 'bookings') {
      setBookingsPreset((prev) => ({ filter: 'All', seq: prev.seq + 1 }));
    }
    setActiveTab(tab);
  };

  const canAccessTab = (tab: NavTab): boolean => {
    if (currentUser.role === 'owner') return true;
    if (tab === 'settings') return hasPermission('canManageSettings');
    if (tab === 'staff') return currentUser.role === 'manager';
    if (tab === 'inventory' && hasPermission('canManageBookings')) return true;
    const perm = TAB_PERMISSIONS[tab];
    return perm ? hasPermission(perm) : true;
  };

  const renderActiveView = () => {
    if (!canAccessTab(activeTab)) {
      return (
        <div className="rounded-2xl border border-amber-500/30 bg-[#14151A] p-8 text-center max-w-md mx-auto my-8 space-y-3">
          <ShieldAlert className="w-10 h-10 text-amber-400 mx-auto" />
          <h3 className="text-lg font-cinzel font-bold text-white">Section Restricted</h3>
          <p className="text-xs text-zinc-400">
            Your current role ({currentUser.role.toUpperCase()}) does not have permission to open this section. Contact the Shop Owner to grant access.
          </p>
          <button
            onClick={() => setActiveTab('dashboard')}
            className="px-4 py-2 rounded-xl bg-[#C5A85C] text-black font-bold text-xs cursor-pointer"
          >
            Return to Dashboard
          </button>
        </div>
      );
    }

    switch (activeTab) {
      case 'dashboard':
        return <DashboardView setActiveTab={handleTabChange} onOpenBookingsFilter={openBookingsFilter} />;
      case 'inventory':
        return (
          <InventoryView
            onSellClick={(productId) => {
              setPreselectedSaleProductId(productId);
              handleTabChange('new_sale');
            }}
          />
        );
      case 'categories':
        return <CategoriesView onOpenListOfValues={() => handleTabChange('list_of_values')} />;
      case 'list_of_values':
        return <ListOfValuesView />;
      case 'new_booking':
        return (
          <NewBookingView
            setActiveTab={handleTabChange}
            onBookingCreated={(bookingId) => {
              setSelectedBookingId(bookingId);
              setActiveTab('bookings');
            }}
          />
        );
      case 'new_sale':
        return (
          <NewSaleView
            setActiveTab={handleTabChange}
            preselectedProductId={preselectedSaleProductId}
          />
        );
      case 'bookings':
        if (selectedBookingId) {
          return (
            <BookingDetailView
              bookingId={selectedBookingId}
              onBack={() => setSelectedBookingId(null)}
              onOpenInventory={() => {
                setSelectedBookingId(null);
                setActiveTab('inventory');
              }}
            />
          );
        }
        return (
          <RentalBookingsView
            presetFilter={bookingsPreset}
            onNewBookingClick={() => handleTabChange('new_booking')}
            onHandoverClick={() => handleTabChange('handover')}
            onReturnClick={() => handleTabChange('returns')}
            onOpenBookingDetail={(id) => setSelectedBookingId(id)}
          />
        );
      case 'custom_orders':
        return <CustomDressOrdersView />;
      case 'workshop_trials':
        return <WorkshopAndTrialsView />;
      case 'handover':
        return <DressHandoverView />;
      case 'returns':
        return <DressReturnsView />;
      case 'security_deposits':
        return <SecurityDepositsView />;
      case 'sales':
        return (
          <SalesView
            onNewSaleClick={(productId) => {
              setPreselectedSaleProductId(productId);
              setActiveTab('new_sale');
            }}
          />
        );
      case 'customers':
        return <CustomersView />;
      case 'calendar':
        return <CalendarView />;
      case 'payments':
        return <PaymentsView />;
      case 'scheme':
        return <SchemeView />;
      case 'expenses':
        return <ExpensesView />;
      case 'daily_reports':
        return <DailyReportsView />;
      case 'financial_reports':
        return <FinancialReportsView />;
      case 'product_profitability':
        return <ProductProfitabilityView />;
      case 'reminders':
      case 'notifications':
        return <RemindersView />;
      case 'staff':
        return <StaffView />;
      case 'settings':
        return <SettingsView onOpenMigrationWizard={() => setMigrationModalOpen(true)} onOpenWebsitePreview={() => setActiveTab('website_preview')} />;
      default:
        return <DashboardView setActiveTab={handleTabChange} onOpenBookingsFilter={openBookingsFilter} />;
    }
  };

  return (
    <div
      className={`min-h-screen bg-[#0A0A0B] text-[#EDE8DF] flex overflow-x-hidden max-w-full ${
        language === 'ur' ? 'font-urdu' : 'font-sans'
      }`}
    >
      {/* Sidebar Navigation */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={handleTabChange}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />

      {/* Main Content Area */}
      <div className={`flex-1 flex flex-col min-w-0 max-w-full ${language === 'ur' ? 'lg:mr-72' : 'lg:ml-72'}`}>
        <Header
          onOpenSidebar={() => setIsSidebarOpen(true)}
          setActiveTab={handleTabChange}
          onOpenBookingDetail={(id) => {
            setSelectedBookingId(id);
            setActiveTab('bookings');
          }}
        />

        {/* Local-to-Cloud Migration Prompt Banner for Shop Owner */}
        {hasPendingMigration && currentUser.role === 'owner' && (
          <div className="mx-3 sm:mx-6 lg:mx-8 mt-3 p-3.5 rounded-2xl border border-[#C5A85C]/50 bg-[#C5A85C]/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-amber-100">
              <CloudUpload className="w-4 h-4 text-[#DFCA95] shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-[#DFCA95]">Existing Local Device Data Detected</p>
                <p className="text-zinc-300 text-[11px]">
                  Migrate your local products, bookings, customers & invoices to your shared cloud shop so all staff PCs & phones stay synchronized.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={() => setMigrationModalOpen(true)}
                className="px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black text-xs font-bold cursor-pointer"
              >
                Open Migration Wizard
              </button>
              <button
                onClick={dismissMigrationBanner}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
                title="Dismiss for now"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full min-w-0">
          <Suspense fallback={<ScreenLoading />}>{renderActiveView()}</Suspense>
        </main>
      </div>

      {/* Cloud Migration Modal */}
      <CloudMigrationModal
        isOpen={migrationModalOpen}
        onClose={() => setMigrationModalOpen(false)}
      />

      {/* Offline Connectivity Notification */}
      <OfflineIndicator />
    </div>
  );
};

export default function App() {
  return (
    <BoutiqueProvider>
      <AutoUrdu />
      <SyncAlert />
      <DailySync />
      <MainLayout />
    </BoutiqueProvider>
  );
}
