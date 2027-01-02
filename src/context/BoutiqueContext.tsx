import { buildScheme } from '../lib/scheme';
import { availableFrom } from '../lib/catalogRules';
import { syncAlert } from '../lib/syncAlert';
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
  ReactNode,
} from 'react';
import {
  Product,
  NewProductInput,
  Category,
  Booking,
  BookingLineItem,
  Customer,
  Payment,
  Sale,
  Expense,
  Reminder,
  AuditLog,
  ShopSettings,
  UserRole,
  UserProfile,
  UserPermissionFlags,
  CustomDressOrder,
  CustomOrderProductionStatus,
  OutfitAccessory,
  DressMeasurements,
  TrialAppointment,
  WorkshopTask,
  CollectionListValue,
  ListValueType,
  CloudBackupRecord,
} from '../types';
import {
  initialCategories,
  initialProducts,
  initialCustomers,
  initialBookings,
  initialPayments,
  initialExpenses,
  initialReminders,
  initialShopSettings,
  initialStaffMembers,
  initialCustomOrders,
  initialTrials,
  initialWorkshopTasks,
  initialListValues,
  getCategoryDefaultAccessories,
} from '../lib/seedData';
import {
  getKarachiDateString,
  addDaysToDateStr,
  createUniqueId,
  nextSequentialCode,
} from '../lib/dateUtils';
import { translations, Language } from '../lib/translations';
import {
  db,
  auth,
  configureAuthPersistence,
  DEFAULT_SHOP_ID,
  OperationType,
  handleFirestoreError,
  chunkedWriteBatch,
  chunkedDeleteBatch,
  BatchWriteOperation,
} from '../lib/firebase';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  GoogleAuthProvider,
  signInWithPopup,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  onSnapshot,
  onSnapshotsInSync,
  setDoc,
  deleteDoc,
  runTransaction,
} from 'firebase/firestore';
import { sanitizeForFirestore, scanLocalStorageData, runLocalToCloudMigration, MigrationProgress } from '../lib/migrationService';
import { bootstrapOwnerBackend, relayWebsiteWebhook, verifyMasterLockBackend } from '../lib/adminApi';

export type CloudSyncStatus = 'synced' | 'syncing' | 'offline' | 'error' | 'local' | 'paused';
export type PermissionCheckKey = keyof UserPermissionFlags;

const DEFAULT_ROLE_FLAGS: Record<UserRole, UserPermissionFlags> = {
  owner: {
    canViewFinancials: true,
    canManageInventory: true,
    canManageBookings: true,
    canManageHandoversReturns: true,
    canManageSales: true,
    canManageCustomers: true,
    canManageCustomOrders: true,
    canDeleteRecords: true,
    canManageSettings: true,
    canManageWebsite: true,
  },
  manager: {
    canViewFinancials: true,
    canManageInventory: true,
    canManageBookings: true,
    canManageHandoversReturns: true,
    canManageSales: true,
    canManageCustomers: true,
    canManageCustomOrders: true,
    canDeleteRecords: false,
    canManageSettings: false,
    canManageWebsite: true,
  },
  staff: {
    canViewFinancials: false,
    canManageInventory: false,
    canManageBookings: true,
    canManageHandoversReturns: true,
    canManageSales: true,
    canManageCustomers: true,
    canManageCustomOrders: true,
    canDeleteRecords: false,
    canManageSettings: false,
    canManageWebsite: false,
  },
};

interface BoutiqueContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: typeof translations['en'];
  currentUser: UserProfile;
  setCurrentUser: (user: UserProfile) => void;
  setRole: (role: UserRole) => void;
  staffMembers: UserProfile[];
  addStaffMember: (member: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>) => Promise<UserProfile>;
  updateStaffMember: (uid: string, updates: Partial<UserProfile>) => Promise<void>;
  deleteStaffMember: (uid: string) => Promise<{ success: boolean; error?: string }>;
  switchStaffMember: (uid: string) => void;

  // Cloud Auth & Multi-Tenant Shop State
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  authLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  shopId: string;
  shopMember: UserProfile | null;
  accountStatus: 'unauthenticated' | 'active' | 'deactivated' | 'no_shop';
  isLocalOfflineSession: boolean;
  syncStatus: CloudSyncStatus;
  lastSyncedAt: string | null;
  cloudSyncEnabled: boolean;
  pendingCloudChanges: number;
  setCloudSyncEnabled: (next: boolean) => Promise<{ success: boolean; error?: string }>;
  hasPermission: (key: PermissionCheckKey) => boolean;
  loginWithEmail: (email: string, password: string, remember?: boolean) => Promise<{ success: boolean; error?: string }>;
  loginWithGoogle: (remember?: boolean) => Promise<{ success: boolean; error?: string }>;
  loginWithMasterCodeOrPassword: (secretInput: string) => Promise<{ success: boolean; mode?: 'master' | 'password'; error?: string }>;
  sendPasswordReset: (email: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  bootstrapOwnerAccount: (params: {
    masterToken: string;
    shopName: string;
    shopId?: string;
    ownerName: string;
    email: string;
    password: string;
    phone?: string;
  }) => Promise<{ success: boolean; error?: string; needsProviderHint?: boolean }>;
  connectCloudShop: (params: {
    authMethod: 'existing_session' | 'google' | 'email_signin' | 'email_create';
    email?: string;
    password?: string;
    shopName: string;
    shopIdSlug?: string;
    ownerName: string;
    phone?: string;
    dataMode: 'migrate_local' | 'fresh_shop';
    onProgress?: (p: MigrationProgress) => void;
  }) => Promise<{ success: boolean; shopId?: string; error?: string; needsProviderHint?: boolean }>;
  refreshShopUsers: () => Promise<void>;

  // Migration & Cloud Backups
  hasPendingMigration: boolean;
  dismissMigrationBanner: () => void;
  markMigrationDone: () => void;
  cloudBackups: CloudBackupRecord[];
  createCloudBackup: () => Promise<{ success: boolean; error?: string }>;
  restoreCloudBackup: (backupId: string) => Promise<{ success: boolean; error?: string }>;

  // Public Website Integration
  publishWebsiteCatalog: (overrideSettings?: ShopSettings) => Promise<{ success: boolean; count?: number; error?: string }>;

  // Data
  products: Product[];
  categories: Category[];
  bookings: Booking[];
  customOrders: CustomDressOrder[];
  customers: Customer[];
  payments: Payment[];
  sales: Sale[];
  expenses: Expense[];
  reminders: Reminder[];
  trials: TrialAppointment[];
  workshopTasks: WorkshopTask[];
  listValues: CollectionListValue[];
  auditLogs: AuditLog[];
  settings: ShopSettings;
  isLoading: boolean;

  // Collection Setup - List of Values Actions
  addListValue: (entry: { listType: ListValueType; value: string; printName?: string }) => Promise<CollectionListValue>;
  updateListValue: (id: string, updates: { listType?: ListValueType; value?: string; printName?: string }) => Promise<void>;
  deleteListValue: (id: string) => Promise<void>;

  // Product Actions
  addProduct: (
    product: Omit<
      Product,
      'id' | 'createdAt' | 'updatedAt' | 'rentalCount' | 'totalRentalRevenue' | 'totalSalesRevenue' | 'maintenanceCosts'
    >
  ) => Promise<Product>;
  updateProduct: (id: string, updates: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  importProducts: (items: NewProductInput[]) => Promise<{ added: number; skipped: number }>;

  // Category Actions
  addCategory: (cat: Omit<Category, 'id'>) => Promise<void>;
  updateCategory: (id: string, updates: Partial<Category>) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;

  // Booking Actions
  createBooking: (bookingData: {
    schemeWorker?: string;
    customerId: string;
    customerName: string;
    customerPhone: string;
    customerWhatsapp: string;
    customerAddress: string;
    productId: string;
    quantity?: number;
    items?: BookingLineItem[];
    rentalStartDate: string;
    eventDate: string;
    deliveryDate: string;
    expectedReturnDate: string;
    defaultRentalPrice: number;
    negotiatedRentalPrice: number;
    advancePaid: number;
    securityDepositAmount: number;
    securityType: 'id_card' | 'cash_deposit';
    collectSecurityAtBooking?: boolean;
    holdOriginalIdCard?: boolean;
    idCardVerified?: boolean;
    idCardType?: string;
    idCardNumberMasked?: string;
    idCardHolderName?: string;
    additionalCharges: number;
    discount: number;
    measurements?: DressMeasurements;
    accessories?: OutfitAccessory[];
    customOrderId?: string;
    notes?: string;
    paymentMethod: Payment['method'];
    paymentRef?: string;
  }) => Promise<{ success: boolean; booking?: Booking; error?: string }>;

  updateBooking: (id: string, updates: Partial<Booking>) => Promise<void>;
  deleteBooking: (id: string) => Promise<void>;
  getAvailableQuantityForDates: (
    productId: string,
    startDate: string,
    returnDate: string,
    excludeBookingId?: string
  ) => number;
  isProductAvailable: (
    productId: string,
    startDate: string,
    returnDate: string,
    excludeBookingId?: string,
    requestedQuantity?: number
  ) => boolean;
  getBookingItemsList: (
    b: Pick<
      Booking,
      'productId' | 'productName' | 'productImage' | 'quantity' | 'defaultRentalPrice' | 'negotiatedRentalPrice' | 'items'
    >
  ) => BookingLineItem[];
  getBookingCashSecurityHeld: (bookingId: string) => number;
  getBookingRentalPaid: (bookingId: string) => number;

  // Counter Security, Handover & Return Workflows
  savePickupSecurity: (
    bookingId: string,
    data: {
      holdOriginalIdCard: boolean;
      idCardType?: string;
      idCardNumberMasked?: string;
      idCardHolderName?: string;
      cashDepositToAdd: number;
      method?: Payment['method'];
      receivedInto?: string;
    }
  ) => Promise<{ success: boolean; payment?: Payment; error?: string }>;

  markBookingPickedUp: (
    bookingId: string,
    data?: {
      staffName?: string;
      dressCondition?: string;
      idCardNumberMasked?: string;
      idCardHolderName?: string;
      notes?: string;
    }
  ) => Promise<{ success: boolean; error?: string }>;

  completeHandover: (
    bookingId: string,
    handoverData: {
      remainingPaymentMethod: Payment['method'];
      remainingPaymentRef?: string;
      staffName: string;
      dressCondition: string;
      securityVerified: boolean;
      securityType: 'id_card' | 'cash_deposit';
      holdOriginalIdCard?: boolean;
      cashSecurityPaid?: number;
      idCardType?: string;
      idCardNumberMasked?: string;
      idCardHolderName?: string;
      notes?: string;
    }
  ) => Promise<{ success: boolean; error?: string }>;

  processReturn: (
    bookingId: string,
    returnData: {
      actualReturnDate: string;
      staffName: string;
      dressCondition: string;
      damageDeduction: number;
      damageNotes?: string;
      lateFees: number;
      refundAmount: number;
      extraDamageCollected?: number;
      damagePaymentMethod?: Payment['method'];
      refundMethod?: Payment['method'];
      refundFrom?: string;
      idCardReturnedConfirmed?: boolean;
      cashSecurityReturnedConfirmed?: boolean;
      notes?: string;
    }
  ) => Promise<{ success: boolean; error?: string }>;

  // Customer Actions
  addCustomer: (
    cust: Omit<Customer, 'id' | 'createdAt' | 'updatedAt' | 'totalBookings' | 'totalSales' | 'totalSpent' | 'pendingBalance'>
  ) => Promise<Customer>;
  updateCustomer: (id: string, updates: Partial<Customer>) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;

  // Sales Actions
  deleteSale: (id: string) => Promise<void>;
  createSale: (saleData: {
    schemeWorker?: string;
    productId: string;
    quantity?: number;
    customerId?: string;
    customerName: string;
    customerPhone: string;
    defaultPrice: number;
    negotiatedPrice: number;
    discount: number;
    additionalCharges: number;
    paidAmount: number;
    paymentMethod: Payment['method'];
    notes?: string;
    alterationNotes?: string;
    deliveryStatus?: 'immediate_takeaway' | 'in_alterations' | 'ready_for_pickup' | 'delivered';
    scheduledDeliveryDate?: string;
    accessories?: OutfitAccessory[];
    measurements?: DressMeasurements;
  }) => Promise<{ success: boolean; sale?: Sale; error?: string }>;

  // Custom Orders Actions
  createCustomOrder: (orderData: {
    schemeWorker?: string;
    orderType: 'rent' | 'sale';
    customerId: string;
    customerName: string;
    customerPhone: string;
    customerWhatsapp?: string;
    customerAddress?: string;
    dressName: string;
    category: string;
    referenceImages: string[];
    fabricDetails?: string;
    colorPreferences?: string;
    embroideryDetails?: string;
    specialInstructions?: string;
    assignedArtisan?: string;
    targetDeliveryDate: string;
    eventDate?: string;
    estimatedProductionCost: number;
    agreedPrice: number;
    advancePaid: number;
    securityDepositAmount?: number;
    securityType?: 'id_card' | 'cash_deposit';
    rentalStartDate?: string;
    expectedReturnDate?: string;
    measurements: DressMeasurements;
    accessories: OutfitAccessory[];
    paymentMethod?: Payment['method'];
    paymentRef?: string;
    notes?: string;
  }) => Promise<{ success: boolean; customOrder?: CustomDressOrder; error?: string }>;
  updateCustomOrder: (id: string, updates: Partial<CustomDressOrder>) => Promise<void>;
  updateCustomOrderStatus: (id: string, newStatus: CustomOrderProductionStatus, note?: string) => Promise<void>;
  deleteCustomOrder: (id: string) => Promise<void>;
  saveCustomerMeasurements: (customerId: string, category: string, measurements: DressMeasurements) => Promise<void>;
  getCategoryAccessories: (category: string) => OutfitAccessory[];

  // Expenses Actions
  addExpense: (expense: Omit<Expense, 'id' | 'createdAt' | 'staffName'>) => Promise<void>;
  deleteExpense: (id: string) => Promise<void>;

  // Reminders Actions
  addReminder: (rem: Omit<Reminder, 'id' | 'createdAt' | 'isCompleted'>) => Promise<void>;
  toggleReminder: (id: string) => Promise<void>;
  deleteReminder: (id: string) => Promise<void>;

  // Trials & Workshop Actions
  addTrial: (trial: Omit<TrialAppointment, 'id' | 'createdAt'>) => Promise<TrialAppointment>;
  updateTrial: (id: string, updates: Partial<TrialAppointment>) => Promise<void>;
  deleteTrial: (id: string) => Promise<void>;
  addWorkshopTask: (task: Omit<WorkshopTask, 'id' | 'createdAt'>) => Promise<WorkshopTask>;
  updateWorkshopTask: (id: string, updates: Partial<WorkshopTask>) => Promise<void>;
  completeWorkshopTask: (id: string, restoreProductAvailable?: boolean) => Promise<void>;
  deleteWorkshopTask: (id: string) => Promise<void>;

  // Installment & Balance Collection
  collectPayment: (params: {
    targetType: 'booking' | 'sale' | 'custom_order';
    targetId: string;
    amount: number;
    method: Payment['method'];
    account?: string;
    transactionRef?: string;
    notes?: string;
  }) => Promise<{ success: boolean; payment?: Payment; error?: string }>;

  // Full Backup Export / Restore
  exportBoutiqueBackup: () => Record<string, unknown>;
  importBoutiqueBackup: (data: Record<string, unknown>) => { success: boolean; error?: string };

  // Settings Actions
  updateSettings: (newSettings: Partial<ShopSettings>) => Promise<void>;

  // App Lock & Unlimited Passwords
  isSessionLocked: boolean;
  lockApp: () => void;
  unlockApp: (passwordCode: string) => { success: boolean; matchedLabel?: string };
  unlockMasterWithBackend: (code: string) => Promise<{ success: boolean; error?: string }>;
  toggleAppLock: (locked: boolean) => Promise<void>;
  addAppPassword: (label: string, code: string) => Promise<void>;
  removeAppPassword: (id: string) => Promise<void>;

  // Utilities
  formatPKR: (amount: number) => string;
  generateWhatsAppLink: (phone: string, message: string) => string;
}

const BoutiqueContext = createContext<BoutiqueContextType | undefined>(undefined);

const LOCAL_STORAGE_KEY_PREFIX = 'shadi_boutiques_';

function getLocalOrFallback<T>(key: string, fallback: T): T {
  try {
    const saved = localStorage.getItem(LOCAL_STORAGE_KEY_PREFIX + key);
    if (saved) return JSON.parse(saved);
  } catch (e) {
    console.error(`Error reading ${key} from storage:`, e);
  }
  return fallback;
}

function saveLocal<T>(key: string, val: T): void {
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY_PREFIX + key, JSON.stringify(val));
  } catch {
    // Ignore localStorage quota exceeded when large cloud datasets arrive
  }
}

// ---- Cloud sync ON/OFF (per device): changes made while sync is OFF wait in this queue ----
const PAUSED_QUEUE_STORAGE_KEY = LOCAL_STORAGE_KEY_PREFIX + 'cloud_paused_queue';

interface PausedUpsert {
  colName: string;
  docId: string;
  data: Record<string, unknown>;
  merge?: boolean;
}
interface PausedDelete {
  colName: string;
  docId: string;
}
interface PausedQueue {
  shopId: string | null;
  upserts: Map<string, PausedUpsert>;
  deletes: Map<string, PausedDelete>;
}

function loadPausedQueue(): PausedQueue {
  const q: PausedQueue = { shopId: null, upserts: new Map(), deletes: new Map() };
  try {
    const raw = localStorage.getItem(PAUSED_QUEUE_STORAGE_KEY);
    if (!raw) return q;
    const parsed = JSON.parse(raw) as { shopId?: string | null; upserts?: PausedUpsert[]; deletes?: PausedDelete[] };
    q.shopId = parsed.shopId || null;
    (parsed.upserts || []).forEach((u) => q.upserts.set(`${u.colName}/${u.docId}`, u));
    (parsed.deletes || []).forEach((d) => q.deletes.set(`${d.colName}/${d.docId}`, d));
  } catch {
    // ignore corrupted queue
  }
  return q;
}

function persistPausedQueue(q: PausedQueue): void {
  try {
    if (q.upserts.size === 0 && q.deletes.size === 0) {
      localStorage.removeItem(PAUSED_QUEUE_STORAGE_KEY);
      return;
    }
    localStorage.setItem(
      PAUSED_QUEUE_STORAGE_KEY,
      JSON.stringify({
        shopId: q.shopId,
        upserts: Array.from(q.upserts.values()),
        deletes: Array.from(q.deletes.values()),
      })
    );
  } catch {
    // Ignore localStorage quota errors (queue stays in memory for this session)
  }
}

const pendingLocalWrites = new Map<string, unknown>();
let localFlushTimer: number | null = null;

function flushPendingLocalWrites(): void {
  if (localFlushTimer !== null) {
    window.clearTimeout(localFlushTimer);
    localFlushTimer = null;
  }
  if (pendingLocalWrites.size === 0) return;
  const entries = Array.from(pendingLocalWrites.entries());
  pendingLocalWrites.clear();
  for (const [k, v] of entries) {
    saveLocal(k, v);
  }
}

function scheduleSaveLocal<T>(key: string, val: T): void {
  pendingLocalWrites.set(key, val);
  if (localFlushTimer !== null) return;
  localFlushTimer = window.setTimeout(() => {
    localFlushTimer = null;
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      (window as unknown as { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => void }).requestIdleCallback(
        () => flushPendingLocalWrites(),
        { timeout: 500 }
      );
    } else {
      flushPendingLocalWrites();
    }
  }, 260);
}

function formatFirebaseAuthError(err: unknown): {
  message: string;
  needsProviderHint?: boolean;
  unauthorizedDomain?: string;
} {
  const code = (err as { code?: string })?.code || '';
  const rawMsg = err instanceof Error ? err.message : String(err);
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
  if (code === 'auth/unauthorized-domain' || rawMsg.includes('auth/unauthorized-domain')) {
    return {
      message: `Live domain "${currentHost}" is not authorized in Firebase Authentication yet. Add "${currentHost}" under Firebase Console → Authentication → Settings → Authorized domains.`,
      unauthorizedDomain: currentHost,
    };
  }
  if (code === 'auth/popup-blocked') {
    return {
      message: 'Sign-in popup was blocked by your browser. Please allow popups for this site or sign in with Email & Password.',
    };
  }
  if (code === 'auth/operation-not-allowed') {
    return {
      message:
        'Email/Password sign-in is disabled in Firebase Console. Enable Email/Password under Authentication -> Sign-in method, or use Google Sign-In.',
      needsProviderHint: true,
    };
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return { message: 'Invalid email or password. Please verify your boutique credentials.' };
  }
  if (code === 'auth/too-many-requests') {
    return { message: 'Too many failed login attempts. Please wait a few minutes or reset your password.' };
  }
  if (code === 'auth/email-already-in-use') {
    return { message: 'An account with this email already exists. Please sign in normally.' };
  }
  if (code === 'auth/popup-closed-by-user') {
    return { message: 'Sign-in popup was closed before completing authentication.' };
  }
  if (code === 'auth/network-request-failed') {
    return { message: 'Network error communicating with Firebase Authentication. Check your internet connection.' };
  }
  return { message: rawMsg || 'Authentication failed. Please try again.' };
}

/** Short fingerprint of data that ignores the order of object keys. */
function contentSignature(value: unknown): string {
  const text = JSON.stringify(value, (_key, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => x.localeCompare(y)))
      : v
  );
  let hash = 5381;
  for (let i = 0; i < text.length; i += 1) hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  return `${text.length}:${hash}`;
}

export const BoutiqueProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    return (localStorage.getItem('shadi_lang') as Language) || 'en';
  });

  // Firebase Auth & Shop Membership State
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [shopId, setShopId] = useState<string>(DEFAULT_SHOP_ID);
  const [shopMember, setShopMember] = useState<UserProfile | null>(null);
  const [accountStatus, setAccountStatus] = useState<
    'unauthenticated' | 'active' | 'deactivated' | 'no_shop'
  >('unauthenticated');
  const [localAuthMode, setLocalAuthMode] = useState(false);
  const connectingCloudRef = useRef(false);
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('local');
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  // Cloud auto-sync switch (per device). Default ON = exactly the previous behaviour.
  const [cloudSyncEnabled, setCloudSyncEnabledState] = useState<boolean>(() => {
    try {
      return localStorage.getItem(LOCAL_STORAGE_KEY_PREFIX + 'cloud_sync_enabled') !== '0';
    } catch {
      return true;
    }
  });
  const cloudSyncEnabledRef = useRef<boolean>(cloudSyncEnabled);
  const pausedQueueRef = useRef<PausedQueue | null>(null);
  if (pausedQueueRef.current === null) pausedQueueRef.current = loadPausedQueue();
  const [pendingCloudChanges, setPendingCloudChanges] = useState<number>(
    () => (pausedQueueRef.current ? pausedQueueRef.current.upserts.size + pausedQueueRef.current.deletes.size : 0)
  );
  const [hasPendingMigration, setHasPendingMigration] = useState(false);
  const [cloudBackups, setCloudBackups] = useState<CloudBackupRecord[]>([]);

  const [staffMembers, setStaffMembers] = useState<UserProfile[]>(() => {
    const saved = getLocalOrFallback<UserProfile[]>('staffMembers', initialStaffMembers);
    return Array.isArray(saved) && saved.length > 0 ? saved : initialStaffMembers;
  });

  const [currentUser, setCurrentUser] = useState<UserProfile>(() => {
    const savedList = getLocalOrFallback<UserProfile[]>('staffMembers', initialStaffMembers);
    const list = Array.isArray(savedList) && savedList.length > 0 ? savedList : initialStaffMembers;
    return (
      list.find((m) => m.role === 'owner') ||
      list[0] || {
        uid: 'staff-001',
        name: 'RANA ASIM',
        email: 'shadiboutiques@gmail.com',
        role: 'owner',
        phone: '+92 300 1234567',
      }
    );
  });

  const [products, setProducts] = useState<Product[]>(() => getLocalOrFallback('products', initialProducts));
  const [categories, setCategories] = useState<Category[]>(() => getLocalOrFallback('categories', initialCategories));
  const [payments, setPayments] = useState<Payment[]>(() => getLocalOrFallback('payments', initialPayments));
  const [bookings, setBookings] = useState<Booking[]>(() => {
    const loaded = getLocalOrFallback('bookings', initialBookings);
    const storedPayments = getLocalOrFallback('payments', initialPayments);
    return loaded.map((b) => {
      const ledgerPaid = storedPayments
        .filter((p) => p.bookingId === b.id && (p.type === 'advance' || p.type === 'remaining_rental'))
        .reduce((sum, p) => sum + (p.amount || 0), 0);
      const actualPaid = ledgerPaid > 0 ? ledgerPaid : Math.max(0, b.advancePaid || 0);
      const netPayable = Math.max(0, (b.negotiatedRentalPrice || 0) + (b.additionalCharges || 0) - (b.discount || 0));
      const syncedRemaining = b.status === 'cancelled' ? b.remainingBalance : Math.max(0, netPayable - actualPaid);
      return {
        ...b,
        advancePaid: actualPaid,
        remainingBalance: syncedRemaining,
      };
    });
  });
  const [customOrders, setCustomOrders] = useState<CustomDressOrder[]>(() =>
    getLocalOrFallback('customOrders', initialCustomOrders)
  );
  const [customers, setCustomers] = useState<Customer[]>(() => getLocalOrFallback('customers', initialCustomers));
  const [sales, setSales] = useState<Sale[]>(() => getLocalOrFallback('sales', []));
  const [expenses, setExpenses] = useState<Expense[]>(() => getLocalOrFallback('expenses', initialExpenses));
  const [reminders, setReminders] = useState<Reminder[]>(() => getLocalOrFallback('reminders', initialReminders));
  const [trials, setTrials] = useState<TrialAppointment[]>(() => getLocalOrFallback('trials', initialTrials));
  const [workshopTasks, setWorkshopTasks] = useState<WorkshopTask[]>(() =>
    getLocalOrFallback('workshop', initialWorkshopTasks)
  );
  const [listValues, setListValues] = useState<CollectionListValue[]>(() =>
    getLocalOrFallback('listValues', initialListValues)
  );
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(() =>
    getLocalOrFallback('auditLogs', [
      {
        id: 'log-001',
        action: 'System Initialized',
        details: 'BOUTIQUE RSP cloud-ready portal initialized.',
        staffName: 'System',
        timestamp: new Date().toISOString(),
      },
    ])
  );
  const [settings, setSettings] = useState<ShopSettings>(() => {
    const saved = getLocalOrFallback<Partial<ShopSettings>>('settings', initialShopSettings);
    const cleaned = { ...saved } as Record<string, unknown>;
    delete cleaned.masterLockCode;

    const alreadyBrandMigrated =
      typeof window !== 'undefined' && localStorage.getItem('boutique_rsp_brand_migrated_v1') === '1';
    let resolvedBusinessName = (saved.businessName || '').trim() || initialShopSettings.businessName;
    if (!alreadyBrandMigrated) {
      if (resolvedBusinessName === 'SHADI BOUTIQUES') {
        resolvedBusinessName = 'BOUTIQUE RSP';
      }
      if (typeof window !== 'undefined') {
        try {
          localStorage.setItem('boutique_rsp_brand_migrated_v1', '1');
        } catch {
          // Ignore quota errors
        }
      }
    }

    const savedWc = saved.websiteConfig;
    const defaultWc = initialShopSettings.websiteConfig!;
    const migratedSlug =
      !alreadyBrandMigrated && savedWc?.slug === 'shadi-boutiques'
        ? 'boutique-rsp'
        : savedWc?.slug || defaultWc.slug;
    const migratedPrefix =
      !alreadyBrandMigrated && savedWc?.whatsappOrderPrefix?.includes('SHADI BOUTIQUES')
        ? savedWc.whatsappOrderPrefix.replace(/SHADI BOUTIQUES/g, resolvedBusinessName)
        : savedWc?.whatsappOrderPrefix || defaultWc.whatsappOrderPrefix;

    return {
      ...initialShopSettings,
      ...(cleaned as Partial<ShopSettings>),
      businessName: resolvedBusinessName,
      ownerName: saved.ownerName || 'RANA ASIM',
      billShraits: saved.billShraits || initialShopSettings.billShraits,
      invoicePaperSize: saved.invoicePaperSize || initialShopSettings.invoicePaperSize || 'a4',
      appPasswords:
        Array.isArray(saved.appPasswords) && saved.appPasswords.length > 0
          ? saved.appPasswords
          : initialShopSettings.appPasswords,
      socialLinks: {
        ...(initialShopSettings.socialLinks || {}),
        ...(saved.socialLinks || {}),
      },
      bankDetails: {
        ...(initialShopSettings.bankDetails || {}),
        ...(saved.bankDetails || {}),
      },
      websiteConfig: {
        ...defaultWc,
        ...(savedWc || {}),
        slug: migratedSlug,
        whatsappOrderPrefix: migratedPrefix,
      },
      showcase3D: {
        ...(initialShopSettings.showcase3D || {
          enabled: true,
          connectAllCategories: true,
          connectedCategories: initialCategories.map((c) => c.name),
          defaultCategory: initialCategories[0]?.name || 'BRIDAL LEHENGA',
          autoCycleDresses: true,
          cycleIntervalSeconds: 6,
          showPricesIn3D: true,
        }),
        ...(saved.showcase3D || {}),
      },
    };
  });
  const [isSessionLocked, setIsSessionLocked] = useState<boolean>(() => {
    const saved = getLocalOrFallback<Partial<ShopSettings>>('settings', initialShopSettings);
    return Boolean(saved.isAppLocked);
  });
  const [isLoading, setIsLoading] = useState(false);

  const t = translations[language];
  const isCloudActive = Boolean(
    firebaseUser && auth.currentUser && !localAuthMode && accountStatus === 'active' && shopId
  );
  const isLocalOfflineSession = Boolean(localAuthMode && (!firebaseUser || connectingCloudRef.current));

  // Track connectivity
  useEffect(() => {
    const onOffline = () => setSyncStatus('offline');
    const onOnline = () => setSyncStatus((prev) => (prev === 'offline' && isCloudActive ? 'synced' : prev));
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [isCloudActive]);

  const setLanguage = (lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('shadi_lang', lang);
    document.documentElement.setAttribute('dir', lang === 'ur' ? 'rtl' : 'ltr');
  };

  useEffect(() => {
    document.documentElement.setAttribute('dir', language === 'ur' ? 'rtl' : 'ltr');
  }, [language]);

  // Cache state locally without blocking the main thread during live Firebase sync bursts
  useEffect(() => scheduleSaveLocal('products', products), [products]);
  useEffect(() => scheduleSaveLocal('categories', categories), [categories]);
  useEffect(() => scheduleSaveLocal('bookings', bookings), [bookings]);
  useEffect(() => scheduleSaveLocal('customOrders', customOrders), [customOrders]);
  useEffect(() => scheduleSaveLocal('customers', customers), [customers]);
  useEffect(() => scheduleSaveLocal('payments', payments), [payments]);
  useEffect(() => scheduleSaveLocal('sales', sales), [sales]);
  useEffect(() => scheduleSaveLocal('expenses', expenses), [expenses]);
  useEffect(() => scheduleSaveLocal('reminders', reminders), [reminders]);
  useEffect(() => scheduleSaveLocal('trials', trials), [trials]);
  useEffect(() => scheduleSaveLocal('workshop', workshopTasks), [workshopTasks]);
  useEffect(() => scheduleSaveLocal('listValues', listValues), [listValues]);
  useEffect(() => scheduleSaveLocal('auditLogs', auditLogs), [auditLogs]);
  useEffect(() => scheduleSaveLocal('settings', settings), [settings]);
  useEffect(() => scheduleSaveLocal('staffMembers', staffMembers), [staffMembers]);

  useEffect(() => {
    const handlePageHide = () => flushPendingLocalWrites();
    const handleVisibility = () => {
      if (document.visibilityState === 'hidden') flushPendingLocalWrites();
    };
    window.addEventListener('pagehide', handlePageHide);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      flushPendingLocalWrites();
      window.removeEventListener('pagehide', handlePageHide);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Coalesced sync status & timestamp helpers to avoid cascading top-bar re-renders on burst syncs
  const pendingCloudWritesRef = useRef(0);
  const lastSyncStampUpdateRef = useRef(0);
  const markSyncActivity = useCallback((isComplete: boolean) => {
    const now = Date.now();
    if (!isComplete) {
      setSyncStatus((prev) => (prev === 'syncing' ? prev : 'syncing'));
      return;
    }
    if (pendingCloudWritesRef.current === 0) {
      const nextStatus: CloudSyncStatus = navigator.onLine ? 'synced' : 'offline';
      setSyncStatus((prev) => (prev === nextStatus ? prev : nextStatus));
    }
    if (now - lastSyncStampUpdateRef.current > 450) {
      lastSyncStampUpdateRef.current = now;
      setLastSyncedAt(new Date().toISOString());
    }
  }, []);

  // While cloud sync is OFF, remember what changed so it can be pushed when sync is turned back ON
  const enqueuePaused = useCallback(
    (
      op:
        | { kind: 'upsert'; colName: string; docId: string; data: Record<string, unknown>; merge?: boolean }
        | { kind: 'delete'; colName: string; docId: string }
    ) => {
      const q = pausedQueueRef.current as PausedQueue;
      const currentShop = shopId || null;
      if (q.shopId !== currentShop) {
        q.shopId = currentShop;
        q.upserts.clear();
        q.deletes.clear();
      }
      const key = `${op.colName}/${op.docId}`;
      if (op.kind === 'upsert') {
        const data = { ...op.data };
        if (op.colName === 'settings') delete data.masterLockCode;
        q.deletes.delete(key);
        const prev = q.upserts.get(key);
        q.upserts.set(key, {
          colName: op.colName,
          docId: op.docId,
          data: op.merge === false || !prev ? data : { ...prev.data, ...data },
          merge: op.merge,
        });
      } else {
        q.upserts.delete(key);
        q.deletes.set(key, { colName: op.colName, docId: op.docId });
      }
      persistPausedQueue(q);
      setPendingCloudChanges(q.upserts.size + q.deletes.size);
    },
    [shopId]
  );

  // Cloud Firestore write helpers (instant local persistent cache commit + async server ACK)
  const syncDoc = useCallback(
    async (colName: string, docId: string, data: Record<string, unknown>) => {
      if (!auth.currentUser || !firebaseUser || localAuthMode || accountStatus !== 'active' || !shopId) {
        syncAlert('Yeh device cloud se login nahi (Cloud Sign In karein). Data sirf is device par save hua.');
        return;
      }
      if (!cloudSyncEnabledRef.current) {
        syncAlert('Is device par Cloud Sync OFF hai. Settings mein ON karein.');
        enqueuePaused({ kind: 'upsert', colName, docId, data, merge: true });
        return;
      }
      pendingCloudWritesRef.current += 1;
      markSyncActivity(false);
      const slow = window.setTimeout(() => {
        syncAlert(`${colName}: Firebase server ne 10 seconds mein tasdeeq nahi ki. Internet aur Firestore Usage check karein.`);
      }, 10000);
      void (async () => {
      try {
        const cleaned = sanitizeForFirestore(data) as Record<string, unknown>;
        if (colName === 'settings') {
          delete cleaned.masterLockCode;
          if (typeof cleaned.businessName !== 'string' || !cleaned.businessName.trim()) {
            cleaned.businessName = settings.businessName || 'BOUTIQUE RSP';
          }
        }
        await setDoc(doc(db, `shops/${shopId}/${colName}/${docId}`), cleaned, { merge: true });
      } catch (err) {
        if (!auth.currentUser) {
          setSyncStatus('local');
          return;
        }
        setSyncStatus('error');
        syncAlert(`${colName}: ${err instanceof Error ? err.message : String(err)}`);
        handleFirestoreError(err, OperationType.WRITE, `shops/${shopId}/${colName}/${docId}`);
      } finally {
        window.clearTimeout(slow);
        pendingCloudWritesRef.current = Math.max(0, pendingCloudWritesRef.current - 1);
        if (auth.currentUser) {
          markSyncActivity(true);
        }
      }
      })();
    },
    [firebaseUser, localAuthMode, accountStatus, shopId, markSyncActivity, settings.businessName, enqueuePaused]
  );

  const syncDelete = useCallback(
    async (colName: string, docId: string) => {
      if (!auth.currentUser || !firebaseUser || localAuthMode || accountStatus !== 'active' || !shopId) return;
      if (!cloudSyncEnabledRef.current) {
        enqueuePaused({ kind: 'delete', colName, docId });
        return;
      }
      pendingCloudWritesRef.current += 1;
      markSyncActivity(false);
      try {
        await deleteDoc(doc(db, `shops/${shopId}/${colName}/${docId}`));
      } catch (err) {
        if (!auth.currentUser) {
          setSyncStatus('local');
          return;
        }
        setSyncStatus('error');
        handleFirestoreError(err, OperationType.DELETE, `shops/${shopId}/${colName}/${docId}`);
      } finally {
        pendingCloudWritesRef.current = Math.max(0, pendingCloudWritesRef.current - 1);
        if (auth.currentUser) {
          markSyncActivity(true);
        }
      }
    },
    [firebaseUser, localAuthMode, accountStatus, shopId, markSyncActivity, enqueuePaused]
  );

  const syncBatch = useCallback(
    async (entries: { colName: string; docId: string; data: Record<string, unknown>; merge?: boolean }[]) => {
      if (!auth.currentUser || !firebaseUser || localAuthMode || accountStatus !== 'active' || !shopId || entries.length === 0) return;
      if (!cloudSyncEnabledRef.current) {
        entries.forEach((e) =>
          enqueuePaused({ kind: 'upsert', colName: e.colName, docId: e.docId, data: e.data, merge: e.merge })
        );
        return;
      }
      pendingCloudWritesRef.current += 1;
      markSyncActivity(false);
      try {
        const ops: BatchWriteOperation[] = entries.map((e) => {
          const cleaned = sanitizeForFirestore(e.data) as Record<string, unknown>;
          if (e.colName === 'settings') {
            delete cleaned.masterLockCode;
            if (typeof cleaned.businessName !== 'string' || !cleaned.businessName.trim()) {
              cleaned.businessName = settings.businessName || 'BOUTIQUE RSP';
            }
          }
          return {
            ref: doc(db, `shops/${shopId}/${e.colName}/${e.docId}`),
            data: cleaned,
            merge: e.merge,
          };
        });
        await chunkedWriteBatch(ops);
      } catch (err) {
        if (!auth.currentUser) {
          setSyncStatus('local');
          return;
        }
        setSyncStatus('error');
        handleFirestoreError(err, OperationType.WRITE, `shops/${shopId}/batch_write`);
      } finally {
        pendingCloudWritesRef.current = Math.max(0, pendingCloudWritesRef.current - 1);
        if (auth.currentUser) {
          markSyncActivity(true);
        }
      }
    },
    [firebaseUser, localAuthMode, accountStatus, shopId, markSyncActivity, settings.businessName, enqueuePaused]
  );

  const syncBatchDelete = useCallback(
    async (entries: { colName: string; docId: string }[]) => {
      if (!auth.currentUser || !firebaseUser || localAuthMode || accountStatus !== 'active' || !shopId || entries.length === 0) return;
      if (!cloudSyncEnabledRef.current) {
        entries.forEach((e) => enqueuePaused({ kind: 'delete', colName: e.colName, docId: e.docId }));
        return;
      }
      pendingCloudWritesRef.current += 1;
      markSyncActivity(false);
      try {
        const refs = entries.map((e) => doc(db, `shops/${shopId}/${e.colName}/${e.docId}`));
        await chunkedDeleteBatch(refs);
      } catch (err) {
        if (!auth.currentUser) {
          setSyncStatus('local');
          return;
        }
        setSyncStatus('error');
        handleFirestoreError(err, OperationType.DELETE, `shops/${shopId}/batch_delete`);
      } finally {
        pendingCloudWritesRef.current = Math.max(0, pendingCloudWritesRef.current - 1);
        if (auth.currentUser) {
          markSyncActivity(true);
        }
      }
    },
    [firebaseUser, localAuthMode, accountStatus, shopId, markSyncActivity, enqueuePaused]
  );

  // Turn cloud auto-sync ON/OFF for this device. OFF = keep working locally and queue changes;
  // ON = push everything that changed while OFF, then resume live syncing.
  const setCloudSyncEnabled = useCallback(
    async (next: boolean): Promise<{ success: boolean; error?: string }> => {
      const persistPref = (v: boolean) => {
        try {
          localStorage.setItem(LOCAL_STORAGE_KEY_PREFIX + 'cloud_sync_enabled', v ? '1' : '0');
        } catch {
          // ignore
        }
      };
      if (!next) {
        cloudSyncEnabledRef.current = false;
        persistPref(false);
        setCloudSyncEnabledState(false);
        return { success: true };
      }
      const q = pausedQueueRef.current as PausedQueue;
      if (isCloudActive && shopId) {
        if (q.shopId !== null && q.shopId !== shopId) {
          q.upserts.clear();
          q.deletes.clear();
          persistPausedQueue(q);
          setPendingCloudChanges(0);
        }
        if (!navigator.onLine && (q.upserts.size > 0 || q.deletes.size > 0)) {
          return { success: false, error: 'You are offline. Connect to the internet to turn cloud sync back on.' };
        }
        try {
          for (let pass = 0; pass < 5; pass += 1) {
            const ups = Array.from(q.upserts.entries());
            const dels = Array.from(q.deletes.entries());
            if (ups.length === 0 && dels.length === 0) break;
            const ops: BatchWriteOperation[] = ups.map(([, u]) => {
              const cleaned = sanitizeForFirestore(u.data) as Record<string, unknown>;
              if (u.colName === 'settings') {
                delete cleaned.masterLockCode;
                if (typeof cleaned.businessName !== 'string' || !cleaned.businessName.trim()) {
                  cleaned.businessName = settings.businessName || 'BOUTIQUE RSP';
                }
              }
              return {
                ref: doc(db, `shops/${shopId}/${u.colName}/${u.docId}`),
                data: cleaned,
                merge: u.merge,
              };
            });
            if (ops.length > 0) await chunkedWriteBatch(ops);
            if (dels.length > 0) {
              await chunkedDeleteBatch(dels.map(([, d]) => doc(db, `shops/${shopId}/${d.colName}/${d.docId}`)));
            }
            ups.forEach(([k, u]) => {
              if (q.upserts.get(k) === u) q.upserts.delete(k);
            });
            dels.forEach(([k, d]) => {
              if (q.deletes.get(k) === d) q.deletes.delete(k);
            });
            q.shopId = shopId;
            persistPausedQueue(q);
            setPendingCloudChanges(q.upserts.size + q.deletes.size);
          }
        } catch (err) {
          return {
            success: false,
            error:
              (err instanceof Error && err.message) ||
              'Could not upload your offline changes. Cloud sync was left OFF — please try again.',
          };
        }
      }
      cloudSyncEnabledRef.current = true;
      persistPref(true);
      setCloudSyncEnabledState(true);
      return { success: true };
    },
    [isCloudActive, shopId, settings.businessName]
  );

  // Listen to Firebase Auth state & resolve user's shop membership (with cached shopId parallel fast-path)
  useEffect(() => {
    const memberUnsubHolder: { current: (() => void) | null } = { current: null };
    const clearMemberListener = () => {
      if (memberUnsubHolder.current) {
        memberUnsubHolder.current();
        memberUnsubHolder.current = null;
      }
    };

    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      clearMemberListener();

      setFirebaseUser(user);
      if (!user) {
        setShopMember(null);
        setAccountStatus('unauthenticated');
        setSyncStatus('local');
        setAuthReady(true);
        return;
      }

      if (connectingCloudRef.current) {
        setAuthReady(true);
        return;
      }

      const cachedShopKey = `${LOCAL_STORAGE_KEY_PREFIX}last_shop_${user.uid}`;
      const cachedShopId = localStorage.getItem(cachedShopKey);
      let activeListeningShop: string | null = null;

      const attachMemberListener = (targetShop: string) => {
        if (activeListeningShop === targetShop && memberUnsubHolder.current) return;
        clearMemberListener();
        activeListeningShop = targetShop;
        setShopId(targetShop);
        memberUnsubHolder.current = onSnapshot(
          doc(db, `shops/${targetShop}/users/${user.uid}`),
          (memberSnap) => {
            if (!memberSnap.exists()) {
              setShopMember(null);
              setAccountStatus('deactivated');
              setSyncStatus('error');
              setAuthReady(true);
              return;
            }
            const profile = memberSnap.data() as UserProfile;
            setShopMember(profile);
            if (profile.status === 'deactivated') {
              setAccountStatus('deactivated');
              setSyncStatus('error');
            } else {
              setAccountStatus('active');
              setCurrentUser(profile);
              setSyncStatus(navigator.onLine ? 'synced' : 'offline');
            }
            setAuthReady(true);
          },
          (err) => {
            console.warn('Shop member listener error:', err);
            setAccountStatus('no_shop');
            setAuthReady(true);
          }
        );
      };

      // Immediately pre-attach member listener using cached shopId while verifying user_shops in parallel
      if (cachedShopId) {
        attachMemberListener(cachedShopId);
      }

      try {
        const mapSnap = await getDoc(doc(db, `user_shops/${user.uid}`));
        if (connectingCloudRef.current) {
          setAuthReady(true);
          return;
        }
        if (!mapSnap.exists()) {
          clearMemberListener();
          localStorage.removeItem(cachedShopKey);
          setShopMember(null);
          setAccountStatus('no_shop');
          setSyncStatus('local');
          setAuthReady(true);
          return;
        }
        const mapData = mapSnap.data() as { shopId: string; status?: string };
        const resolvedShopId = mapData.shopId || DEFAULT_SHOP_ID;
        localStorage.setItem(cachedShopKey, resolvedShopId);
        attachMemberListener(resolvedShopId);
      } catch (err) {
        console.warn('Shop membership lookup error:', err);
        if (!cachedShopId) {
          setAccountStatus('no_shop');
          setAuthReady(true);
        }
      }
    });

    return () => {
      unsubAuth();
      clearMemberListener();
    };
  }, []);

  // Attach Real-Time Firestore Listeners for ALL shared shop collections when active
  useEffect(() => {
    if (!firebaseUser || accountStatus !== 'active' || !shopId) return;
    // Cloud sync switched OFF on this device: do not listen for live cloud changes
    if (!cloudSyncEnabled) {
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    markSyncActivity(false);
    const unsubs: (() => void)[] = [];

    let cloudInitialized = Boolean(localStorage.getItem(`${LOCAL_STORAGE_KEY_PREFIX}cloud_migrated_${shopId}`));
    const hydratedCols = new Set<string>();

    const subscribeCol = <T extends { id?: string; uid?: string }>(
      colName: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      sortFn?: (a: T, b: T) => number
    ) => {
      const colRef = collection(db, `shops/${shopId}/${colName}`);
      const unsub = onSnapshot(
        colRef,
        (snap) => {
          if (snap.empty && !cloudInitialized) {
            return;
          }
          if (!snap.empty) {
            cloudInitialized = true;
          }
          // Skip redundant full array map + sort when only sync metadata flipped with zero document changes
          if (hydratedCols.has(colName) && snap.docChanges().length === 0) {
            markSyncActivity(!snap.metadata.hasPendingWrites);
            return;
          }
          hydratedCols.add(colName);
          const docs = snap.docs.map((d) => ({ ...d.data(), id: d.data().id || d.id } as T));
          if (sortFn) docs.sort(sortFn);
          setter(docs);
          markSyncActivity(!snap.metadata.hasPendingWrites);
        },
        (err) => {
          console.warn(`Snapshot listener warning on ${colName}:`, err);
          syncAlert(`${colName} parh nahi saka: ${err.message}`);
        }
      );
      unsubs.push(unsub);
    };

    const byCreatedDesc = <T extends { createdAt?: string }>(a: T, b: T) =>
      String(b.createdAt || '').localeCompare(String(a.createdAt || ''));

    subscribeCol<Product>('products', setProducts, byCreatedDesc);
    subscribeCol<Category>('categories', setCategories);
    subscribeCol<CollectionListValue>('list_values', setListValues, byCreatedDesc);
    subscribeCol<Booking>('bookings', setBookings, byCreatedDesc);
    subscribeCol<CustomDressOrder>('custom_orders', setCustomOrders, byCreatedDesc);
    subscribeCol<Customer>('customers', setCustomers, byCreatedDesc);
    subscribeCol<Payment>('payments', setPayments, byCreatedDesc);
    subscribeCol<Sale>('sales', setSales, byCreatedDesc);
    subscribeCol<Expense>('expenses', setExpenses, byCreatedDesc);
    subscribeCol<Reminder>('reminders', setReminders, byCreatedDesc);
    subscribeCol<TrialAppointment>('trials', setTrials, byCreatedDesc);
    subscribeCol<WorkshopTask>('workshop', setWorkshopTasks, byCreatedDesc);
    subscribeCol<AuditLog>('audit_logs', setAuditLogs, (a, b) =>
      String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
    );

    // Users collection listener (visible for Owner/Manager; safe fail for Staff)
    const usersUnsub = onSnapshot(
      collection(db, `shops/${shopId}/users`),
      (snap) => {
        if (!snap.empty && snap.docChanges().length > 0) {
          setStaffMembers(snap.docs.map((d) => d.data() as UserProfile));
        }
      },
      () => {
        // Staff role doesn't list all users per security rules; ignore cleanly
      }
    );
    unsubs.push(usersUnsub);

    // Cloud Backups listener (Owner only)
    const backupsUnsub = onSnapshot(
      collection(db, `shops/${shopId}/backups`),
      (snap) => {
        if (hydratedCols.has('backups') && snap.docChanges().length === 0) return;
        hydratedCols.add('backups');
        const list = snap.docs.map((d) => ({ ...(d.data() as CloudBackupRecord), id: d.id }));
        list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
        setCloudBackups(list);
      },
      () => {}
    );
    unsubs.push(backupsUnsub);

    // Settings document listener (also marks cloudInitialized once settings doc exists)
    const settingsUnsub = onSnapshot(
      doc(db, `shops/${shopId}/settings/main`),
      (snap) => {
        if (snap.exists()) {
          cloudInitialized = true;
          const remote = snap.data() as Partial<ShopSettings>;
          setSettings((prev) => ({
            ...prev,
            ...remote,
            socialLinks: { ...(prev.socialLinks || {}), ...(remote.socialLinks || {}) },
            bankDetails: { ...(prev.bankDetails || {}), ...(remote.bankDetails || {}) },
            websiteConfig: { ...(prev.websiteConfig || {}), ...(remote.websiteConfig || {}) } as ShopSettings['websiteConfig'],
          }));
        }
        setIsLoading(false);
      },
      () => setIsLoading(false)
    );
    unsubs.push(settingsUnsub);

    // Global snapshot synchronization barrier for ultra-accurate zero-overhead status
    const inSyncUnsub = onSnapshotsInSync(db, () => {
      markSyncActivity(true);
    });
    unsubs.push(inSyncUnsub);

    // Zero-payload server count check (avoids downloading the entire product catalog twice)
    const alreadyMigrated = localStorage.getItem(`${LOCAL_STORAGE_KEY_PREFIX}cloud_migrated_${shopId}`);
    const localSummary = scanLocalStorageData();
    if (!alreadyMigrated && localSummary.totalRecords > 0 && shopMember?.role === 'owner') {
      getCountFromServer(collection(db, `shops/${shopId}/products`))
        .then((countSnap) => {
          if (countSnap.data().count === 0) {
            setHasPendingMigration(true);
          }
        })
        .catch(() => {});
    }

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser, accountStatus, shopId, shopMember?.role, markSyncActivity, cloudSyncEnabled]);

  // Permission Checker
  const hasPermission = useCallback(
    (key: PermissionCheckKey): boolean => {
      const role = shopMember?.role || currentUser.role || 'staff';
      if (role === 'owner') return true;
      const customFlags = shopMember?.permissionFlags || currentUser.permissionFlags;
      if (customFlags && typeof customFlags[key] === 'boolean') {
        return Boolean(customFlags[key]);
      }
      return DEFAULT_ROLE_FLAGS[role]?.[key] ?? false;
    },
    [shopMember, currentUser]
  );

  // Auth Actions
  const clearAuthError = () => setAuthError(null);

  const loginWithEmail = async (
    email: string,
    password: string,
    remember = true
  ): Promise<{ success: boolean; error?: string }> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await configureAuthPersistence(remember);
      await signInWithEmailAndPassword(auth, email.trim(), password);
      return { success: true };
    } catch (err) {
      const mapped = formatFirebaseAuthError(err);
      setAuthError(mapped.message);
      return { success: false, error: mapped.message };
    } finally {
      setAuthLoading(false);
    }
  };

  const loginWithGoogle = async (remember = true): Promise<{ success: boolean; error?: string }> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await configureAuthPersistence(remember);
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
      return { success: true };
    } catch (err) {
      const mapped = formatFirebaseAuthError(err);
      setAuthError(mapped.message);
      return { success: false, error: mapped.message };
    } finally {
      setAuthLoading(false);
    }
  };

  const sendPasswordReset = async (email: string): Promise<{ success: boolean; error?: string }> => {
    const clean = email.trim();
    if (!clean) return { success: false, error: 'Please enter your email address first.' };
    setAuthLoading(true);
    try {
      await sendPasswordResetEmail(auth, clean);
      return { success: true };
    } catch (err) {
      const mapped = formatFirebaseAuthError(err);
      return { success: false, error: mapped.message };
    } finally {
      setAuthLoading(false);
    }
  };

  const loginWithMasterCodeOrPassword = async (
    secretInput: string
  ): Promise<{ success: boolean; mode?: 'master' | 'password'; error?: string }> => {
    const trimmed = secretInput.trim();
    if (!trimmed) {
      return { success: false, error: 'Please enter your Master Code or App Password.' };
    }

    setAuthLoading(true);
    setAuthError(null);
    try {
      const ownerFallback: UserProfile =
        staffMembers.find((m) => m.role === 'owner') || {
          uid: 'local-owner',
          shopId: shopId || DEFAULT_SHOP_ID,
          name: settings.ownerName || 'RANA ASIM',
          email: 'owner@local.boutique',
          role: 'owner',
          status: 'active',
          phone: settings.phone || '',
          title: 'Proprietor & Owner',
          permissionFlags: DEFAULT_ROLE_FLAGS.owner,
        };

      // 1. Check configured Boutique App Passwords first
      const matchedPwd = (settings.appPasswords || []).find((p) => p.code && p.code === trimmed);
      if (matchedPwd) {
        if (autoSyncTimerRef.current) {
          window.clearTimeout(autoSyncTimerRef.current);
          autoSyncTimerRef.current = null;
        }
        setLocalAuthMode(true);
        setFirebaseUser(null);
        setShopMember(null);
        setAccountStatus('unauthenticated');
        setCurrentUser({ ...ownerFallback, permissionFlags: DEFAULT_ROLE_FLAGS.owner });
        setIsSessionLocked(false);
        setSyncStatus('local');
        if (auth.currentUser) {
          void signOut(auth).catch(() => {});
        }
        addAuditLog('Local App Password Login', `Entered boutique locally using key "${matchedPwd.label}".`);
        return { success: true, mode: 'password' };
      }

      // 2. Otherwise verify secret Master Code cleanly on backend (never exposed in client bundle)
      const masterRes = await verifyMasterLockBackend(trimmed);
      if (masterRes.ok && masterRes.masterToken) {
        if (autoSyncTimerRef.current) {
          window.clearTimeout(autoSyncTimerRef.current);
          autoSyncTimerRef.current = null;
        }
        setLocalAuthMode(true);
        setFirebaseUser(null);
        setShopMember(null);
        setAccountStatus('unauthenticated');
        setCurrentUser({ ...ownerFallback, permissionFlags: DEFAULT_ROLE_FLAGS.owner });
        setIsSessionLocked(false);
        setSyncStatus('local');
        if (auth.currentUser) {
          void signOut(auth).catch(() => {});
        }
        addAuditLog('Local Master Code Login', 'Entered boutique locally with backend-verified Master Code.');
        return { success: true, mode: 'master' };
      }

      const errText =
        masterRes.error && !masterRes.error.includes('Invalid Master Registration Lock')
          ? masterRes.error
          : 'Invalid Master Code or App Password. Please check and try again.';
      return { success: false, error: errText };
    } finally {
      setAuthLoading(false);
    }
  };

  const logout = async () => {
    if (autoSyncTimerRef.current) {
      window.clearTimeout(autoSyncTimerRef.current);
      autoSyncTimerRef.current = null;
    }
    setLocalAuthMode(false);
    setFirebaseUser(null);
    setShopMember(null);
    setAccountStatus('unauthenticated');
    setSyncStatus('local');
    if (auth.currentUser) {
      await signOut(auth);
    }
  };

  const sanitizeShopSlug = (raw: string): string => {
    const cleaned = String(raw || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 64);
    return cleaned || `shadi-shop-${Date.now().toString(36)}`;
  };

  const bootstrapOwnerAccount = async (params: {
    masterToken: string;
    shopName: string;
    shopId?: string;
    ownerName: string;
    email: string;
    password: string;
    phone?: string;
  }): Promise<{ success: boolean; error?: string; needsProviderHint?: boolean }> => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      // 1. Try backend Admin SDK bootstrap first
      const backendRes = await bootstrapOwnerBackend(params);
      if (backendRes.ok) {
        await configureAuthPersistence(true);
        await signInWithEmailAndPassword(auth, params.email.trim(), params.password);
        return { success: true };
      }

      // 2. If backend Admin credentials are not configured in this runtime yet,
      // perform initial first-owner bootstrap directly (Firestore rules enforce !exists(shops/{shopId}) & ownerUid == uid!)
      if (backendRes.code === 'ADMIN_SDK_UNCONFIGURED') {
        await configureAuthPersistence(true);
        let userCred;
        try {
          userCred = await createUserWithEmailAndPassword(auth, params.email.trim(), params.password);
        } catch (createErr: unknown) {
          const code = (createErr as { code?: string })?.code;
          if (code === 'auth/email-already-in-use') {
            userCred = await signInWithEmailAndPassword(auth, params.email.trim(), params.password);
          } else {
            throw createErr;
          }
        }

        const uid = userCred.user.uid;
        const targetShopId = params.shopId ? sanitizeShopSlug(params.shopId) : DEFAULT_SHOP_ID;
        const nowIso = new Date().toISOString();

        const ownerProfile: UserProfile = {
          uid,
          shopId: targetShopId,
          email: params.email.trim().toLowerCase(),
          name: params.ownerName.trim() || 'RANA ASIM',
          role: 'owner',
          status: 'active',
          phone: params.phone?.trim() || '',
          title: 'Proprietor & Owner',
          permissions: 'Full unrestricted administrative, user, security & financial access',
          permissionFlags: DEFAULT_ROLE_FLAGS.owner,
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        let shopCreatedOrOwned = false;
        try {
          await setDoc(doc(db, `shops/${targetShopId}`), {
            id: targetShopId,
            name: params.shopName.trim() || 'BOUTIQUE RSP',
            ownerUid: uid,
            ownerEmail: params.email.trim().toLowerCase(),
            createdAt: nowIso,
            updatedAt: nowIso,
          });
          shopCreatedOrOwned = true;
        } catch {
          try {
            const existingShop = await getDoc(doc(db, `shops/${targetShopId}`));
            if (existingShop.exists() && existingShop.data()?.ownerUid === uid) {
              shopCreatedOrOwned = true;
            }
          } catch {
            shopCreatedOrOwned = false;
          }
        }

        if (shopCreatedOrOwned) {
          try {
            await setDoc(doc(db, `shops/${targetShopId}/users/${uid}`), ownerProfile);
          } catch {
            // Owner profile doc may already exist
          }
          try {
            await setDoc(
              doc(db, `user_shops/${uid}`),
              {
                uid,
                shopId: targetShopId,
                role: 'owner',
                status: 'active',
                updatedAt: nowIso,
              },
              { merge: true }
            );
          } catch {
            // User-to-shop mapping may already exist
          }
          setLocalAuthMode(false);
          setShopId(targetShopId);
          setShopMember(ownerProfile);
          setAccountStatus('active');
          setCurrentUser(ownerProfile);
          return { success: true };
        }
        return {
          success: false,
          error: 'This boutique ID already has a different registered Owner. Choose a unique Shop ID or sign in.',
        };
      }

      setAuthError(backendRes.error || 'Owner registration failed.');
      return { success: false, error: backendRes.error };
    } catch (err) {
      const mapped = formatFirebaseAuthError(err);
      setAuthError(mapped.message);
      return { success: false, error: mapped.message, needsProviderHint: mapped.needsProviderHint };
    } finally {
      setAuthLoading(false);
    }
  };

  const connectCloudShop = async (params: {
    authMethod: 'existing_session' | 'google' | 'email_signin' | 'email_create';
    email?: string;
    password?: string;
    shopName: string;
    shopIdSlug?: string;
    ownerName: string;
    phone?: string;
    dataMode: 'migrate_local' | 'fresh_shop';
    onProgress?: (p: MigrationProgress) => void;
  }): Promise<{ success: boolean; shopId?: string; error?: string; needsProviderHint?: boolean }> => {
    setAuthLoading(true);
    setAuthError(null);
    connectingCloudRef.current = true;
    try {
      await configureAuthPersistence(true);
      let activeUser = auth.currentUser;

      if (params.authMethod === 'google') {
        const provider = new GoogleAuthProvider();
        const cred = await signInWithPopup(auth, provider);
        activeUser = cred.user;
      } else if (params.authMethod === 'email_signin') {
        const cred = await signInWithEmailAndPassword(auth, (params.email || '').trim(), params.password || '');
        activeUser = cred.user;
      } else if (params.authMethod === 'email_create') {
        const cleanEmail = (params.email || '').trim();
        try {
          const cred = await createUserWithEmailAndPassword(auth, cleanEmail, params.password || '');
          activeUser = cred.user;
        } catch (createErr: unknown) {
          const code = (createErr as { code?: string })?.code;
          if (code === 'auth/email-already-in-use') {
            const cred = await signInWithEmailAndPassword(auth, cleanEmail, params.password || '');
            activeUser = cred.user;
          } else {
            throw createErr;
          }
        }
      } else if (!activeUser) {
        return {
          success: false,
          error: 'Please sign in with Google or Email/Password to connect Firebase.',
        };
      }

      if (!activeUser) {
        return { success: false, error: 'Firebase authentication did not return a user session.' };
      }

      setFirebaseUser(activeUser);
      const uid = activeUser.uid;
      const targetShopId = sanitizeShopSlug(params.shopIdSlug || params.shopName || DEFAULT_SHOP_ID);
      const nowIso = new Date().toISOString();
      const cleanShopName = params.shopName.trim() || settings.businessName || 'BOUTIQUE RSP';
      const cleanOwnerName = params.ownerName.trim() || settings.ownerName || activeUser.displayName || 'RANA ASIM';
      const cleanEmail = (activeUser.email || params.email || '').trim().toLowerCase();

      let shopReady = false;
      try {
        await setDoc(doc(db, `shops/${targetShopId}`), {
          id: targetShopId,
          name: cleanShopName,
          ownerUid: uid,
          ownerEmail: cleanEmail,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
        shopReady = true;
      } catch {
        try {
          const existingShop = await getDoc(doc(db, `shops/${targetShopId}`));
          if (existingShop.exists() && existingShop.data()?.ownerUid === uid) {
            await setDoc(
              doc(db, `shops/${targetShopId}`),
              { name: cleanShopName, updatedAt: nowIso },
              { merge: true }
            );
            shopReady = true;
          }
        } catch {
          shopReady = false;
        }
      }

      if (!shopReady) {
        return {
          success: false,
          error: `Shop ID "${targetShopId}" belongs to another Owner account. Please enter a unique Shop ID or click Generate Unique ID.`,
        };
      }

      const ownerProfile: UserProfile = {
        uid,
        shopId: targetShopId,
        email: cleanEmail,
        name: cleanOwnerName,
        role: 'owner',
        status: 'active',
        phone: params.phone?.trim() || settings.phone || '',
        title: 'Proprietor & Owner',
        permissions: 'Full unrestricted administrative, user, security & financial access',
        permissionFlags: DEFAULT_ROLE_FLAGS.owner,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      try {
        await setDoc(doc(db, `shops/${targetShopId}/users/${uid}`), ownerProfile);
      } catch {
        // Verify owner membership actually exists and is active before proceeding
        const existingMember = await getDoc(doc(db, `shops/${targetShopId}/users/${uid}`));
        if (!existingMember.exists() || existingMember.data()?.status !== 'active') {
          return {
            success: false,
            error: `Could not verify active Owner profile on cloud shop "${targetShopId}". Check Firestore permissions and try again.`,
          };
        }
      }

      await setDoc(
        doc(db, `user_shops/${uid}`),
        {
          uid,
          shopId: targetShopId,
          role: 'owner',
          status: 'active',
          updatedAt: nowIso,
        },
        { merge: true }
      );
      localStorage.setItem(`${LOCAL_STORAGE_KEY_PREFIX}last_shop_${uid}`, targetShopId);

      const updatedSettings: ShopSettings = {
        ...settings,
        businessName: cleanShopName,
        ownerName: cleanOwnerName,
        phone: params.phone?.trim() || settings.phone,
        updatedAt: nowIso,
      };

      if (params.dataMode === 'fresh_shop') {
        localStorage.setItem(`${LOCAL_STORAGE_KEY_PREFIX}cloud_migrated_${targetShopId}`, nowIso);
        setProducts([]);
        setCategories(initialCategories);
        setListValues(initialListValues);
        setBookings([]);
        setCustomOrders([]);
        setCustomers([]);
        setPayments([]);
        setSales([]);
        setExpenses([]);
        setReminders([]);
        setTrials([]);
        setWorkshopTasks([]);
        setAuditLogs([
          {
            id: 'log-' + Date.now(),
            action: 'New Cloud Shop Started',
            details: `Started fresh cloud shop "${cleanShopName}" (${targetShopId}) in Firestore.`,
            staffName: cleanOwnerName,
            timestamp: nowIso,
          },
        ]);
        setSettings(updatedSettings);
        saveLocal('settings', updatedSettings);

        const bootstrapOps: BatchWriteOperation[] = [
          {
            ref: doc(db, `shops/${targetShopId}/settings/main`),
            data: sanitizeForFirestore(updatedSettings) as unknown as Record<string, unknown>,
            merge: true,
          },
          ...initialCategories.map((cat) => ({
            ref: doc(db, `shops/${targetShopId}/categories/${cat.id}`),
            data: sanitizeForFirestore(cat) as unknown as Record<string, unknown>,
            merge: true,
          })),
          ...initialListValues.map((lv) => ({
            ref: doc(db, `shops/${targetShopId}/list_values/${lv.id}`),
            data: sanitizeForFirestore(lv) as unknown as Record<string, unknown>,
            merge: true,
          })),
        ];
        await chunkedWriteBatch(bootstrapOps);
      } else {
        setSettings(updatedSettings);
        saveLocal('settings', updatedSettings);
        const res = await runLocalToCloudMigration(
          targetShopId,
          'replace_cloud',
          (p) => params.onProgress?.(p)
        );
        if (res.failedItems.length === 0) {
          localStorage.setItem(`${LOCAL_STORAGE_KEY_PREFIX}cloud_migrated_${targetShopId}`, nowIso);
        }
      }

      setShopId(targetShopId);
      setShopMember(ownerProfile);
      setCurrentUser(ownerProfile);
      setAccountStatus('active');
      setLocalAuthMode(false);
      setHasPendingMigration(false);
      setSyncStatus(navigator.onLine ? 'synced' : 'offline');
      setLastSyncedAt(nowIso);
      return { success: true, shopId: targetShopId };
    } catch (err) {
      const mapped = formatFirebaseAuthError(err);
      setAuthError(mapped.message);
      return { success: false, error: mapped.message, needsProviderHint: mapped.needsProviderHint };
    } finally {
      connectingCloudRef.current = false;
      setAuthLoading(false);
    }
  };

  const refreshShopUsers = async () => {
    if (!isCloudActive) return;
    try {
      const snap = await getDocs(collection(db, `shops/${shopId}/users`));
      if (!snap.empty) {
        setStaffMembers(snap.docs.map((d) => d.data() as UserProfile));
      }
    } catch {
      // Ignore permission failure for non-owners
    }
  };

  const dismissMigrationBanner = () => setHasPendingMigration(false);
  const markMigrationDone = () => {
    localStorage.setItem(`${LOCAL_STORAGE_KEY_PREFIX}cloud_migrated_${shopId}`, new Date().toISOString());
    setHasPendingMigration(false);
  };

  // Audit log helper
  const addAuditLog = useCallback(
    (action: string, details: string, entityType?: string, entityId?: string) => {
      const newLog: AuditLog = {
        id: 'log-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
        action,
        details,
        staffName: currentUser.name,
        timestamp: new Date().toISOString(),
        entityType,
        entityId,
      };
      setAuditLogs((prev) => [newLog, ...prev]);
      if (auth.currentUser && firebaseUser && !localAuthMode && accountStatus === 'active' && shopId) {
        if (!cloudSyncEnabledRef.current) {
          enqueuePaused({
            kind: 'upsert',
            colName: 'audit_logs',
            docId: newLog.id,
            data: newLog as unknown as Record<string, unknown>,
          });
          return;
        }
        setDoc(doc(db, `shops/${shopId}/audit_logs/${newLog.id}`), sanitizeForFirestore(newLog)).catch(() => {});
      }
    },
    [currentUser.name, firebaseUser, localAuthMode, accountStatus, shopId, enqueuePaused]
  );

  // Public Website 1-Click Publish Helper
  const publishWebsiteCatalog = useCallback(
    async (overrideSettings?: ShopSettings): Promise<{ success: boolean; count?: number; error?: string }> => {
      const activeSettings = overrideSettings || settings;
      const wc = activeSettings.websiteConfig || {
        enabled: true,
        slug: 'boutique-rsp',
        headline: 'Royal Pakistani Bridal & Groom Couture',
        subheadline: 'Handcrafted Zardozi Lehengas, Signature Maxis & Sherwanis.',
        autoSyncOnChange: true,
        showPrices: true,
        showAvailabilityBadge: true,
      };
      const nowIso = new Date().toISOString();

      // Sanitize catalog: NEVER expose internal purchasePrice or maintenanceCosts!
      const publicProducts = products.map((p) => ({
        id: p.id,
        sku: p.sku || p.id.toUpperCase(),
        name: p.name,
        category: p.category,
        subcategory: p.subcategory,
        fabric: p.fabric,
        color: p.color,
        size: p.size,
        description: p.description,
        designDetails: p.designDetails || '',
        defaultRentalPrice: wc.showPrices ? p.defaultRentalPrice : 0,
        defaultSellingPrice: wc.showPrices ? p.defaultSellingPrice : 0,
        status: p.status,
        availableOn: availableFrom(p.id, bookings),
        availableFor: p.availableFor,
        sections: p.sections || [],
        images: (p.images || []).filter((img) => !img.startsWith('data:') || img.length < 350_000),
      }));

      const resolvedShowcase3D = activeSettings.showcase3D ||
        initialShopSettings.showcase3D || {
          enabled: true,
          connectAllCategories: true,
          connectedCategories: categories.map((c) => c.name),
          defaultCategory: categories[0]?.name || 'BRIDAL LEHENGA',
          autoCycleDresses: true,
          cycleIntervalSeconds: 6,
          showPricesIn3D: true,
        };

      const publicPayload = sanitizeForFirestore({
        shopId: shopId || DEFAULT_SHOP_ID,
        enabled: Boolean(wc.enabled),
        businessName: activeSettings.businessName || 'BOUTIQUE RSP',
        ownerName: activeSettings.ownerName || 'RANA ASIM',
        tagline: activeSettings.tagline || 'Luxury Bridal Couture & Designer Rentals',
        logoUrl: activeSettings.logoUrl || '',
        phone: activeSettings.phone || '',
        whatsapp: activeSettings.whatsapp || '',
        address: activeSettings.address || '',
        currency: activeSettings.currency || 'PKR',
        rentalTerms: activeSettings.rentalTerms || '',
        socialLinks: activeSettings.socialLinks || {},
        websiteConfig: {
          ...wc,
          lastPublishedAt: nowIso,
          publishedItemCount: publicProducts.length,
        },
        showcase3D: resolvedShowcase3D,
        categories,
        products: publicProducts,
        updatedAt: nowIso,
      });

      if (!auth.currentUser || !isCloudActive) {
        return {
          success: false,
          error: 'Sign in with your active Cloud Firebase boutique account before publishing live website catalog.',
        };
      }

      try {
        await setDoc(doc(db, `public_catalog/${shopId || DEFAULT_SHOP_ID}`), publicPayload, { merge: true });
        if (wc.webhookUrl && /^https?:\/\//i.test(wc.webhookUrl)) {
          await relayWebsiteWebhook(wc.webhookUrl, publicPayload);
        }
        const nextSettings: ShopSettings = {
          ...activeSettings,
          websiteConfig: {
            ...wc,
            lastPublishedAt: nowIso,
            publishedItemCount: publicProducts.length,
          },
          showcase3D: resolvedShowcase3D,
          updatedAt: nowIso,
        };
        setSettings(nextSettings);
        if (auth.currentUser && firebaseUser && !localAuthMode && accountStatus === 'active' && shopId) {
          await syncDoc('settings', 'main', nextSettings as unknown as Record<string, unknown>);
        }
        addAuditLog(
          'Website Catalog Published',
          `Published ${publicProducts.length} boutique item(s) to public website catalog.`
        );
        return { success: true, count: publicProducts.length };
      } catch (err) {
        return {
          success: false,
          error: err instanceof Error ? err.message : 'Failed to publish website catalog.',
        };
      }
    },
    [settings, products, categories, shopId, isCloudActive, firebaseUser, localAuthMode, accountStatus, syncDoc, addAuditLog, bookings]
  );

  // Auto-sync public website catalog cleanly when enabled & inventory/settings mutate
  const autoSyncTimerRef = useRef<number | null>(null);
  const autoSyncBootedRef = useRef(false);
  const isCloudActiveRef = useRef(isCloudActive);
  isCloudActiveRef.current = isCloudActive;
  const publishCatalogRef = useRef(publishWebsiteCatalog);
  publishCatalogRef.current = publishWebsiteCatalog;

  useEffect(() => {
    if (!isCloudActive) {
      if (autoSyncTimerRef.current) {
        window.clearTimeout(autoSyncTimerRef.current);
        autoSyncTimerRef.current = null;
      }
      return;
    }
    if (!autoSyncBootedRef.current) {
      autoSyncBootedRef.current = true;
      return;
    }
    if (!settings.websiteConfig?.enabled || !settings.websiteConfig?.autoSyncOnChange) return;
    if (autoSyncTimerRef.current) window.clearTimeout(autoSyncTimerRef.current);
    // Publish only when the website content really changed. Publishing also saves settings, which comes
    // back from the cloud as new objects and would otherwise start another publish, endlessly.
    const signature = contentSignature([[...products].sort((a, b) => a.id.localeCompare(b.id)), [...categories].sort((a, b) => a.id.localeCompare(b.id)), settings.businessName, settings.tagline, settings.showcase3D, products.map((p) => availableFrom(p.id, bookings)).sort()]);
    const signatureKey = `${LOCAL_STORAGE_KEY_PREFIX}published_signature_${shopId}`;
    if (localStorage.getItem(signatureKey) === signature) return;
    autoSyncTimerRef.current = window.setTimeout(() => {
      if (!auth.currentUser || !isCloudActiveRef.current) return;
      // Remember before publishing, so a slow server cannot cause a second attempt for the same content
      localStorage.setItem(signatureKey, signature);
      publishCatalogRef.current().catch(() => {});
    }, 5000);
    return () => {
      if (autoSyncTimerRef.current) {
        window.clearTimeout(autoSyncTimerRef.current);
        autoSyncTimerRef.current = null;
      }
    };
  }, [products, categories, settings.businessName, settings.tagline, settings.showcase3D, settings.websiteConfig?.enabled, settings.websiteConfig?.autoSyncOnChange, isCloudActive, bookings]);

  const setRole = (role: UserRole) => {
    if (isCloudActive) return; // In live cloud sessions, roles come strictly from verified Firestore membership
    const matched = staffMembers.find((m) => m.role === role);
    if (matched) {
      setCurrentUser(matched);
      addAuditLog('Role Switched', `Active session switched to ${matched.name} (${role.toUpperCase()})`);
    }
  };

  const switchStaffMember = (uid: string) => {
    if (isCloudActive) return;
    const target = staffMembers.find((m) => m.uid === uid);
    if (!target) return;
    setCurrentUser(target);
    addAuditLog('Staff Session Switched', `Active user switched to ${target.name} (${target.role.toUpperCase()})`);
  };

  const addStaffMember = async (
    member: Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>
  ): Promise<UserProfile> => {
    const nowIso = new Date().toISOString();
    const newMember: UserProfile = {
      ...member,
      uid: 'staff-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
      name: member.name.trim(),
      email: member.email.trim(),
      status: member.status || 'active',
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setStaffMembers((prev) => [...prev, newMember]);
    addAuditLog('Staff / Manager Added', `Added ${newMember.name} as ${newMember.role.toUpperCase()}`, 'Staff', newMember.uid);
    return newMember;
  };

  const updateStaffMember = async (uid: string, updates: Partial<UserProfile>) => {
    const nowIso = new Date().toISOString();
    setStaffMembers((prev) => prev.map((m) => (m.uid === uid ? { ...m, ...updates, updatedAt: nowIso } : m)));
    setCurrentUser((prev) => (prev.uid === uid ? { ...prev, ...updates, updatedAt: nowIso } : prev));
    const target = staffMembers.find((m) => m.uid === uid);
    addAuditLog(
      'Staff / Manager Updated',
      `Updated profile for ${updates.name || target?.name || uid}`,
      'Staff',
      uid
    );
  };

  const deleteStaffMember = async (uid: string): Promise<{ success: boolean; error?: string }> => {
    const target = staffMembers.find((m) => m.uid === uid);
    if (!target) return { success: false, error: 'Team member not found.' };

    const ownerCount = staffMembers.filter((m) => m.role === 'owner').length;
    if (target.role === 'owner' && ownerCount <= 1) {
      return { success: false, error: 'Cannot remove the sole Owner account.' };
    }

    const remaining = staffMembers.filter((m) => m.uid !== uid);
    setStaffMembers(remaining);

    if (currentUser.uid === uid) {
      const fallback = remaining.find((m) => m.role === 'owner') || remaining[0];
      if (fallback) setCurrentUser(fallback);
    }

    addAuditLog(
      'Staff / Manager Removed',
      `Removed ${target.name} (${target.role.toUpperCase()}) from boutique team`,
      'Staff',
      uid
    );
    return { success: true };
  };

  // Currency formatting
  const formatPKR = useCallback(
    (amount: number): string => {
      const formatted = Math.round(amount || 0).toLocaleString('en-PK');
      return language === 'ur' ? `روپے ${formatted}` : `PKR ${formatted}`;
    },
    [language]
  );

  // WhatsApp Link Helper
  const generateWhatsAppLink = useCallback((phone: string, message: string): string => {
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    const standardPhone = cleanPhone.startsWith('0') ? '92' + cleanPhone.slice(1) : cleanPhone;
    return `https://wa.me/${standardPhone}?text=${encodeURIComponent(message)}`;
  }, []);

  // Helper to resolve line items for single-item or multi-item bookings
  const getBookingItemsList = useCallback(
    (
      b: Pick<
        Booking,
        'productId' | 'productName' | 'productImage' | 'quantity' | 'defaultRentalPrice' | 'negotiatedRentalPrice' | 'items'
      >
    ): BookingLineItem[] => {
      if (b.items && b.items.length > 0) return b.items;
      return [
        {
          productId: b.productId,
          productName: b.productName,
          productImage: b.productImage,
          quantity: Math.max(1, b.quantity || 1),
          defaultRentalPrice: b.defaultRentalPrice || 0,
          negotiatedRentalPrice: b.negotiatedRentalPrice || 0,
        },
      ];
    },
    []
  );

  // Recomputes accurate physical shop status for a garment across ALL active rented bookings & workshop tasks
  const computeProductStatus = useCallback(
    (product: Product, currentBookings: Booking[], currentTasks: WorkshopTask[]): Product['status'] => {
      const hasOpenTask = currentTasks.some((w) => w.productId === product.id && w.status !== 'completed');
      if (hasOpenTask) return 'maintenance';

      const stock = Math.max(0, product.availableQuantity || 0);
      if (stock <= 0) return 'sold';

      const activeRentedQty = currentBookings
        .filter((b) => b.status === 'rented_out' || b.status === 'overdue')
        .reduce((sum, b) => {
          const qtyForProd = getBookingItemsList(b)
            .filter((i) => i.productId === product.id)
            .reduce((s, i) => s + Math.max(1, i.quantity || 1), 0);
          return sum + qtyForProd;
        }, 0);

      if (activeRentedQty >= stock) return 'rented';
      return 'available';
    },
    [getBookingItemsList]
  );

  // Check available quantity for overlapping dates
  const getAvailableQuantityForDates = useCallback(
    (productId: string, startDate: string, returnDate: string, excludeBookingId?: string): number => {
      const targetProduct = products.find((p) => p.id === productId);
      if (!targetProduct) return 0;
      if (targetProduct.status === 'sold' || targetProduct.status === 'maintenance') return 0;

      const totalStock = Math.max(0, targetProduct.availableQuantity || 0);
      if (totalStock === 0) return 0;

      const newStart = new Date(startDate).getTime();
      const newEnd = new Date(returnDate).getTime();

      const reservedQty = bookings
        .filter((b) => {
          if (b.id === excludeBookingId) return false;
          if (['cancelled', 'returned'].includes(b.status)) return false;

          const bStart = new Date(b.rentalStartDate).getTime();
          const bEnd = new Date(b.expectedReturnDate).getTime();

          return newStart <= bEnd && newEnd >= bStart;
        })
        .reduce((sum, b) => {
          const lineQty = getBookingItemsList(b)
            .filter((item) => item.productId === productId)
            .reduce((s, item) => s + Math.max(1, item.quantity || 1), 0);
          return sum + lineQty;
        }, 0);

      return Math.max(0, totalStock - reservedQty);
    },
    [products, bookings, getBookingItemsList]
  );

  const isProductAvailable = useCallback(
    (
      productId: string,
      startDate: string,
      returnDate: string,
      excludeBookingId?: string,
      requestedQuantity = 1
    ): boolean => {
      const needed = Math.max(1, Math.floor(requestedQuantity || 1));
      return getAvailableQuantityForDates(productId, startDate, returnDate, excludeBookingId) >= needed;
    },
    [getAvailableQuantityForDates]
  );

  const getBookingCashSecurityHeld = useCallback(
    (bookingId: string): number => {
      const booking = bookings.find((b) => b.id === bookingId);
      const ledgerDeposits = payments
        .filter((p) => p.bookingId === bookingId && p.type === 'security_deposit')
        .reduce((sum, p) => sum + (p.amount || 0), 0);
      if (ledgerDeposits > 0) return ledgerDeposits;
      if (typeof booking?.securityDepositCollected === 'number') {
        return Math.max(0, booking.securityDepositCollected);
      }
      if (booking?.status === 'rented_out' && booking.securityType === 'cash_deposit') {
        return Math.max(0, booking.securityDepositAmount || 0);
      }
      return 0;
    },
    [bookings, payments]
  );

  const getBookingRentalPaid = useCallback(
    (bookingId: string): number => {
      const ledgerPaid = payments
        .filter((p) => p.bookingId === bookingId && (p.type === 'advance' || p.type === 'remaining_rental'))
        .reduce((sum, p) => sum + (p.amount || 0), 0);
      if (ledgerPaid > 0) return ledgerPaid;
      const booking = bookings.find((b) => b.id === bookingId);
      return Math.max(0, booking?.advancePaid || 0);
    },
    [bookings, payments]
  );

  // Create Booking (uses Firestore transaction check when cloud active to prevent stock/race conflicts)
  const createBooking = async (bookingData: {
    schemeWorker?: string;
    customerId: string;
    customerName: string;
    customerPhone: string;
    customerWhatsapp: string;
    customerAddress: string;
    productId: string;
    quantity?: number;
    items?: BookingLineItem[];
    rentalStartDate: string;
    eventDate: string;
    deliveryDate: string;
    expectedReturnDate: string;
    defaultRentalPrice: number;
    negotiatedRentalPrice: number;
    advancePaid: number;
    securityDepositAmount: number;
    securityType: 'id_card' | 'cash_deposit';
    collectSecurityAtBooking?: boolean;
    holdOriginalIdCard?: boolean;
    idCardVerified?: boolean;
    idCardType?: string;
    idCardNumberMasked?: string;
    idCardHolderName?: string;
    additionalCharges: number;
    discount: number;
    measurements?: DressMeasurements;
    accessories?: OutfitAccessory[];
    customOrderId?: string;
    notes?: string;
    paymentMethod: Payment['method'];
    paymentRef?: string;
  }) => {
    const fallbackProd = products.find((p) => p.id === bookingData.productId);
    const itemsList: BookingLineItem[] =
      bookingData.items && bookingData.items.length > 0
        ? bookingData.items.map((item) => {
            const p = products.find((prod) => prod.id === item.productId);
            return {
              productId: item.productId,
              productName: item.productName || p?.name || 'Pakistani Bridal Dress',
              productImage: item.productImage || p?.images?.[0] || '',
              category: item.category || p?.category,
              subcategory: item.subcategory || p?.subcategory,
              size: item.size || p?.size,
              color: item.color || p?.color,
              quantity: Math.max(1, Math.floor(item.quantity || 1)),
              defaultRentalPrice: item.defaultRentalPrice ?? p?.defaultRentalPrice ?? 0,
              negotiatedRentalPrice: Math.max(0, Number(item.negotiatedRentalPrice) || 0),
            };
          })
        : [
            {
              productId: bookingData.productId,
              productName: fallbackProd?.name || 'Pakistani Bridal Dress',
              productImage: fallbackProd?.images?.[0] || '',
              category: fallbackProd?.category,
              subcategory: fallbackProd?.subcategory,
              size: fallbackProd?.size,
              color: fallbackProd?.color,
              quantity: Math.max(1, Math.floor(bookingData.quantity || 1)),
              defaultRentalPrice: bookingData.defaultRentalPrice || fallbackProd?.defaultRentalPrice || 0,
              negotiatedRentalPrice: bookingData.negotiatedRentalPrice,
            },
          ];

    const qtyByProduct = new Map<string, number>();
    itemsList.forEach((item) => {
      qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + item.quantity);
    });

    for (const [pid, reqQty] of qtyByProduct.entries()) {
      if (!isProductAvailable(pid, bookingData.rentalStartDate, bookingData.expectedReturnDate, undefined, reqQty)) {
        const prodName = products.find((p) => p.id === pid)?.name || 'Selected dress';
        const freeQty = getAvailableQuantityForDates(pid, bookingData.rentalStartDate, bookingData.expectedReturnDate);
        return {
          success: false,
          error:
            freeQty > 0
              ? `"${prodName}" only has ${freeQty} piece(s) free for the selected dates. Reduce quantity to ${freeQty} or choose another date.`
              : `"${prodName}" is already reserved or rented out for these dates. Please choose another date or dress.`,
        };
      }
    }

    const primaryItem = itemsList[0];
    const totalPieces = itemsList.reduce((sum, i) => sum + i.quantity, 0);
    const summaryProductName = itemsList
      .map((i) => (i.quantity > 1 ? `${i.quantity}x ${i.productName}` : i.productName))
      .join(' + ');
    const sumDefaultRental = itemsList.reduce((sum, i) => sum + (i.defaultRentalPrice || 0) * i.quantity, 0);

    const bookingNumber = nextSequentialCode(bookings.map((b) => b.bookingNumber), 'SB-BKG-', 101);
    const bookingId = createUniqueId('bkg');
    const nowIso = new Date().toISOString();
    const todayStr = getKarachiDateString();

    const totalCost = Math.max(0, bookingData.negotiatedRentalPrice + bookingData.additionalCharges - bookingData.discount);
    const remainingBalance = Math.max(0, totalCost - bookingData.advancePaid);

    const initialStatus =
      bookingData.advancePaid >= totalCost
        ? 'fully_paid'
        : bookingData.advancePaid > 0
        ? 'partially_paid'
        : 'confirmed';

    const collectedCashNow =
      bookingData.collectSecurityAtBooking && bookingData.securityDepositAmount > 0
        ? Math.max(0, Number(bookingData.securityDepositAmount))
        : 0;

    const wantsIdCard = Boolean(
      bookingData.holdOriginalIdCard || (bookingData.securityType === 'id_card' && bookingData.idCardVerified)
    );

    const newBooking: Booking = {
      scheme: buildScheme(bookingData.schemeWorker, bookingData.items?.length ? bookingData.items : [{ productId: bookingData.productId }], bookingData.negotiatedRentalPrice - (bookingData.discount || 0), products, settings, 'rent'),
      id: bookingId,
      bookingNumber,
      customerId: bookingData.customerId,
      customerName: bookingData.customerName,
      customerPhone: bookingData.customerPhone,
      customerWhatsapp: bookingData.customerWhatsapp,
      customerAddress: bookingData.customerAddress,
      productId: primaryItem?.productId || bookingData.productId,
      productName: summaryProductName || fallbackProd?.name || 'Pakistani Bridal Dress',
      productImage: primaryItem?.productImage || fallbackProd?.images?.[0] || '',
      quantity: totalPieces,
      items: itemsList,
      rentalStartDate: bookingData.rentalStartDate,
      eventDate: bookingData.eventDate,
      deliveryDate: bookingData.deliveryDate,
      expectedReturnDate: bookingData.expectedReturnDate,
      defaultRentalPrice: sumDefaultRental || bookingData.defaultRentalPrice,
      negotiatedRentalPrice: bookingData.negotiatedRentalPrice,
      advancePaid: bookingData.advancePaid,
      remainingBalance,
      securityDepositAmount: collectedCashNow > 0 ? collectedCashNow : Math.max(0, bookingData.securityDepositAmount || 0),
      securityDepositCollected: collectedCashNow,
      securityType: bookingData.securityType,
      holdOriginalIdCard: wantsIdCard,
      idCardStatus: wantsIdCard ? 'expected_at_pickup' : 'not_used',
      idCardVerified: bookingData.idCardVerified || false,
      idCardType: bookingData.idCardType,
      verifiedCustomerName: bookingData.customerName,
      idCardNumberMasked: bookingData.idCardNumberMasked,
      idCardHolderName: bookingData.idCardHolderName || bookingData.customerName,
      additionalCharges: bookingData.additionalCharges,
      discount: bookingData.discount,
      status: initialStatus,
      measurements: bookingData.measurements,
      accessories: bookingData.accessories,
      customOrderId: bookingData.customOrderId,
      notes: bookingData.notes,
      preparationChecklist: {
        dryCleaning: false,
        ironing: false,
        damageCheck: false,
        fittingCheck: false,
        dupattaCheck: false,
        accessoriesCheck: false,
        packaging: false,
        finalCheck: false,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const newPaymentsToAdd: Payment[] = [];
    if (bookingData.advancePaid > 0) {
      newPaymentsToAdd.push({
        id: createUniqueId('pay-adv'),
        receiptNumber: nextSequentialCode(payments.map((p) => p.receiptNumber), 'REC-', 101),
        bookingId,
        customerId: bookingData.customerId,
        customerName: bookingData.customerName,
        amount: bookingData.advancePaid,
        type: 'advance',
        method: bookingData.paymentMethod,
        account: 'Cash on hand',
        transactionRef: bookingData.paymentRef,
        date: todayStr,
        staffName: currentUser.name,
        notes: `Advance booking payment for ${summaryProductName}`,
        createdAt: nowIso,
      });
    }
    if (collectedCashNow > 0) {
      newPaymentsToAdd.push({
        id: createUniqueId('pay-sec'),
        receiptNumber: nextSequentialCode(payments.map((p) => p.receiptNumber), 'SEC-DEP-', 201),
        bookingId,
        customerId: bookingData.customerId,
        customerName: bookingData.customerName,
        amount: collectedCashNow,
        type: 'security_deposit',
        method: bookingData.paymentMethod,
        account: 'Cash on hand',
        date: todayStr,
        staffName: currentUser.name,
        notes: `Refundable cash security deposit collected at booking for ${bookingNumber}`,
        createdAt: nowIso,
      });
    }

    const prepDueDate = addDaysToDateStr(bookingData.deliveryDate, -1);
    const returnDueDate = addDaysToDateStr(bookingData.expectedReturnDate, -1);
    const autoReminders: Reminder[] = [
      {
        id: createUniqueId('rem-prep'),
        title: `Prepare ${summaryProductName || 'Dress'} for Delivery`,
        description: `Handover is scheduled for tomorrow to ${bookingData.customerName}. Complete dry clean & packaging.`,
        type: 'delivery_prep',
        dueDate: prepDueDate,
        bookingId,
        customerName: bookingData.customerName,
        customerPhone: bookingData.customerPhone,
        dressName: summaryProductName,
        isCompleted: false,
        priority: 'high',
        createdAt: nowIso,
      },
      {
        id: createUniqueId('rem-ret'),
        title: `Expected Return of ${summaryProductName || 'Dress'}`,
        description: `${bookingData.customerName} is scheduled to return the dress. Inspect condition and verify accessories.`,
        type: 'return_reminder',
        dueDate: returnDueDate,
        bookingId,
        customerName: bookingData.customerName,
        customerPhone: bookingData.customerPhone,
        dressName: summaryProductName,
        isCompleted: false,
        priority: 'high',
        createdAt: nowIso,
      },
    ];

    if (isCloudActive) {
      try {
        await runTransaction(db, async (tx) => {
          for (const [pid, reqQty] of qtyByProduct.entries()) {
            const pRef = doc(db, `shops/${shopId}/products/${pid}`);
            const pSnap = await tx.get(pRef);
            if (pSnap.exists()) {
              const pData = pSnap.data() as Product;
              if (pData.status === 'sold' || pData.status === 'maintenance') {
                throw new Error(`"${pData.name}" was marked unavailable (${pData.status}).`);
              }
              if ((pData.availableQuantity || 0) < reqQty) {
                throw new Error(`Insufficient stock on "${pData.name}" for this booking.`);
              }
            }
          }
          tx.set(doc(db, `shops/${shopId}/bookings/${bookingId}`), sanitizeForFirestore(newBooking));
          for (const pay of newPaymentsToAdd) {
            tx.set(doc(db, `shops/${shopId}/payments/${pay.id}`), sanitizeForFirestore(pay));
          }
          for (const rem of autoReminders) {
            tx.set(doc(db, `shops/${shopId}/reminders/${rem.id}`), sanitizeForFirestore(rem));
          }
        });
      } catch (err) {
        return {
          success: false,
          error: err instanceof Error ? err.message : 'Cloud booking transaction failed.',
        };
      }
    }

    setBookings((prev) => [newBooking, ...prev]);
    if (newPaymentsToAdd.length > 0) setPayments((prev) => [...newPaymentsToAdd, ...prev]);
    setReminders((prev) => [...autoReminders, ...prev]);

    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id === bookingData.customerId) {
          const updated = {
            ...c,
            totalBookings: (c.totalBookings || 0) + 1,
            totalSpent: (c.totalSpent || 0) + bookingData.advancePaid,
            pendingBalance: (c.pendingBalance || 0) + remainingBalance,
            updatedAt: nowIso,
          };
          syncDoc('customers', c.id, updated as unknown as Record<string, unknown>);
          return updated;
        }
        return c;
      })
    );

    addAuditLog(
      'New Booking Created',
      `Booking ${bookingNumber} created for ${bookingData.customerName} - ${summaryProductName}. Agreed Price: PKR ${bookingData.negotiatedRentalPrice}, Advance: PKR ${bookingData.advancePaid}`,
      'Booking',
      bookingId
    );

    return { success: true, booking: newBooking };
  };

  // Save Counter Pickup Security
  const savePickupSecurity = async (
    bookingId: string,
    data: {
      holdOriginalIdCard: boolean;
      idCardType?: string;
      idCardNumberMasked?: string;
      idCardHolderName?: string;
      cashDepositToAdd: number;
      method?: Payment['method'];
      receivedInto?: string;
    }
  ): Promise<{ success: boolean; payment?: Payment; error?: string }> => {
    const booking = bookings.find((b) => b.id === bookingId);
    if (!booking) return { success: false, error: 'Booking not found.' };

    const addCash = Math.max(0, Number(data.cashDepositToAdd) || 0);
    const existingCashHeld = getBookingCashSecurityHeld(bookingId);
    const totalCashAfter = existingCashHeld + addCash;

    if (!data.holdOriginalIdCard && totalCashAfter <= 0) {
      return {
        success: false,
        error: "Please select \"Hold the customer's original ID card\" or enter a custom cash security deposit amount.",
      };
    }

    const nowIso = new Date().toISOString();
    const todayStr = getKarachiDateString();
    let createdSecurityPay: Payment | undefined;

    if (addCash > 0) {
      createdSecurityPay = {
        id: createUniqueId('pay-sec'),
        receiptNumber: nextSequentialCode(payments.map((p) => p.receiptNumber), 'SEC-DEP-', 201),
        bookingId: booking.id,
        customerId: booking.customerId,
        customerName: booking.customerName,
        amount: addCash,
        type: 'security_deposit',
        method: data.method || 'cash',
        account: data.receivedInto || 'Cash on hand',
        date: todayStr,
        staffName: currentUser.name,
        notes: `Refundable cash security deposit held in store escrow for ${booking.bookingNumber}`,
        createdAt: nowIso,
      };
      setPayments((prev) => [createdSecurityPay!, ...prev]);
      syncDoc('payments', createdSecurityPay.id, createdSecurityPay as unknown as Record<string, unknown>);
    }

    const nextIdStatus: Booking['idCardStatus'] = data.holdOriginalIdCard
      ? booking.status === 'rented_out' || booking.status === 'overdue'
        ? 'held_by_studio'
        : 'expected_at_pickup'
      : 'not_used';

    setBookings((prev) =>
      prev.map((b) => {
        if (b.id !== bookingId) return b;
        const updated = {
          ...b,
          holdOriginalIdCard: data.holdOriginalIdCard,
          idCardStatus: nextIdStatus,
          idCardVerified: data.holdOriginalIdCard,
          idCardType: data.holdOriginalIdCard ? data.idCardType || b.idCardType || 'CNIC' : b.idCardType,
          idCardNumberMasked: data.holdOriginalIdCard
            ? data.idCardNumberMasked ?? b.idCardNumberMasked ?? ''
            : b.idCardNumberMasked,
          idCardHolderName: data.holdOriginalIdCard
            ? data.idCardHolderName ?? b.idCardHolderName ?? b.customerName
            : b.idCardHolderName,
          securityDepositCollected: totalCashAfter,
          securityDepositAmount: totalCashAfter,
          securityType: (totalCashAfter > 0 ? 'cash_deposit' : 'id_card') as Booking['securityType'],
          securityReceivedMethod: addCash > 0 ? data.method || 'cash' : b.securityReceivedMethod,
          securityReceivedInto: addCash > 0 ? data.receivedInto || 'Cash on hand' : b.securityReceivedInto,
          updatedAt: nowIso,
        };
        syncDoc('bookings', bookingId, updated as unknown as Record<string, unknown>);
        return updated;
      })
    );

    addAuditLog(
      'Pickup Security Updated',
      `Updated pickup security for ${booking.bookingNumber}`,
      'Booking',
      booking.id
    );

    return { success: true, payment: createdSecurityPay };
  };

  // Counter Handover / Mark Picked Up
  const markBookingPickedUp = async (
    bookingId: string,
    data?: {
      staffName?: string;
      dressCondition?: string;
      idCardNumberMasked?: string;
      idCardHolderName?: string;
      notes?: string;
    }
  ): Promise<{ success: boolean; error?: string }> => {
    const booking = bookings.find((b) => b.id === bookingId);
    if (!booking) return { success: false, error: 'Booking not found.' };

    if (booking.remainingBalance > 0) {
      return {
        success: false,
        error: `Pickup blocked: customer still has a pending balance of PKR ${booking.remainingBalance.toLocaleString('en-PK')}. Collect full balance first.`,
      };
    }

    const cashHeld = getBookingCashSecurityHeld(bookingId);
    const hasIdCard = Boolean(booking.holdOriginalIdCard);

    if (!hasIdCard && cashHeld <= 0) {
      return {
        success: false,
        error: "Pickup blocked: record either the customer's original ID card or a custom cash security deposit first.",
      };
    }

    const nowIso = new Date().toISOString();
    const todayStr = getKarachiDateString();
    const staff = data?.staffName || currentUser.name;

    const updatedBookings = bookings.map((b) => {
      if (b.id !== bookingId) return b;
      const updated = {
        ...b,
        status: 'rented_out' as const,
        actualHandoverDate: nowIso,
        handoverStaff: staff,
        dressConditionAtHandover: data?.dressCondition || b.dressConditionAtHandover || 'Pristine / Inspected at Pickup',
        idCardStatus: (b.holdOriginalIdCard ? 'held_by_studio' : 'not_used') as Booking['idCardStatus'],
        idCardVerified: Boolean(b.holdOriginalIdCard),
        idCardNumberMasked: data?.idCardNumberMasked ?? b.idCardNumberMasked,
        idCardHolderName: data?.idCardHolderName ?? b.idCardHolderName ?? b.customerName,
        securityDepositCollected: cashHeld,
        securityDepositAmount: cashHeld,
        securityType: (cashHeld > 0 ? 'cash_deposit' : 'id_card') as Booking['securityType'],
        notes: data?.notes ? (b.notes ? b.notes + '\n' : '') + `[Picked Up ${todayStr}]: ${data.notes}` : b.notes,
        updatedAt: nowIso,
      };
      syncDoc('bookings', bookingId, updated as unknown as Record<string, unknown>);
      return updated;
    });
    setBookings(updatedBookings);

    const bookedItems = getBookingItemsList(booking);
    const qtyByProd = new Map<string, number>();
    const revByProd = new Map<string, number>();
    bookedItems.forEach((item) => {
      qtyByProd.set(item.productId, (qtyByProd.get(item.productId) || 0) + Math.max(1, item.quantity || 1));
      revByProd.set(item.productId, (revByProd.get(item.productId) || 0) + (item.negotiatedRentalPrice || 0));
    });

    setProducts((prev) =>
      prev.map((p) => {
        const qtyOut = qtyByProd.get(p.id);
        if (!qtyOut) return p;
        const updated = {
          ...p,
          status: computeProductStatus(p, updatedBookings, workshopTasks),
          rentalCount: (p.rentalCount || 0) + 1,
          totalRentalRevenue: (p.totalRentalRevenue || 0) + (revByProd.get(p.id) || 0),
          updatedAt: nowIso,
        };
        syncDoc('products', p.id, updated as unknown as Record<string, unknown>);
        return updated;
      })
    );

    addAuditLog(
      'Booking Marked Picked Up',
      `Booking ${booking.bookingNumber} handed over to ${booking.customerName}.`,
      'Booking',
      booking.id
    );

    return { success: true };
  };

  // Complete Handover Portal Workflow
  const completeHandover = async (
    bookingId: string,
    handoverData: {
      remainingPaymentMethod: Payment['method'];
      remainingPaymentRef?: string;
      staffName: string;
      dressCondition: string;
      securityVerified: boolean;
      securityType: 'id_card' | 'cash_deposit';
      holdOriginalIdCard?: boolean;
      cashSecurityPaid?: number;
      idCardType?: string;
      idCardNumberMasked?: string;
      idCardHolderName?: string;
      notes?: string;
    }
  ) => {
    const booking = bookings.find((b) => b.id === bookingId);
    if (!booking) return { success: false, error: 'Booking not found.' };

    const alreadyHeldCash = getBookingCashSecurityHeld(bookingId);
    const additionalCashInput = Math.max(0, Number(handoverData.cashSecurityPaid) || 0);
    const newlyCollectedCash = Math.max(0, additionalCashInput - alreadyHeldCash);
    const totalCashAfter = alreadyHeldCash + newlyCollectedCash;
    const holdsId = Boolean(handoverData.holdOriginalIdCard || handoverData.securityType === 'id_card');

    if (!holdsId && totalCashAfter <= 0) {
      return {
        success: false,
        error: "Pickup security required: either hold customer's original ID card or collect a custom cash security deposit.",
      };
    }

    const remainingBal = booking.remainingBalance;
    const nowIso = new Date().toISOString();
    const todayStr = getKarachiDateString();

    const addedHandoverPayments: Payment[] = [];
    if (remainingBal > 0) {
      addedHandoverPayments.push({
        id: createUniqueId('pay-rem'),
        receiptNumber: nextSequentialCode(payments.map((p) => p.receiptNumber), 'REC-', 101),
        bookingId: booking.id,
        customerId: booking.customerId,
        customerName: booking.customerName,
        amount: remainingBal,
        type: 'remaining_rental',
        method: handoverData.remainingPaymentMethod,
        account: 'Cash on hand',
        transactionRef: handoverData.remainingPaymentRef,
        date: todayStr,
        staffName: handoverData.staffName,
        notes: `Final remaining rental payment cleared before dress handover for ${booking.productName}`,
        createdAt: nowIso,
      });
    }
    if (newlyCollectedCash > 0) {
      addedHandoverPayments.push({
        id: createUniqueId('pay-sec'),
        receiptNumber: nextSequentialCode(payments.map((p) => p.receiptNumber), 'SEC-DEP-', 201),
        bookingId: booking.id,
        customerId: booking.customerId,
        customerName: booking.customerName,
        amount: newlyCollectedCash,
        type: 'security_deposit',
        method: 'cash',
        account: 'Cash on hand',
        date: todayStr,
        staffName: handoverData.staffName,
        notes: `Refundable cash security deposit held in store escrow for ${booking.bookingNumber}`,
        createdAt: nowIso,
      });
    }

    const handoverWrites: { colName: string; docId: string; data: Record<string, unknown> }[] = [];

    if (addedHandoverPayments.length > 0) {
      setPayments((prev) => [...addedHandoverPayments, ...prev]);
      addedHandoverPayments.forEach((p) =>
        handoverWrites.push({ colName: 'payments', docId: p.id, data: p as unknown as Record<string, unknown> })
      );
    }

    const updatedBookings = bookings.map((b) => {
      if (b.id === bookingId) {
        const updated = {
          ...b,
          status: 'rented_out' as const,
          remainingBalance: 0,
          advancePaid: (b.advancePaid || 0) + remainingBal,
          actualHandoverDate: nowIso,
          handoverStaff: handoverData.staffName,
          dressConditionAtHandover: handoverData.dressCondition,
          securityType: (totalCashAfter > 0 ? 'cash_deposit' : 'id_card') as Booking['securityType'],
          holdOriginalIdCard: holdsId,
          idCardStatus: (holdsId ? 'held_by_studio' : 'not_used') as Booking['idCardStatus'],
          idCardVerified: holdsId,
          idCardType: handoverData.idCardType || b.idCardType || 'CNIC',
          idCardNumberMasked: handoverData.idCardNumberMasked || b.idCardNumberMasked,
          idCardHolderName: handoverData.idCardHolderName || b.idCardHolderName || b.customerName,
          securityDepositCollected: totalCashAfter,
          securityDepositAmount: totalCashAfter,
          notes: (b.notes ? b.notes + '\n' : '') + `[Handover ${todayStr}]: ${handoverData.notes || 'Handover completed.'}`,
          updatedAt: nowIso,
        };
        handoverWrites.push({ colName: 'bookings', docId: bookingId, data: updated as unknown as Record<string, unknown> });
        return updated;
      }
      return b;
    });
    setBookings(updatedBookings);

    const handoverItems = getBookingItemsList(booking);
    const qtyByProd = new Map<string, number>();
    const revByProd = new Map<string, number>();
    handoverItems.forEach((item) => {
      qtyByProd.set(item.productId, (qtyByProd.get(item.productId) || 0) + Math.max(1, item.quantity || 1));
      revByProd.set(item.productId, (revByProd.get(item.productId) || 0) + (item.negotiatedRentalPrice || 0));
    });

    const nextProducts = products.map((p) => {
      const qtyOut = qtyByProd.get(p.id);
      if (qtyOut) {
        const updated = {
          ...p,
          status: computeProductStatus(p, updatedBookings, workshopTasks),
          rentalCount: (p.rentalCount || 0) + 1,
          totalRentalRevenue: (p.totalRentalRevenue || 0) + (revByProd.get(p.id) || 0),
          updatedAt: nowIso,
        };
        handoverWrites.push({ colName: 'products', docId: p.id, data: updated as unknown as Record<string, unknown> });
        return updated;
      }
      return p;
    });
    setProducts(nextProducts);

    if (booking.customerId) {
      const nextCustomers = customers.map((c) => {
        if (c.id === booking.customerId) {
          const updated = {
            ...c,
            pendingBalance: Math.max(0, (c.pendingBalance || 0) - remainingBal),
            totalSpent: (c.totalSpent || 0) + remainingBal,
            updatedAt: nowIso,
          };
          handoverWrites.push({ colName: 'customers', docId: c.id, data: updated as unknown as Record<string, unknown> });
          return updated;
        }
        return c;
      });
      setCustomers(nextCustomers);
    }

    if (handoverWrites.length > 0) {
      void syncBatch(handoverWrites);
    }

    addAuditLog(
      'Dress Handed Over',
      `Booking ${booking.bookingNumber} marked as RENTED OUT. Handed over by ${handoverData.staffName}`,
      'Booking',
      booking.id
    );

    return { success: true };
  };

  // Process Return & Refund Workflow
  const processReturn = async (
    bookingId: string,
    returnData: {
      actualReturnDate: string;
      staffName: string;
      dressCondition: string;
      damageDeduction: number;
      damageNotes?: string;
      lateFees: number;
      refundAmount: number;
      extraDamageCollected?: number;
      damagePaymentMethod?: Payment['method'];
      refundMethod?: Payment['method'];
      refundFrom?: string;
      idCardReturnedConfirmed?: boolean;
      cashSecurityReturnedConfirmed?: boolean;
      notes?: string;
    }
  ) => {
    const booking = bookings.find((b) => b.id === bookingId);
    if (!booking) return { success: false, error: 'Booking not found.' };

    const hadIdCard = Boolean(
      booking.holdOriginalIdCard ||
        booking.idCardStatus === 'held_by_studio' ||
        (booking.securityType === 'id_card' && booking.idCardStatus !== 'not_used')
    );
    const cashHeld = getBookingCashSecurityHeld(bookingId);

    if (hadIdCard && returnData.idCardReturnedConfirmed === false) {
      return {
        success: false,
        error: "Return blocked: please confirm that you returned the customer's original ID card.",
      };
    }

    if (cashHeld > 0 && returnData.cashSecurityReturnedConfirmed === false) {
      return {
        success: false,
        error: 'Return blocked: please confirm that the refundable cash security deposit was returned/settled.',
      };
    }

    const nowIso = new Date().toISOString();
    const todayStr = returnData.actualReturnDate || getKarachiDateString();
    const payMethod = returnData.damagePaymentMethod || returnData.refundMethod || 'cash';
    const accountLabel = returnData.refundFrom || 'Cash on hand';
    const newReturnPayments: Payment[] = [];

    let escrowPool = cashHeld;

    if (returnData.damageDeduction > 0) {
      const dmgFromEscrow = Math.min(escrowPool, returnData.damageDeduction);
      escrowPool -= dmgFromEscrow;
      newReturnPayments.push({
        id: createUniqueId('pay-dmg'),
        receiptNumber: nextSequentialCode(payments.map((p) => p.receiptNumber), 'DMG-', 301),
        bookingId: booking.id,
        customerId: booking.customerId,
        customerName: booking.customerName,
        amount: returnData.damageDeduction,
        settledFromEscrow: dmgFromEscrow,
        type: 'damage_deduction',
        method: payMethod,
        account: accountLabel,
        date: todayStr,
        staffName: returnData.staffName,
        notes: `Damage charge: ${returnData.damageNotes || 'Fabric / embroidery repair'}`,
        createdAt: nowIso,
      });
    }

    if (returnData.lateFees > 0) {
      const lateFromEscrow = Math.min(escrowPool, returnData.lateFees);
      escrowPool -= lateFromEscrow;
      newReturnPayments.push({
        id: createUniqueId('pay-late'),
        receiptNumber: nextSequentialCode(payments.map((p) => p.receiptNumber), 'LTF-', 401),
        bookingId: booking.id,
        customerId: booking.customerId,
        customerName: booking.customerName,
        amount: returnData.lateFees,
        settledFromEscrow: lateFromEscrow,
        type: 'late_fee',
        method: payMethod,
        account: accountLabel,
        date: todayStr,
        staffName: returnData.staffName,
        notes: `Late return penalty fee for ${booking.bookingNumber}`,
        createdAt: nowIso,
      });
    }

    if (cashHeld > 0 && returnData.refundAmount > 0) {
      newReturnPayments.push({
        id: createUniqueId('pay-ref'),
        receiptNumber: nextSequentialCode(payments.map((p) => p.receiptNumber), 'SEC-REF-', 501),
        bookingId: booking.id,
        customerId: booking.customerId,
        customerName: booking.customerName,
        amount: returnData.refundAmount,
        type: 'security_refund',
        method: returnData.refundMethod || 'cash',
        account: accountLabel,
        date: todayStr,
        staffName: returnData.staffName,
        notes: `Security deposit returned to customer ${booking.customerName}`,
        createdAt: nowIso,
      });
    }

    const returnWrites: { colName: string; docId: string; data: Record<string, unknown> }[] = [];

    if (newReturnPayments.length > 0) {
      setPayments((prev) => [...newReturnPayments, ...prev]);
      newReturnPayments.forEach((p) =>
        returnWrites.push({ colName: 'payments', docId: p.id, data: p as unknown as Record<string, unknown> })
      );
    }

    const updatedBookings = bookings.map((b) => {
      if (b.id === bookingId) {
        const updated = {
          ...b,
          status: 'returned' as const,
          actualReturnDate: todayStr,
          returnStaff: returnData.staffName,
          dressConditionAtReturn: returnData.dressCondition,
          damageNotes: returnData.damageNotes,
          damageDeduction: returnData.damageDeduction,
          lateFees: returnData.lateFees,
          refundAmount: returnData.refundAmount,
          extraDamageCollected: returnData.extraDamageCollected || 0,
          idCardStatus: (hadIdCard ? 'returned' : b.idCardStatus) as Booking['idCardStatus'],
          idCardReturnedConfirmed: hadIdCard ? true : b.idCardReturnedConfirmed,
          securityReturnedConfirmed: cashHeld > 0 ? true : b.securityReturnedConfirmed,
          refundMethod: returnData.refundMethod || b.refundMethod,
          refundFrom: returnData.refundFrom || b.refundFrom,
          refundStatus: (
            cashHeld <= 0
              ? 'none'
              : returnData.damageDeduction > 0 || returnData.lateFees > 0
              ? 'partially_refunded'
              : 'refunded'
          ) as Booking['refundStatus'],
          notes: (b.notes ? b.notes + '\n' : '') + `[Returned ${todayStr}]: ${returnData.notes || 'Inspection completed.'}`,
          updatedAt: nowIso,
        };
        returnWrites.push({ colName: 'bookings', docId: bookingId, data: updated as unknown as Record<string, unknown> });
        return updated;
      }
      return b;
    });
    setBookings(updatedBookings);

    const returnedProductIds = new Set(getBookingItemsList(booking).map((i) => i.productId));
    const nextReturnedProducts = products.map((p) => {
      if (returnedProductIds.has(p.id)) {
        const updated = {
          ...p,
          status: computeProductStatus(p, updatedBookings, workshopTasks),
          condition: returnData.damageDeduction > 0 ? 'Needs Steam & Minor Repair' : 'Good / Ready for Dry Clean',
          updatedAt: nowIso,
        };
        returnWrites.push({ colName: 'products', docId: p.id, data: updated as unknown as Record<string, unknown> });
        return updated;
      }
      return p;
    });
    setProducts(nextReturnedProducts);

    if (returnWrites.length > 0) {
      void syncBatch(returnWrites);
    }

    addAuditLog(
      'Dress Returned & Security Processed',
      `Booking ${booking.bookingNumber} returned. Condition: ${returnData.dressCondition}. Security Refund: PKR ${returnData.refundAmount}`,
      'Booking',
      booking.id
    );

    return { success: true };
  };

  // Direct Sale (uses Firestore transaction to protect stock concurrency across devices)
  const createSale = async (saleData: {
    schemeWorker?: string;
    productId: string;
    quantity?: number;
    customerId?: string;
    customerName: string;
    customerPhone: string;
    defaultPrice: number;
    negotiatedPrice: number;
    discount: number;
    additionalCharges: number;
    paidAmount: number;
    paymentMethod: Payment['method'];
    notes?: string;
    alterationNotes?: string;
    deliveryStatus?: 'immediate_takeaway' | 'in_alterations' | 'ready_for_pickup' | 'delivered';
    scheduledDeliveryDate?: string;
    accessories?: OutfitAccessory[];
    measurements?: DressMeasurements;
  }) => {
    const product = products.find((p) => p.id === saleData.productId);
    if (!product) return { success: false, error: 'Product not found.' };

    const saleQty = Math.max(1, Math.floor(saleData.quantity || 1));
    const currentStock = Math.max(0, product.availableQuantity || 0);
    if (saleQty > currentStock) {
      return {
        success: false,
        error: `Only ${currentStock} piece(s) currently in stock for "${product.name}".`,
      };
    }

    const finalAmount = Math.max(0, saleData.negotiatedPrice + saleData.additionalCharges - saleData.discount);
    const remainingBalance = Math.max(0, finalAmount - saleData.paidAmount);
    const invoiceNumber = nextSequentialCode(sales.map((s) => s.invoiceNumber), 'SB-INV-', 101);
    const saleId = createUniqueId('sale');
    const nowIso = new Date().toISOString();
    const todayStr = getKarachiDateString();

    const newSale: Sale = {
      scheme: buildScheme(saleData.schemeWorker, [{ productId: saleData.productId }], saleData.negotiatedPrice - (saleData.discount || 0), products, settings, 'sale'),
      id: saleId,
      invoiceNumber,
      customerId: saleData.customerId,
      customerName: saleData.customerName,
      customerPhone: saleData.customerPhone,
      productId: saleData.productId,
      productName: product.name,
      productImage: product.images?.[0],
      quantity: saleQty,
      defaultPrice: saleData.defaultPrice,
      negotiatedPrice: saleData.negotiatedPrice,
      discount: saleData.discount,
      additionalCharges: saleData.additionalCharges,
      finalAmount,
      paidAmount: saleData.paidAmount,
      remainingBalance,
      paymentStatus: remainingBalance === 0 ? 'paid' : saleData.paidAmount > 0 ? 'partial' : 'unpaid',
      paymentMethod: saleData.paymentMethod,
      saleDate: todayStr,
      notes: saleData.notes,
      alterationNotes: saleData.alterationNotes,
      deliveryStatus: saleData.deliveryStatus || 'immediate_takeaway',
      scheduledDeliveryDate: saleData.scheduledDeliveryDate,
      accessories: saleData.accessories,
      measurements: saleData.measurements,
      staffName: currentUser.name,
      createdAt: nowIso,
    };

    const payment: Payment | null =
      saleData.paidAmount > 0
        ? {
            id: createUniqueId('pay-sl'),
            receiptNumber: nextSequentialCode(payments.map((p) => p.receiptNumber), 'SL-REC-', 101),
            saleId,
            customerId: saleData.customerId,
            customerName: saleData.customerName,
            amount: saleData.paidAmount,
            type: remainingBalance === 0 ? 'sale_full' : 'sale_partial',
            method: saleData.paymentMethod,
            date: todayStr,
            staffName: currentUser.name,
            notes: `Direct sale payment for ${product.name} (Qty: ${saleQty})`,
            createdAt: nowIso,
          }
        : null;

    if (isCloudActive) {
      try {
        await runTransaction(db, async (tx) => {
          const prodRef = doc(db, `shops/${shopId}/products/${saleData.productId}`);
          const prodSnap = await tx.get(prodRef);
          if (prodSnap.exists()) {
            const liveProd = prodSnap.data() as Product;
            const liveStock = Math.max(0, liveProd.availableQuantity || 0);
            if (saleQty > liveStock) {
              throw new Error(`Stock conflict: only ${liveStock} piece(s) left in cloud inventory.`);
            }
            const nextQty = liveStock - saleQty;
            tx.set(
              prodRef,
              sanitizeForFirestore({
                availableQuantity: nextQty,
                status: nextQty === 0 ? 'sold' : liveProd.status,
                totalSalesRevenue: (liveProd.totalSalesRevenue || 0) + finalAmount,
                updatedAt: nowIso,
              }),
              { merge: true }
            );
          }
          tx.set(doc(db, `shops/${shopId}/sales/${saleId}`), sanitizeForFirestore(newSale));
          if (payment) {
            tx.set(doc(db, `shops/${shopId}/payments/${payment.id}`), sanitizeForFirestore(payment));
          }
        });
      } catch (err) {
        return { success: false, error: err instanceof Error ? err.message : 'Sale transaction failed.' };
      }
    }

    setSales((prev) => [newSale, ...prev]);
    if (saleData.customerId && saleData.measurements) {
      saveCustomerMeasurements(saleData.customerId, product.category, saleData.measurements);
    }
    if (payment) setPayments((prev) => [payment, ...prev]);

    setProducts((prev) =>
      prev.map((p) => {
        if (p.id === saleData.productId) {
          const newQty = Math.max(0, (p.availableQuantity || 1) - saleQty);
          return {
            ...p,
            availableQuantity: newQty,
            status: newQty === 0 ? 'sold' : p.status,
            totalSalesRevenue: (p.totalSalesRevenue || 0) + finalAmount,
            updatedAt: nowIso,
          };
        }
        return p;
      })
    );

    if (saleData.customerId) {
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id === saleData.customerId) {
            const updated = {
              ...c,
              totalSales: (c.totalSales || 0) + 1,
              totalSpent: (c.totalSpent || 0) + saleData.paidAmount,
              pendingBalance: (c.pendingBalance || 0) + remainingBalance,
              updatedAt: nowIso,
            };
            syncDoc('customers', c.id, updated as unknown as Record<string, unknown>);
            return updated;
          }
          return c;
        })
      );
    }

    addAuditLog(
      'Sale Invoiced',
      `Sale ${invoiceNumber} created for ${saleData.customerName} (Qty: ${saleQty}). Final: PKR ${finalAmount}`,
      'Sale',
      saleId
    );

    return { success: true, sale: newSale };
  };

  // List of Values CRUD
  const addListValue = async (entry: {
    listType: ListValueType;
    value: string;
    printName?: string;
  }): Promise<CollectionListValue> => {
    const cleanVal = entry.value.trim();
    const cleanPrint = entry.printName?.trim() || undefined;
    const nowIso = new Date().toISOString();
    const newItem: CollectionListValue = {
      id: 'lv-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      listType: entry.listType,
      value: cleanVal,
      printName: cleanPrint,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setListValues((prev) => [newItem, ...prev]);
    syncDoc('list_values', newItem.id, newItem as unknown as Record<string, unknown>);
    addAuditLog('List Value Added', `Added "${cleanVal}" to ${entry.listType} list`, 'ListValue', newItem.id);
    return newItem;
  };

  const updateListValue = async (
    id: string,
    updates: { listType?: ListValueType; value?: string; printName?: string }
  ) => {
    const nowIso = new Date().toISOString();
    setListValues((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const updated = {
          ...item,
          ...(updates.listType ? { listType: updates.listType } : {}),
          ...(updates.value !== undefined ? { value: updates.value.trim() } : {}),
          ...(updates.printName !== undefined ? { printName: updates.printName.trim() || undefined } : {}),
          updatedAt: nowIso,
        };
        syncDoc('list_values', id, updated as unknown as Record<string, unknown>);
        return updated;
      })
    );
    addAuditLog('List Value Updated', `Updated collection value ${updates.value || id}`, 'ListValue', id);
  };

  const deleteListValue = async (id: string) => {
    const target = listValues.find((v) => v.id === id);
    setListValues((prev) => prev.filter((item) => item.id !== id));
    syncDelete('list_values', id);
    addAuditLog('List Value Removed', `Removed "${target?.value || id}"`, 'ListValue', id);
  };

  const getCategoryAccessories = useCallback(
    (category: string): OutfitAccessory[] => {
      const baseDefaults = getCategoryDefaultAccessories(category);
      const existingNames = new Set(baseDefaults.map((a) => a.name.toLowerCase()));
      const customInvoiceItems: OutfitAccessory[] = listValues
        .filter((lv) => lv.listType === 'invoice_item')
        .filter((lv) => {
          const displayName = (lv.value || '').trim().toLowerCase();
          const printName = (lv.printName || '').trim().toLowerCase();
          return displayName && !existingNames.has(displayName) && (!printName || !existingNames.has(printName));
        })
        .map((lv) => ({
          id: `acc-lv-${lv.id}`,
          name: lv.value,
          printName: lv.printName || lv.value,
          category: 'Custom',
          isMandatory: false,
          price: 0,
          isIncluded: false,
        }));
      return [...baseDefaults, ...customInvoiceItems];
    },
    [listValues]
  );

  const saveCustomerMeasurements = async (
    customerId: string,
    category: string,
    measurements: DressMeasurements
  ) => {
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id === customerId) {
          const currentMeasurements = c.savedMeasurements || {};
          const updated = {
            ...c,
            savedMeasurements: {
              ...currentMeasurements,
              [category]: measurements,
            },
            updatedAt: new Date().toISOString(),
          };
          syncDoc('customers', customerId, updated as unknown as Record<string, unknown>);
          return updated;
        }
        return c;
      })
    );
    addAuditLog('Measurements Saved', `Saved ${category} measurements for client profile ${customerId}`, 'Customer', customerId);
  };

  const createCustomOrder = async (orderData: {
    schemeWorker?: string;
    orderType: 'rent' | 'sale';
    customerId: string;
    customerName: string;
    customerPhone: string;
    customerWhatsapp?: string;
    customerAddress?: string;
    dressName: string;
    category: string;
    referenceImages: string[];
    fabricDetails?: string;
    colorPreferences?: string;
    embroideryDetails?: string;
    specialInstructions?: string;
    assignedArtisan?: string;
    targetDeliveryDate: string;
    eventDate?: string;
    estimatedProductionCost: number;
    agreedPrice: number;
    advancePaid: number;
    securityDepositAmount?: number;
    securityType?: 'id_card' | 'cash_deposit';
    rentalStartDate?: string;
    expectedReturnDate?: string;
    measurements: DressMeasurements;
    accessories: OutfitAccessory[];
    paymentMethod?: Payment['method'];
    paymentRef?: string;
    notes?: string;
  }) => {
    const orderNumber = nextSequentialCode(customOrders.map((o) => o.orderNumber), 'SB-CST-', 101);
    const orderId = createUniqueId('cst');
    const nowIso = new Date().toISOString();
    const todayStr = getKarachiDateString();
    const remainingBalance = Math.max(0, orderData.agreedPrice - orderData.advancePaid);

    let resolvedCustomerId = orderData.customerId;
    const existingCust = customers.find((c) => c.id === resolvedCustomerId);
    if (!existingCust) {
      resolvedCustomerId = resolvedCustomerId || createUniqueId('cust');
      const createdCust: Customer = {
        id: resolvedCustomerId,
        name: orderData.customerName.trim(),
        phone: orderData.customerPhone.trim(),
        whatsapp: (orderData.customerWhatsapp || orderData.customerPhone).trim(),
        address: orderData.customerAddress?.trim() || 'Lahore, Pakistan',
        notes: `Created from Custom Order ${orderNumber}`,
        savedMeasurements: orderData.category ? { [orderData.category]: orderData.measurements } : undefined,
        totalBookings: 0,
        totalCustomOrders: 1,
        totalSales: 0,
        totalSpent: orderData.advancePaid,
        pendingBalance: remainingBalance,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setCustomers((prev) => [createdCust, ...prev]);
      syncDoc('customers', resolvedCustomerId, createdCust as unknown as Record<string, unknown>);
    } else {
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id === resolvedCustomerId) {
            const updated = {
              ...c,
              totalCustomOrders: (c.totalCustomOrders || 0) + 1,
              totalSpent: (c.totalSpent || 0) + orderData.advancePaid,
              pendingBalance: (c.pendingBalance || 0) + remainingBalance,
              savedMeasurements: orderData.category
                ? { ...(c.savedMeasurements || {}), [orderData.category]: orderData.measurements }
                : c.savedMeasurements,
              updatedAt: nowIso,
            };
            syncDoc('customers', c.id, updated as unknown as Record<string, unknown>);
            return updated;
          }
          return c;
        })
      );
    }

    const initialLog = {
      timestamp: nowIso,
      status: (orderData.advancePaid > 0 ? 'advance_received' : 'inquiry') as CustomOrderProductionStatus,
      note: `Custom order initialized for ${orderData.dressName} (${orderData.orderType.toUpperCase()}). Agreed Price: PKR ${orderData.agreedPrice}, Advance: PKR ${orderData.advancePaid}`,
      staffName: currentUser.name,
    };

    const schemeName = (orderData.schemeWorker || '').trim().replace(/\s+/g, ' ');
    const schemeRate = Number((settings as any).schemeRate ?? 1);
    const newOrder: CustomDressOrder = {
      scheme: schemeName
        ? { worker: schemeName, lines: [{ productId: 'custom', name: orderData.dressName, price: orderData.agreedPrice, rate: schemeRate, amount: Math.round(orderData.agreedPrice * schemeRate) / 100 }] }
        : undefined,
      id: orderId,
      orderNumber,
      orderType: orderData.orderType,
      customerId: resolvedCustomerId,
      customerName: orderData.customerName,
      customerPhone: orderData.customerPhone,
      customerWhatsapp: orderData.customerWhatsapp,
      customerAddress: orderData.customerAddress,
      dressName: orderData.dressName,
      category: orderData.category,
      referenceImages: orderData.referenceImages,
      fabricDetails: orderData.fabricDetails,
      colorPreferences: orderData.colorPreferences,
      embroideryDetails: orderData.embroideryDetails,
      specialInstructions: orderData.specialInstructions,
      assignedArtisan: orderData.assignedArtisan || 'Workshop Master Tailor',
      targetDeliveryDate: orderData.targetDeliveryDate,
      eventDate: orderData.eventDate,
      estimatedProductionCost: orderData.estimatedProductionCost,
      agreedPrice: orderData.agreedPrice,
      advancePaid: orderData.advancePaid,
      remainingBalance,
      securityDepositAmount: orderData.securityDepositAmount,
      securityType: orderData.securityType,
      rentalStartDate: orderData.rentalStartDate,
      expectedReturnDate: orderData.expectedReturnDate,
      measurements: orderData.measurements,
      accessories: orderData.accessories,
      productionStatus: (orderData.advancePaid > 0 ? 'advance_received' : 'inquiry') as CustomOrderProductionStatus,
      statusHistory: [initialLog],
      notes: orderData.notes,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setCustomOrders((prev) => [newOrder, ...prev]);
    syncDoc('custom_orders', orderId, newOrder as unknown as Record<string, unknown>);

    if (orderData.advancePaid > 0) {
      const payment: Payment = {
        id: createUniqueId('pay-cst'),
        receiptNumber: nextSequentialCode(payments.map((p) => p.receiptNumber), 'CST-REC-', 101),
        customOrderId: orderId,
        customerId: resolvedCustomerId,
        customerName: orderData.customerName,
        amount: orderData.advancePaid,
        type: 'custom_advance',
        method: orderData.paymentMethod || 'cash',
        transactionRef: orderData.paymentRef,
        date: todayStr,
        staffName: currentUser.name,
        notes: `Advance for custom bridal dress order: ${orderData.dressName}`,
        createdAt: nowIso,
      };
      setPayments((prev) => [payment, ...prev]);
      syncDoc('payments', payment.id, payment as unknown as Record<string, unknown>);
    }

    const reminderDue = addDaysToDateStr(orderData.targetDeliveryDate, -2);
    const prodReminder: Reminder = {
      id: createUniqueId('rem-cst'),
      title: `Custom Dress Production Deadline: ${orderData.dressName}`,
      description: `Target delivery is ${orderData.targetDeliveryDate} for ${orderData.customerName}. Verify progress with ${orderData.assignedArtisan || 'artisan'}.`,
      type: 'custom_production_stage',
      dueDate: reminderDue,
      customOrderId: orderId,
      customerName: orderData.customerName,
      customerPhone: orderData.customerPhone,
      dressName: orderData.dressName,
      isCompleted: false,
      priority: 'high',
      createdAt: nowIso,
    };
    setReminders((prev) => [prodReminder, ...prev]);
    syncDoc('reminders', prodReminder.id, prodReminder as unknown as Record<string, unknown>);

    addAuditLog(
      'Custom Order Created',
      `Custom order ${orderNumber} created for ${orderData.customerName}. Agreed: PKR ${orderData.agreedPrice}`,
      'CustomOrder',
      orderId
    );

    return { success: true, customOrder: newOrder };
  };

  const updateCustomOrder = async (id: string, updates: Partial<CustomDressOrder>) => {
    const nowIso = new Date().toISOString();
    setCustomOrders((prev) =>
      prev.map((o) => {
        if (o.id !== id) return o;
        const updated = { ...o, ...updates, updatedAt: nowIso };
        syncDoc('custom_orders', id, updated as unknown as Record<string, unknown>);
        return updated;
      })
    );
    addAuditLog('Custom Order Updated', `Updated custom order ${id}`, 'CustomOrder', id);
  };

  const updateCustomOrderStatus = async (id: string, newStatus: CustomOrderProductionStatus, note?: string) => {
    const nowIso = new Date().toISOString();
    const order = customOrders.find((o) => o.id === id);
    if (!order) return;

    const newHistoryEntry = {
      timestamp: nowIso,
      status: newStatus,
      note: note || `Status transitioned to ${newStatus.replace(/_/g, ' ').toUpperCase()}`,
      staffName: currentUser.name,
    };

    setCustomOrders((prev) =>
      prev.map((o) => {
        if (o.id === id) {
          const updated = {
            ...o,
            productionStatus: newStatus,
            statusHistory: [...(o.statusHistory || []), newHistoryEntry],
            updatedAt: nowIso,
          };
          syncDoc('custom_orders', id, updated as unknown as Record<string, unknown>);
          return updated;
        }
        return o;
      })
    );

    addAuditLog('Custom Order Status Advanced', `Order ${order.orderNumber} advanced to ${newStatus}.`, 'CustomOrder', id);
  };

  const deleteCustomOrder = async (id: string) => {
    const order = customOrders.find((o) => o.id === id);
    const linkedPayments = payments.filter((p) => p.customOrderId === id);
    const linkedPaymentsSum = linkedPayments.reduce((sum, p) => sum + (p.amount || 0), 0);
    const linkedReminders = reminders.filter((r) => r.customOrderId === id);

    setCustomOrders((prev) => prev.filter((o) => o.id !== id));
    setPayments((prev) => prev.filter((p) => p.customOrderId !== id));
    setReminders((prev) => prev.filter((r) => r.customOrderId !== id));

    const deleteOps: { colName: string; docId: string }[] = [
      { colName: 'custom_orders', docId: id },
      ...linkedPayments.map((p) => ({ colName: 'payments', docId: p.id })),
      ...linkedReminders.map((r) => ({ colName: 'reminders', docId: r.id })),
    ];
    void syncBatchDelete(deleteOps);

    if (order && order.customerId) {
      const spendSubtract = linkedPaymentsSum > 0 ? linkedPaymentsSum : order.advancePaid || 0;
      const balSubtract = order.productionStatus !== 'cancelled' ? Math.max(0, order.remainingBalance || 0) : 0;
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id !== order.customerId) return c;
          const updated = {
            ...c,
            totalCustomOrders: Math.max(0, (c.totalCustomOrders || 0) - 1),
            totalSpent: Math.max(0, (c.totalSpent || 0) - spendSubtract),
            pendingBalance: Math.max(0, (c.pendingBalance || 0) - balSubtract),
            updatedAt: new Date().toISOString(),
          };
          syncDoc('customers', c.id, updated as unknown as Record<string, unknown>);
          return updated;
        })
      );
    }

    addAuditLog('Custom Order Deleted', `Removed order ${order?.orderNumber || id}`, 'CustomOrder', id);
  };

  // Product CRUD
  const addProduct = async (
    productData: Omit<
      Product,
      'id' | 'createdAt' | 'updatedAt' | 'rentalCount' | 'totalRentalRevenue' | 'totalSalesRevenue' | 'maintenanceCosts'
    >
  ): Promise<Product> => {
    const newId = 'prod-' + Date.now();
    const nowIso = new Date().toISOString();
    const newProd: Product = {
      ...productData,
      id: newId,
      sku: productData.sku?.trim() || `SB-${String(products.length + 101)}`,
      rentalCount: 0,
      totalRentalRevenue: 0,
      totalSalesRevenue: 0,
      maintenanceCosts: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    setProducts((prev) => [newProd, ...prev]);
    await syncDoc('products', newId, newProd as unknown as Record<string, unknown>);
    addAuditLog('Product Added', `Added dress ${newProd.name} to catalog under ${newProd.category}`, 'Product', newId);
    return newProd;
  };

  // Bulk import (CSV). Unique ids per row; rows whose code/SKU already exists are skipped.
  const importProducts = async (items: NewProductInput[]): Promise<{ added: number; skipped: number }> => {
    const existing = new Set(products.map((p) => (p.sku || '').trim().toLowerCase()).filter(Boolean));
    const nowIso = new Date().toISOString();
    const stamp = Date.now();
    const fresh: Product[] = [];
    let skipped = 0;
    items.forEach((it, i) => {
      const key = (it.sku || '').trim().toLowerCase();
      if (key && existing.has(key)) {
        skipped++;
        return;
      }
      if (key) existing.add(key);
      fresh.push({
        ...it,
        id: `prod-${stamp}-${i}`,
        rentalCount: 0,
        totalRentalRevenue: 0,
        totalSalesRevenue: 0,
        maintenanceCosts: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    });
    if (fresh.length === 0) return { added: 0, skipped };

    setProducts((prev) => [...fresh, ...prev]);

    // create any categories that do not exist yet (with their subcategories)
    const haveCats = new Set(categories.map((c) => c.name.trim().toLowerCase()));
    const newCats = new Map<string, Set<string>>();
    fresh.forEach((p) => {
      const n = p.category.trim();
      if (!n || haveCats.has(n.toLowerCase())) return;
      if (!newCats.has(n)) newCats.set(n, new Set());
      if (p.subcategory.trim()) newCats.get(n)!.add(p.subcategory.trim());
    });
    let ci = 0;
    for (const [name, subs] of newCats) {
      const cat: Category = { id: `cat-${stamp}-${ci++}`, name, subcategories: Array.from(subs) };
      setCategories((prev) => [...prev, cat]);
      await syncDoc('categories', cat.id, cat as unknown as Record<string, unknown>);
    }
    for (const p of fresh) {
      await syncDoc('products', p.id, p as unknown as Record<string, unknown>);
    }
    addAuditLog('Products Imported', `Imported ${fresh.length} dresses from CSV (${skipped} duplicates skipped)`, 'Product', 'bulk-import');
    return { added: fresh.length, skipped };
  };

  const updateProduct = async (id: string, updates: Partial<Product>) => {
    const nowIso = new Date().toISOString();
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p;
        const updated = { ...p, ...updates, updatedAt: nowIso };
        syncDoc('products', id, updated as unknown as Record<string, unknown>);
        return updated;
      })
    );
    addAuditLog('Product Updated', `Updated product ${id}`, 'Product', id);
  };

  const deleteProduct = async (id: string) => {
    const prod = products.find((p) => p.id === id);
    setProducts((prev) => prev.filter((p) => p.id !== id));
    syncDelete('products', id);
    addAuditLog('Product Deleted', `Removed dress ${prod?.name || id} from catalog`, 'Product', id);
  };

  // Category CRUD
  const addCategory = async (cat: Omit<Category, 'id'>) => {
    const newCat: Category = { ...cat, id: 'cat-' + Date.now() };
    setCategories((prev) => [...prev, newCat]);
    syncDoc('categories', newCat.id, newCat as unknown as Record<string, unknown>);
    addAuditLog('Category Added', `Added category ${cat.name}`, 'Category', newCat.id);
  };

  const updateCategory = async (id: string, updates: Partial<Category>) => {
    setCategories((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const updated = { ...c, ...updates };
        syncDoc('categories', id, updated as unknown as Record<string, unknown>);
        return updated;
      })
    );
  };

  const deleteCategory = async (id: string) => {
    setCategories((prev) => prev.filter((c) => c.id !== id));
    syncDelete('categories', id);
  };

  // Booking CRUD
  const updateBooking = async (id: string, updates: Partial<Booking>) => {
    const existing = bookings.find((b) => b.id === id);
    const nowIso = new Date().toISOString();
    const updatedBookings = bookings.map((b) => {
      if (b.id !== id) return b;
      const updated = { ...b, ...updates, updatedAt: nowIso };
      syncDoc('bookings', id, updated as unknown as Record<string, unknown>);
      return updated;
    });
    setBookings(updatedBookings);

    if (existing && updates.status && updates.status !== existing.status) {
      const affectedIds = new Set(getBookingItemsList(existing).map((i) => i.productId));
      setProducts((prev) =>
        prev.map((p) => {
          if (!affectedIds.has(p.id)) return p;
          const updated = { ...p, status: computeProductStatus(p, updatedBookings, workshopTasks), updatedAt: nowIso };
          syncDoc('products', p.id, updated as unknown as Record<string, unknown>);
          return updated;
        })
      );
    }

    if (existing && existing.customerId) {
      const wasActive = !['returned', 'cancelled'].includes(existing.status);
      const nextStatus = updates.status || existing.status;
      const isNowActive = !['returned', 'cancelled'].includes(nextStatus);

      const prevBal = wasActive ? Math.max(0, existing.remainingBalance || 0) : 0;
      const nextBal = isNowActive
        ? Math.max(0, updates.remainingBalance !== undefined ? updates.remainingBalance : existing.remainingBalance || 0)
        : 0;
      const balDelta = nextBal - prevBal;

      if (balDelta !== 0) {
        setCustomers((prev) =>
          prev.map((c) => {
            if (c.id !== existing.customerId) return c;
            const updated = {
              ...c,
              pendingBalance: Math.max(0, (c.pendingBalance || 0) + balDelta),
              updatedAt: nowIso,
            };
            syncDoc('customers', c.id, updated as unknown as Record<string, unknown>);
            return updated;
          })
        );
      }
    }

    addAuditLog('Booking Updated', `Modified booking ${existing?.bookingNumber || id}`, 'Booking', id);
  };

  const deleteBooking = async (id: string) => {
    const target = bookings.find((b) => b.id === id);
    const linkedPayments = payments.filter((p) => p.bookingId === id);
    const linkedReminders = reminders.filter((r) => r.bookingId === id);
    const rentalPaidForTarget = linkedPayments
      .filter((p) => p.type === 'advance' || p.type === 'remaining_rental')
      .reduce((sum, p) => sum + (p.amount || 0), 0);

    const remainingBookings = bookings.filter((b) => b.id !== id);
    setBookings(remainingBookings);
    setReminders((prev) => prev.filter((r) => r.bookingId !== id));
    setPayments((prev) => prev.filter((p) => p.bookingId !== id));

    const deleteOps: { colName: string; docId: string }[] = [
      { colName: 'bookings', docId: id },
      ...linkedPayments.map((p) => ({ colName: 'payments', docId: p.id })),
      ...linkedReminders.map((r) => ({ colName: 'reminders', docId: r.id })),
    ];
    void syncBatchDelete(deleteOps);

    const cascadeWrites: { colName: string; docId: string; data: Record<string, unknown> }[] = [];
    if (target && (target.status === 'rented_out' || target.status === 'overdue')) {
      const targetProdIds = new Set(getBookingItemsList(target).map((i) => i.productId));
      const nextProds = products.map((p) => {
        if (!targetProdIds.has(p.id)) return p;
        const updated = {
          ...p,
          status: computeProductStatus(p, remainingBookings, workshopTasks),
          updatedAt: new Date().toISOString(),
        };
        cascadeWrites.push({ colName: 'products', docId: p.id, data: updated as unknown as Record<string, unknown> });
        return updated;
      });
      setProducts(nextProds);
    }

    if (target && target.customerId) {
      const balToRemove = !['returned', 'cancelled'].includes(target.status) ? Math.max(0, target.remainingBalance || 0) : 0;
      const spendToRemove = rentalPaidForTarget > 0 ? rentalPaidForTarget : Math.max(0, target.advancePaid || 0);
      const nextCusts = customers.map((c) => {
        if (c.id !== target.customerId) return c;
        const updated = {
          ...c,
          totalBookings: Math.max(0, (c.totalBookings || 0) - 1),
          totalSpent: Math.max(0, (c.totalSpent || 0) - spendToRemove),
          pendingBalance: Math.max(0, (c.pendingBalance || 0) - balToRemove),
          updatedAt: new Date().toISOString(),
        };
        cascadeWrites.push({ colName: 'customers', docId: c.id, data: updated as unknown as Record<string, unknown> });
        return updated;
      });
      setCustomers(nextCusts);
    }

    if (cascadeWrites.length > 0) {
      void syncBatch(cascadeWrites);
    }

    addAuditLog('Booking Deleted', `Removed booking ${target?.bookingNumber || id}`, 'Booking', id);
  };

  // Customer CRUD
  const addCustomer = async (
    cust: Omit<Customer, 'id' | 'createdAt' | 'updatedAt' | 'totalBookings' | 'totalSales' | 'totalSpent' | 'pendingBalance'>
  ): Promise<Customer> => {
    const newId = 'cust-' + Date.now();
    const newCustomer: Customer = {
      ...cust,
      id: newId,
      totalBookings: 0,
      totalSales: 0,
      totalSpent: 0,
      pendingBalance: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    setCustomers((prev) => [newCustomer, ...prev]);
    syncDoc('customers', newId, newCustomer as unknown as Record<string, unknown>);
    addAuditLog('Customer Added', `Added client profile ${newCustomer.name}`, 'Customer', newId);
    return newCustomer;
  };

  const updateCustomer = async (id: string, updates: Partial<Customer>) => {
    setCustomers((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const updated = { ...c, ...updates, updatedAt: new Date().toISOString() };
        syncDoc('customers', id, updated as unknown as Record<string, unknown>);
        return updated;
      })
    );
  };

  const deleteCustomer = async (id: string) => {
    const target = customers.find((c) => c.id === id);
    setCustomers((prev) => prev.filter((c) => c.id !== id));
    syncDelete('customers', id);
    addAuditLog('Customer Removed', `Removed client profile ${target?.name || id}`, 'Customer', id);
  };

  const deleteSale = async (id: string) => {
    const target = sales.find((s) => s.id === id);
    const linkedPayments = payments.filter((p) => p.saleId === id);
    const linkedPaidSum = linkedPayments.reduce((sum, p) => sum + (p.amount || 0), 0);

    setSales((prev) => prev.filter((s) => s.id !== id));
    setPayments((prev) => prev.filter((p) => p.saleId !== id));
    syncDelete('sales', id);
    linkedPayments.forEach((p) => syncDelete('payments', p.id));

    if (target) {
      const qtyToRestore = Math.max(1, target.quantity || 1);
      setProducts((prev) =>
        prev.map((p) => {
          if (p.id === target.productId) {
            const restoredQty = (p.availableQuantity || 0) + qtyToRestore;
            const nextProd = {
              ...p,
              availableQuantity: restoredQty,
              totalSalesRevenue: Math.max(0, (p.totalSalesRevenue || 0) - (target.finalAmount || 0)),
              updatedAt: new Date().toISOString(),
            };
            const finalProd = {
              ...nextProd,
              status: computeProductStatus(nextProd, bookings, workshopTasks),
            };
            syncDoc('products', p.id, finalProd as unknown as Record<string, unknown>);
            return finalProd;
          }
          return p;
        })
      );

      if (target.customerId) {
        const spendToRemove = linkedPaidSum > 0 ? linkedPaidSum : Math.max(0, target.paidAmount || 0);
        setCustomers((prev) =>
          prev.map((c) => {
            if (c.id !== target.customerId) return c;
            const updated = {
              ...c,
              totalSales: Math.max(0, (c.totalSales || 0) - 1),
              totalSpent: Math.max(0, (c.totalSpent || 0) - spendToRemove),
              pendingBalance: Math.max(0, (c.pendingBalance || 0) - Math.max(0, target.remainingBalance || 0)),
              updatedAt: new Date().toISOString(),
            };
            syncDoc('customers', c.id, updated as unknown as Record<string, unknown>);
            return updated;
          })
        );
      }
    }

    addAuditLog('Sale Invoice Deleted', `Removed sales invoice ${target?.invoiceNumber || id}`, 'Sale', id);
  };

  // Expense CRUD
  const addExpense = async (expense: Omit<Expense, 'id' | 'createdAt' | 'staffName'>) => {
    const newExp: Expense = {
      ...expense,
      id: 'exp-' + Date.now(),
      staffName: currentUser.name,
      createdAt: new Date().toISOString(),
    };
    setExpenses((prev) => [newExp, ...prev]);
    syncDoc('expenses', newExp.id, newExp as unknown as Record<string, unknown>);
    addAuditLog('Expense Logged', `Logged expense: ${expense.title} - PKR ${expense.amount}`, 'Expense', newExp.id);
  };

  const deleteExpense = async (id: string) => {
    setExpenses((prev) => prev.filter((e) => e.id !== id));
    syncDelete('expenses', id);
  };

  // Reminders CRUD
  const addReminder = async (rem: Omit<Reminder, 'id' | 'createdAt' | 'isCompleted'>) => {
    const newRem: Reminder = {
      ...rem,
      id: 'rem-' + Date.now(),
      isCompleted: false,
      createdAt: new Date().toISOString(),
    };
    setReminders((prev) => [newRem, ...prev]);
    syncDoc('reminders', newRem.id, newRem as unknown as Record<string, unknown>);
  };

  const toggleReminder = async (id: string) => {
    setReminders((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const updated = { ...r, isCompleted: !r.isCompleted };
        syncDoc('reminders', id, updated as unknown as Record<string, unknown>);
        return updated;
      })
    );
  };

  const deleteReminder = async (id: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
    syncDelete('reminders', id);
  };

  // Trials & Fittings CRUD
  const addTrial = async (trial: Omit<TrialAppointment, 'id' | 'createdAt'>): Promise<TrialAppointment> => {
    const newTrial: TrialAppointment = {
      ...trial,
      id: 'trl-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
      createdAt: new Date().toISOString(),
    };
    setTrials((prev) => [newTrial, ...prev]);
    syncDoc('trials', newTrial.id, newTrial as unknown as Record<string, unknown>);
    addAuditLog('Trial Scheduled', `Fitting appointment scheduled for ${newTrial.customerName}`, 'Trial', newTrial.id);
    return newTrial;
  };

  const updateTrial = async (id: string, updates: Partial<TrialAppointment>) => {
    setTrials((prev) =>
      prev.map((tItem) => {
        if (tItem.id !== id) return tItem;
        const updated = { ...tItem, ...updates };
        syncDoc('trials', id, updated as unknown as Record<string, unknown>);
        return updated;
      })
    );
  };

  const deleteTrial = async (id: string) => {
    const target = trials.find((tItem) => tItem.id === id);
    setTrials((prev) => prev.filter((tItem) => tItem.id !== id));
    syncDelete('trials', id);
    addAuditLog('Trial Removed', `Removed trial appointment for ${target?.customerName || id}`, 'Trial', id);
  };

  // Dry-Clean & Karigar Workshop Queue CRUD
  const addWorkshopTask = async (task: Omit<WorkshopTask, 'id' | 'createdAt'>): Promise<WorkshopTask> => {
    const newTask: WorkshopTask = {
      ...task,
      id: 'wrk-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
      createdAt: new Date().toISOString(),
    };
    setWorkshopTasks((prev) => [newTask, ...prev]);
    syncDoc('workshop', newTask.id, newTask as unknown as Record<string, unknown>);
    if (newTask.productId && newTask.status !== 'completed') {
      setProducts((prev) =>
        prev.map((p) => {
          if (p.id !== newTask.productId) return p;
          const updated = { ...p, status: 'maintenance' as const, updatedAt: new Date().toISOString() };
          syncDoc('products', p.id, updated as unknown as Record<string, unknown>);
          return updated;
        })
      );
    }
    addAuditLog('Workshop Task Logged', `Logged ${newTask.taskType} for ${newTask.dressName}`, 'Workshop', newTask.id);
    return newTask;
  };

  const updateWorkshopTask = async (id: string, updates: Partial<WorkshopTask>) => {
    setWorkshopTasks((prev) =>
      prev.map((w) => {
        if (w.id !== id) return w;
        const updated = { ...w, ...updates };
        syncDoc('workshop', id, updated as unknown as Record<string, unknown>);
        return updated;
      })
    );
  };

  const completeWorkshopTask = async (id: string, restoreProductAvailable = true) => {
    const target = workshopTasks.find((w) => w.id === id);
    if (!target) return;
    const updatedTasks = workshopTasks.map((w) => {
      if (w.id !== id) return w;
      const u = { ...w, status: 'completed' as const };
      syncDoc('workshop', id, u as unknown as Record<string, unknown>);
      return u;
    });
    setWorkshopTasks(updatedTasks);
    if (restoreProductAvailable && target.productId) {
      setProducts((prev) =>
        prev.map((p) => {
          if (p.id !== target.productId) return p;
          const u = {
            ...p,
            status: computeProductStatus(p, bookings, updatedTasks),
            condition: 'Freshly Cleaned & Ready',
            maintenanceCosts: (p.maintenanceCosts || 0) + (target.cost || 0),
            updatedAt: new Date().toISOString(),
          };
          syncDoc('products', p.id, u as unknown as Record<string, unknown>);
          return u;
        })
      );
    }
    addAuditLog('Workshop Task Completed', `Completed ${target.taskType} for ${target.dressName}`, 'Workshop', id);
  };

  const deleteWorkshopTask = async (id: string) => {
    const target = workshopTasks.find((w) => w.id === id);
    const remainingTasks = workshopTasks.filter((w) => w.id !== id);
    setWorkshopTasks(remainingTasks);
    syncDelete('workshop', id);
    if (target?.productId) {
      setProducts((prev) =>
        prev.map((p) => {
          if (p.id !== target.productId) return p;
          const u = {
            ...p,
            status: computeProductStatus(p, bookings, remainingTasks),
            updatedAt: new Date().toISOString(),
          };
          syncDoc('products', p.id, u as unknown as Record<string, unknown>);
          return u;
        })
      );
    }
    addAuditLog('Workshop Task Deleted', `Deleted workshop task for ${target?.dressName || id}`, 'Workshop', id);
  };

  // Installment & Balance Collection across Bookings, Sales & Custom Orders
  const collectPayment = async (params: {
    targetType: 'booking' | 'sale' | 'custom_order';
    targetId: string;
    amount: number;
    method: Payment['method'];
    account?: string;
    transactionRef?: string;
    notes?: string;
  }): Promise<{ success: boolean; payment?: Payment; error?: string }> => {
    const payAmount = Math.max(0, Number(params.amount) || 0);
    if (payAmount <= 0) {
      return { success: false, error: 'Payment amount must be greater than zero.' };
    }

    const nowIso = new Date().toISOString();
    const todayStr = getKarachiDateString();

    if (params.targetType === 'booking') {
      const target = bookings.find((b) => b.id === params.targetId);
      if (!target) return { success: false, error: 'Booking not found.' };

      const applied = Math.min(payAmount, target.remainingBalance);
      if (applied <= 0) {
        return { success: false, error: 'Pending balance is already zero for this booking.' };
      }
      const newRemaining = Math.max(0, target.remainingBalance - applied);
      const newAdvance = (target.advancePaid || 0) + applied;
      const newStatus: Booking['status'] =
        target.status === 'rented_out' || target.status === 'returned' || target.status === 'overdue'
          ? target.status
          : newRemaining === 0
          ? 'fully_paid'
          : 'partially_paid';

      const newPayment: Payment = {
        id: createUniqueId('pay-col'),
        receiptNumber: nextSequentialCode(payments.map((p) => p.receiptNumber), 'REC-', 101),
        bookingId: target.id,
        customerId: target.customerId,
        customerName: target.customerName,
        amount: applied,
        type: 'remaining_rental',
        method: params.method,
        account: params.account || 'Cash on hand',
        transactionRef: params.transactionRef,
        date: todayStr,
        staffName: currentUser.name,
        notes: params.notes || `Rental payment collected for ${target.bookingNumber} (${target.productName})`,
        createdAt: nowIso,
      };

      setPayments((prev) => [newPayment, ...prev]);
      syncDoc('payments', newPayment.id, newPayment as unknown as Record<string, unknown>);
      setBookings((prev) =>
        prev.map((b) => {
          if (b.id !== target.id) return b;
          const u = { ...b, advancePaid: newAdvance, remainingBalance: newRemaining, status: newStatus, updatedAt: nowIso };
          syncDoc('bookings', target.id, u as unknown as Record<string, unknown>);
          return u;
        })
      );
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id !== target.customerId) return c;
          const u = {
            ...c,
            totalSpent: (c.totalSpent || 0) + applied,
            pendingBalance: Math.max(0, (c.pendingBalance || 0) - applied),
            updatedAt: nowIso,
          };
          syncDoc('customers', c.id, u as unknown as Record<string, unknown>);
          return u;
        })
      );
      addAuditLog('Rental Installment Collected', `Collected PKR ${applied} for ${target.bookingNumber}`, 'Payment', newPayment.id);
      return { success: true, payment: newPayment };
    }

    if (params.targetType === 'sale') {
      const target = sales.find((s) => s.id === params.targetId);
      if (!target) return { success: false, error: 'Sale invoice not found.' };

      const applied = Math.min(payAmount, target.remainingBalance);
      const newRemaining = Math.max(0, target.remainingBalance - applied);
      const newPaid = (target.paidAmount || 0) + applied;

      const newPayment: Payment = {
        id: createUniqueId('pay-slc'),
        receiptNumber: nextSequentialCode(payments.map((p) => p.receiptNumber), 'SL-REC-', 101),
        saleId: target.id,
        customerId: target.customerId,
        customerName: target.customerName,
        amount: applied,
        type: newRemaining === 0 ? 'sale_full' : 'sale_partial',
        method: params.method,
        transactionRef: params.transactionRef,
        date: todayStr,
        staffName: currentUser.name,
        notes: params.notes || `Balance payment collected for ${target.invoiceNumber}`,
        createdAt: nowIso,
      };

      setPayments((prev) => [newPayment, ...prev]);
      syncDoc('payments', newPayment.id, newPayment as unknown as Record<string, unknown>);
      setSales((prev) =>
        prev.map((s) => {
          if (s.id !== target.id) return s;
          const u = {
            ...s,
            paidAmount: newPaid,
            remainingBalance: newRemaining,
            paymentStatus: (newRemaining === 0 ? 'paid' : 'partial') as Sale['paymentStatus'],
          };
          syncDoc('sales', target.id, u as unknown as Record<string, unknown>);
          return u;
        })
      );
      if (target.customerId) {
        setCustomers((prev) =>
          prev.map((c) => {
            if (c.id !== target.customerId) return c;
            const u = {
              ...c,
              totalSpent: (c.totalSpent || 0) + applied,
              pendingBalance: Math.max(0, (c.pendingBalance || 0) - applied),
              updatedAt: nowIso,
            };
            syncDoc('customers', c.id, u as unknown as Record<string, unknown>);
            return u;
          })
        );
      }
      addAuditLog('Sale Balance Collected', `Collected PKR ${applied} for ${target.invoiceNumber}`, 'Payment', newPayment.id);
      return { success: true, payment: newPayment };
    }

    const target = customOrders.find((o) => o.id === params.targetId);
    if (!target) return { success: false, error: 'Custom order not found.' };

    const applied = Math.min(payAmount, target.remainingBalance);
    const newRemaining = Math.max(0, target.remainingBalance - applied);
    const newAdvance = (target.advancePaid || 0) + applied;

    const newPayment: Payment = {
      id: createUniqueId('pay-cstc'),
      receiptNumber: nextSequentialCode(payments.map((p) => p.receiptNumber), 'CST-REC-', 101),
      customOrderId: target.id,
      customerId: target.customerId,
      customerName: target.customerName,
      amount: applied,
      type: 'custom_balance',
      method: params.method,
      transactionRef: params.transactionRef,
      date: todayStr,
      staffName: currentUser.name,
      notes: params.notes || `Balance installment for ${target.orderNumber}`,
      createdAt: nowIso,
    };

    setPayments((prev) => [newPayment, ...prev]);
    syncDoc('payments', newPayment.id, newPayment as unknown as Record<string, unknown>);
    setCustomOrders((prev) =>
      prev.map((o) => {
        if (o.id !== target.id) return o;
        const u = { ...o, advancePaid: newAdvance, remainingBalance: newRemaining, updatedAt: nowIso };
        syncDoc('custom_orders', target.id, u as unknown as Record<string, unknown>);
        return u;
      })
    );
    if (target.customerId) {
      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id !== target.customerId) return c;
          const u = {
            ...c,
            totalSpent: (c.totalSpent || 0) + applied,
            pendingBalance: Math.max(0, (c.pendingBalance || 0) - applied),
            updatedAt: nowIso,
          };
          syncDoc('customers', c.id, u as unknown as Record<string, unknown>);
          return u;
        })
      );
    }
    addAuditLog('Custom Order Balance Collected', `Collected PKR ${applied} for ${target.orderNumber}`, 'Payment', newPayment.id);
    return { success: true, payment: newPayment };
  };

  // Full Backup Export & Restore
  const exportBoutiqueBackup = useCallback((): Record<string, unknown> => {
    return {
      app: 'BOUTIQUE RSP',
      version: '3.0-cloud',
      exportedAt: new Date().toISOString(),
      data: {
        products,
        categories,
        bookings,
        customOrders,
        customers,
        payments,
        sales,
        expenses,
        reminders,
        trials,
        workshopTasks,
        listValues,
        staffMembers,
        settings,
      },
    };
  }, [products, categories, bookings, customOrders, customers, payments, sales, expenses, reminders, trials, workshopTasks, listValues, staffMembers, settings]);

  const importBoutiqueBackup = useCallback(
    (payload: Record<string, unknown>): { success: boolean; error?: string } => {
      try {
        const d = (payload?.data && typeof payload.data === 'object' ? payload.data : payload) as Record<string, unknown>;
        if (!d || typeof d !== 'object') {
          return { success: false, error: 'Invalid backup JSON file.' };
        }

        const batchEntries: { colName: string; docId: string; data: Record<string, unknown>; merge?: boolean }[] = [];

        if (Array.isArray(d.products)) {
          setProducts(d.products as Product[]);
          (d.products as Product[]).forEach((item) =>
            batchEntries.push({ colName: 'products', docId: item.id, data: item as unknown as Record<string, unknown> })
          );
        }
        if (Array.isArray(d.categories)) {
          setCategories(d.categories as Category[]);
          (d.categories as Category[]).forEach((item) =>
            batchEntries.push({ colName: 'categories', docId: item.id, data: item as unknown as Record<string, unknown> })
          );
        }
        if (Array.isArray(d.bookings)) {
          setBookings(d.bookings as Booking[]);
          (d.bookings as Booking[]).forEach((item) =>
            batchEntries.push({ colName: 'bookings', docId: item.id, data: item as unknown as Record<string, unknown> })
          );
        }
        if (Array.isArray(d.customOrders)) {
          setCustomOrders(d.customOrders as CustomDressOrder[]);
          (d.customOrders as CustomDressOrder[]).forEach((item) =>
            batchEntries.push({ colName: 'custom_orders', docId: item.id, data: item as unknown as Record<string, unknown> })
          );
        }
        if (Array.isArray(d.customers)) {
          setCustomers(d.customers as Customer[]);
          (d.customers as Customer[]).forEach((item) =>
            batchEntries.push({ colName: 'customers', docId: item.id, data: item as unknown as Record<string, unknown> })
          );
        }
        if (Array.isArray(d.payments)) {
          setPayments(d.payments as Payment[]);
          (d.payments as Payment[]).forEach((item) =>
            batchEntries.push({ colName: 'payments', docId: item.id, data: item as unknown as Record<string, unknown> })
          );
        }
        if (Array.isArray(d.sales)) {
          setSales(d.sales as Sale[]);
          (d.sales as Sale[]).forEach((item) =>
            batchEntries.push({ colName: 'sales', docId: item.id, data: item as unknown as Record<string, unknown> })
          );
        }
        if (Array.isArray(d.expenses)) {
          setExpenses(d.expenses as Expense[]);
          (d.expenses as Expense[]).forEach((item) =>
            batchEntries.push({ colName: 'expenses', docId: item.id, data: item as unknown as Record<string, unknown> })
          );
        }
        if (Array.isArray(d.reminders)) {
          setReminders(d.reminders as Reminder[]);
          (d.reminders as Reminder[]).forEach((item) =>
            batchEntries.push({ colName: 'reminders', docId: item.id, data: item as unknown as Record<string, unknown> })
          );
        }
        if (Array.isArray(d.trials)) {
          setTrials(d.trials as TrialAppointment[]);
          (d.trials as TrialAppointment[]).forEach((item) =>
            batchEntries.push({ colName: 'trials', docId: item.id, data: item as unknown as Record<string, unknown> })
          );
        }
        if (Array.isArray(d.workshopTasks)) {
          setWorkshopTasks(d.workshopTasks as WorkshopTask[]);
          (d.workshopTasks as WorkshopTask[]).forEach((item) =>
            batchEntries.push({ colName: 'workshop', docId: item.id, data: item as unknown as Record<string, unknown> })
          );
        }
        if (Array.isArray(d.listValues)) {
          setListValues(d.listValues as CollectionListValue[]);
          (d.listValues as CollectionListValue[]).forEach((item) =>
            batchEntries.push({ colName: 'list_values', docId: item.id, data: item as unknown as Record<string, unknown> })
          );
        }
        if (d.settings && typeof d.settings === 'object') {
          const incomingSettings = { ...(d.settings as Partial<ShopSettings>) };
          delete (incomingSettings as Record<string, unknown>).masterLockCode;
          const merged = {
            ...settings,
            ...incomingSettings,
            socialLinks: { ...(settings.socialLinks || {}), ...(incomingSettings.socialLinks || {}) },
            bankDetails: { ...(settings.bankDetails || {}), ...(incomingSettings.bankDetails || {}) },
          };
          setSettings(merged);
          batchEntries.push({ colName: 'settings', docId: 'main', data: merged as unknown as Record<string, unknown> });
        }

        if (batchEntries.length > 0) {
          void syncBatch(batchEntries);
        }

        addAuditLog('Backup Restored', 'Full boutique database restored from JSON backup file');
        return { success: true };
      } catch {
        return { success: false, error: 'Could not parse backup data. Ensure you selected a valid BOUTIQUE RSP backup file.' };
      }
    },
    [addAuditLog, settings, syncBatch]
  );

  // Cloud Snapshots Backup & Restore
  const createCloudBackup = async (): Promise<{ success: boolean; error?: string }> => {
    if (!isCloudActive) {
      return { success: false, error: 'Sign in with your active boutique cloud account first.' };
    }
    try {
      const payload = exportBoutiqueBackup();
      const snapshotJson = JSON.stringify(payload);
      if (snapshotJson.length > 900_000) {
        return {
          success: false,
          error: 'Database snapshot exceeds 900KB Firestore single-document cap. Use JSON File Export for oversized archives.',
        };
      }
      const backupId = 'bkp-' + Date.now();
      const record: CloudBackupRecord = {
        id: backupId,
        createdAt: new Date().toISOString(),
        createdBy: currentUser.name,
        counts: {
          products: products.length,
          bookings: bookings.length,
          customers: customers.length,
          sales: sales.length,
          payments: payments.length,
          expenses: expenses.length,
          customOrders: customOrders.length,
        },
        snapshotJson,
      };
      await syncDoc('backups', backupId, record as unknown as Record<string, unknown>);
      addAuditLog('Cloud Snapshot Created', `Saved cloud backup ${backupId}`);
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create cloud backup.' };
    }
  };

  const restoreCloudBackup = async (backupId: string): Promise<{ success: boolean; error?: string }> => {
    const target = cloudBackups.find((b) => b.id === backupId);
    if (!target) return { success: false, error: 'Cloud backup snapshot not found.' };
    try {
      const parsed = JSON.parse(target.snapshotJson) as Record<string, unknown>;
      return importBoutiqueBackup(parsed);
    } catch {
      return { success: false, error: 'Corrupted cloud snapshot JSON.' };
    }
  };

  // Settings
  const updateSettings = async (newSettings: Partial<ShopSettings>) => {
    const cleanedIncoming = { ...newSettings } as Record<string, unknown>;
    delete cleanedIncoming.masterLockCode;
    const prevName = (settings.businessName || '').trim();
    const nextName =
      typeof newSettings.businessName === 'string' && newSettings.businessName.trim()
        ? newSettings.businessName.trim()
        : prevName || 'BOUTIQUE RSP';

    let nextWebsiteConfig = newSettings.websiteConfig
      ? { ...(settings.websiteConfig || {}), ...newSettings.websiteConfig }
      : settings.websiteConfig;

    if (nextWebsiteConfig && prevName && nextName !== prevName) {
      const currentPrefix = nextWebsiteConfig.whatsappOrderPrefix || '';
      if (!currentPrefix || currentPrefix.includes(prevName) || currentPrefix.includes('SHADI BOUTIQUES')) {
        nextWebsiteConfig = {
          ...nextWebsiteConfig,
          whatsappOrderPrefix: `Assalam-o-Alaikum ${nextName}! I saw this dress on your website and would like to inquire:`,
        };
      }
      if (!nextWebsiteConfig.slug || nextWebsiteConfig.slug === 'shadi-boutiques' || nextWebsiteConfig.slug === 'boutique-rsp') {
        nextWebsiteConfig = {
          ...nextWebsiteConfig,
          slug:
            nextName
              .toLowerCase()
              .replace(/[^a-z0-9_-]+/g, '-')
              .replace(/-+/g, '-')
              .replace(/^-|-$/g, '')
              .slice(0, 60) || 'boutique-rsp',
        };
      }
    }

    const merged: ShopSettings = {
      ...settings,
      ...(cleanedIncoming as Partial<ShopSettings>),
      businessName: nextName,
      websiteConfig: nextWebsiteConfig,
      updatedAt: new Date().toISOString(),
    };
    setSettings(merged);
    await syncDoc('settings', 'main', merged as unknown as Record<string, unknown>);
    addAuditLog('Settings Updated', 'Updated store configuration parameters');
  };

  // App Lock & Unlimited Passwords Controls (NEVER references or embeds secret lock code!)
  const lockApp = useCallback(() => {
    setIsSessionLocked(true);
    addAuditLog('App Locked', 'Boutique portal screen locked manually');
  }, [addAuditLog]);

  const unlockApp = useCallback(
    (passwordCode: string): { success: boolean; matchedLabel?: string } => {
      const trimmed = passwordCode.trim();
      if (!trimmed) return { success: false };

      const matched = (settings.appPasswords || []).find((p) => p.code === trimmed);
      if (matched) {
        setIsSessionLocked(false);
        addAuditLog('App Unlocked', `Portal unlocked using credential "${matched.label}"`);
        return { success: true, matchedLabel: matched.label };
      }

      return { success: false };
    },
    [settings.appPasswords, addAuditLog]
  );

  const unlockMasterWithBackend = useCallback(
    async (code: string): Promise<{ success: boolean; error?: string }> => {
      const res = await verifyMasterLockBackend(code, firebaseUser?.uid);
      if (res.ok) {
        setIsSessionLocked(false);
        addAuditLog('App Unlocked', 'Portal unlocked using backend-verified Master Recovery Lock');
        return { success: true };
      }
      return { success: false, error: res.error || 'Invalid access password.' };
    },
    [firebaseUser?.uid, addAuditLog]
  );

  const toggleAppLock = async (locked: boolean) => {
    const merged = {
      ...settings,
      isAppLocked: locked,
      updatedAt: new Date().toISOString(),
    };
    setSettings(merged);
    await syncDoc('settings', 'main', merged as unknown as Record<string, unknown>);
    if (locked) {
      addAuditLog('App Lock Enabled', 'App Lock security protection enabled by owner');
    } else {
      setIsSessionLocked(false);
      addAuditLog('App Lock Disabled', 'App Lock security protection disabled');
    }
  };

  const addAppPassword = async (label: string, code: string) => {
    const newEntry = {
      id: 'pwd-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      label: label.trim() || `Access Key ${(settings.appPasswords?.length || 0) + 1}`,
      code: code.trim(),
      createdAt: new Date().toISOString(),
    };
    const merged = {
      ...settings,
      appPasswords: [...(settings.appPasswords || []), newEntry],
      updatedAt: new Date().toISOString(),
    };
    setSettings(merged);
    await syncDoc('settings', 'main', merged as unknown as Record<string, unknown>);
    addAuditLog('App Password Added', `Added new app access password "${newEntry.label}"`);
  };

  const removeAppPassword = async (id: string) => {
    const target = settings.appPasswords?.find((p) => p.id === id);
    const merged = {
      ...settings,
      appPasswords: (settings.appPasswords || []).filter((p) => p.id !== id),
      updatedAt: new Date().toISOString(),
    };
    setSettings(merged);
    await syncDoc('settings', 'main', merged as unknown as Record<string, unknown>);
    addAuditLog('App Password Removed', `Removed app access password "${target?.label || id}"`);
  };

  return (
    <BoutiqueContext.Provider
      value={{
        language,
        setLanguage,
        t,
        currentUser,
        setCurrentUser,
        setRole,
        staffMembers,
        addStaffMember,
        updateStaffMember,
        deleteStaffMember,
        switchStaffMember,
        firebaseUser,
        authReady,
        authLoading,
        authError,
        clearAuthError,
        shopId,
        shopMember,
        accountStatus,
        isLocalOfflineSession,
        syncStatus: isCloudActive && !cloudSyncEnabled ? 'paused' : syncStatus,
        lastSyncedAt,
        cloudSyncEnabled,
        pendingCloudChanges,
        setCloudSyncEnabled,
        hasPermission,
        loginWithEmail,
        loginWithGoogle,
        loginWithMasterCodeOrPassword,
        sendPasswordReset,
        logout,
        bootstrapOwnerAccount,
        connectCloudShop,
        refreshShopUsers,
        hasPendingMigration,
        dismissMigrationBanner,
        markMigrationDone,
        cloudBackups,
        createCloudBackup,
        restoreCloudBackup,
        publishWebsiteCatalog,
        products,
        categories,
        bookings,
        customOrders,
        customers,
        payments,
        sales,
        expenses,
        reminders,
        trials,
        workshopTasks,
        listValues,
        addListValue,
        updateListValue,
        deleteListValue,
        auditLogs,
        settings,
        isLoading,
        addProduct,
        updateProduct,
        deleteProduct,
        importProducts,
        addCategory,
        updateCategory,
        deleteCategory,
        createBooking,
        updateBooking,
        deleteBooking,
        getAvailableQuantityForDates,
        isProductAvailable,
        getBookingItemsList,
        getBookingCashSecurityHeld,
        getBookingRentalPaid,
        savePickupSecurity,
        markBookingPickedUp,
        completeHandover,
        processReturn,
        createCustomOrder,
        updateCustomOrder,
        updateCustomOrderStatus,
        deleteCustomOrder,
        saveCustomerMeasurements,
        getCategoryAccessories,
        addCustomer,
        updateCustomer,
        deleteCustomer,
        createSale,
        deleteSale,
        addExpense,
        deleteExpense,
        addReminder,
        toggleReminder,
        deleteReminder,
        addTrial,
        updateTrial,
        deleteTrial,
        addWorkshopTask,
        updateWorkshopTask,
        completeWorkshopTask,
        deleteWorkshopTask,
        collectPayment,
        exportBoutiqueBackup,
        importBoutiqueBackup,
        updateSettings,
        isSessionLocked,
        lockApp,
        unlockApp,
        unlockMasterWithBackend,
        toggleAppLock,
        addAppPassword,
        removeAppPassword,
        formatPKR,
        generateWhatsAppLink,
      }}
    >
      {children}
    </BoutiqueContext.Provider>
  );
};

export function useBoutique() {
  const context = useContext(BoutiqueContext);
  if (!context) {
    throw new Error('useBoutique must be used within a BoutiqueProvider');
  }
  return context;
}
