export type UserRole = 'owner' | 'manager' | 'staff';

export interface UserPermissionFlags {
  canViewFinancials: boolean;
  canManageInventory: boolean;
  canManageBookings: boolean;
  canManageHandoversReturns: boolean;
  canManageSales: boolean;
  canManageCustomers: boolean;
  canManageCustomOrders: boolean;
  canDeleteRecords: boolean;
  canManageSettings: boolean;
  canManageWebsite: boolean;
}

export interface ShopInfo {
  id: string;
  name: string;
  ownerUid: string;
  ownerEmail: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  shopId?: string;
  email: string;
  name: string;
  role: UserRole;
  status?: 'active' | 'deactivated';
  phone?: string;
  title?: string;
  permissions?: string;
  permissionFlags?: Partial<UserPermissionFlags>;
  createdAt?: string;
  updatedAt?: string;
}

export type ProductStatus = 'available' | 'rented' | 'maintenance' | 'sold';
export type AvailableFor = 'rental_only' | 'sale_only' | 'both';

// ==========================================
// 1. ADVANCED SIZE & MEASUREMENT SYSTEM
// ==========================================
export interface CustomMeasurementField {
  id: string;
  label: string;
  value: number | string;
}

export interface DressMeasurements {
  unit: 'inches' | 'cm';
  // Common / general measurements
  chest?: number;
  bust?: number;
  waist?: number;
  hip?: number;
  shoulder?: number;
  sleeveLength?: number;
  flare?: number;

  // Lehenga specific
  blouseLength?: number;
  lehengaLength?: number;
  waistCircumference?: number;

  // Maxi specific
  maxiLength?: number;

  // Sherwani specific
  sherwaniLength?: number;
  neck?: number;
  trouserWaist?: number;
  trouserLength?: number;

  // Suit / Formal specific
  shirtLength?: number;

  // Custom user-defined fields and notes
  customFields?: CustomMeasurementField[];
  notes?: string;
  updatedAt?: string;
}

// ==========================================
// 2. CATEGORY-SPECIFIC ACCESSORIES & COMPONENTS
// ==========================================
export interface OutfitAccessory {
  id: string;
  name: string;
  printName?: string;
  category: string; // 'Lehenga' | 'Maxi' | 'Sherwani' | 'Suit' | 'Sharara & Gharara' | 'Custom' | 'All'
  isMandatory?: boolean;
  price: number; // 0 if included in base price, >0 for extra rental/purchase fee
  isIncluded: boolean;
  isHandedOver?: boolean;
  isReturned?: boolean;
  notes?: string;
}

export type ListValueType =
  | 'section'
  | 'category'
  | 'subcategory'
  | 'brand'
  | 'size'
  | 'color'
  | 'invoice_item';

export interface CollectionListValue {
  id: string;
  listType: ListValueType;
  value: string;
  printName?: string;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// 3. PRODUCT & INVENTORY
// ==========================================
export interface Product {
  sections?: string[]; // extra website sections besides its own category
  id: string;
  sku?: string;
  name: string;
  section?: string;
  category: string;
  subcategory: string;
  brand?: string;
  fabric: string;
  color: string;
  size: string; // 'S' | 'M' | 'L' | 'XL' | 'Custom'
  measurements?: DressMeasurements;
  accessories?: OutfitAccessory[];
  designDetails?: string;
  description: string;
  purchasePrice: number; // Internal confidential
  defaultRentalPrice: number;
  defaultSellingPrice: number;
  availableQuantity: number;
  condition: string;
  status: ProductStatus;
  availableFor: AvailableFor;
  images: string[];
  notes?: string;
  rentalCount: number;
  totalRentalRevenue: number;
  totalSalesRevenue: number;
  maintenanceCosts: number;
  createdAt: string;
  updatedAt: string;
}

export type NewProductInput = Omit<
  Product,
  'id' | 'createdAt' | 'updatedAt' | 'rentalCount' | 'totalRentalRevenue' | 'totalSalesRevenue' | 'maintenanceCosts'
>;

export interface Category {
  id: string;
  name: string;
  subcategories: string[];
  description?: string;
  defaultAccessories?: string[];
  measurementTemplate?: string;
}

// ==========================================
// 4. RENTAL BOOKINGS
// ==========================================
export type BookingStatus =
  | 'inquiry'
  | 'pending'
  | 'confirmed'
  | 'partially_paid'
  | 'fully_paid'
  | 'ready_for_pickup'
  | 'rented_out'
  | 'returned'
  | 'overdue'
  | 'cancelled';

export interface PreparationChecklist {
  dryCleaning: boolean;
  ironing: boolean;
  damageCheck: boolean;
  fittingCheck: boolean;
  dupattaCheck: boolean;
  accessoriesCheck: boolean;
  packaging: boolean;
  finalCheck: boolean;
}

export type SecurityType = 'id_card' | 'cash_deposit';

export interface BookingLineItem {
  productId: string;
  productName: string;
  productImage: string;
  category?: string;
  subcategory?: string;
  size?: string;
  color?: string;
  quantity: number;
  defaultRentalPrice: number;
  negotiatedRentalPrice: number;
}

export interface Booking {
  scheme?: { worker: string; lines: { productId: string; name: string; price: number; rate: number; amount: number }[] };
  id: string;
  bookingNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerWhatsapp: string;
  customerAddress: string;
  productId: string;
  productName: string;
  productImage: string;
  quantity?: number;
  items?: BookingLineItem[];
  rentalStartDate: string; // YYYY-MM-DD
  eventDate: string;       // YYYY-MM-DD
  deliveryDate: string;    // YYYY-MM-DD (pickup / handover)
  expectedReturnDate: string; // YYYY-MM-DD
  actualHandoverDate?: string;
  actualReturnDate?: string;
  defaultRentalPrice: number;
  negotiatedRentalPrice: number;
  advancePaid: number;
  remainingBalance: number;
  securityDepositAmount: number;
  securityDepositCollected?: number;
  securityType: SecurityType;
  holdOriginalIdCard?: boolean;
  idCardStatus?: 'not_used' | 'expected_at_pickup' | 'held_by_studio' | 'returned';
  idCardVerified: boolean;
  idCardType?: string; // 'CNIC' | 'Passport' | 'Driving License'
  verifiedCustomerName?: string;
  idCardNumberMasked?: string;
  idCardHolderName?: string;
  securityReceivedMethod?: Payment['method'];
  securityReceivedInto?: string;
  securityReturnedConfirmed?: boolean;
  idCardReturnedConfirmed?: boolean;
  refundMethod?: Payment['method'];
  refundFrom?: string;
  extraDamageCollected?: number;
  additionalCharges: number;
  discount: number;
  status: BookingStatus;
  measurements?: DressMeasurements;
  accessories?: OutfitAccessory[];
  customOrderId?: string;
  notes?: string;
  handoverStaff?: string;
  returnStaff?: string;
  dressConditionAtHandover?: string;
  dressConditionAtReturn?: string;
  damageNotes?: string;
  damageDeduction?: number;
  lateFees?: number;
  refundAmount?: number;
  refundStatus?: 'pending' | 'refunded' | 'partially_refunded' | 'none';
  preparationChecklist: PreparationChecklist;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// 5. CUSTOM DRESS ORDERS & 13-STAGE WORKFLOW
// ==========================================
export type CustomOrderType = 'rent' | 'sale';

export type CustomOrderProductionStatus =
  | 'inquiry'                // 1. New Inquiry
  | 'design_approved'        // 2. Design Approved
  | 'advance_received'       // 3. Advance Received
  | 'fabric_arranged'        // 4. Fabric Arranged
  | 'cutting_started'        // 5. Cutting Started
  | 'stitching_in_progress'  // 6. Stitching in Progress
  | 'embroidery_in_progress' // 7. Embroidery in Progress
  | 'finishing'              // 8. Finishing
  | 'quality_check'          // 9. Quality Check
  | 'ready_for_delivery'     // 10. Ready for Delivery
  | 'delivered'              // 11. Delivered
  | 'completed'              // 12. Completed
  | 'cancelled';             // 13. Cancelled

export interface CustomOrderLog {
  timestamp: string;
  status: CustomOrderProductionStatus;
  note: string;
  staffName: string;
}

export interface CustomDressOrder {
  scheme?: { worker: string; lines: { productId: string; name: string; price: number; rate: number; amount: number }[] };
  id: string;
  orderNumber: string; // e.g. SB-CST-101
  orderType: CustomOrderType; // 'rent' or 'sale'
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerWhatsapp?: string;
  customerAddress?: string;

  // Dress Specifications
  dressName: string;
  category: string; // 'Lehenga' | 'Maxi' | 'Sherwani' | 'Suit' | 'Sharara & Gharara' | 'Other'
  referenceImages: string[]; // Reference photographs uploaded by customer
  fabricDetails?: string;
  colorPreferences?: string;
  embroideryDetails?: string;
  specialInstructions?: string;

  // Artisan & Schedule
  assignedArtisan?: string; // Master Tailor / Karigar / Workshop
  targetDeliveryDate: string; // YYYY-MM-DD
  eventDate?: string; // YYYY-MM-DD

  // Financials
  estimatedProductionCost: number; // Manufacturing cost (Fabric + Stitching + Embroidery)
  agreedPrice: number; // Client quote / total price
  advancePaid: number;
  remainingBalance: number;

  // Rental specific fields (when orderType === 'rent')
  securityDepositAmount?: number;
  securityType?: SecurityType;
  rentalStartDate?: string;
  expectedReturnDate?: string;
  actualReturnDate?: string;
  securityRefundAmount?: number;
  securityRefundStatus?: 'pending' | 'refunded' | 'partially_refunded' | 'none';
  returnInspectionNotes?: string;

  // Measurements & Outfit Accessories
  measurements: DressMeasurements;
  accessories: OutfitAccessory[];

  // Production Tracking
  productionStatus: CustomOrderProductionStatus;
  statusHistory: CustomOrderLog[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// 6. CUSTOMER CRM
// ==========================================
export interface Customer {
  id: string;
  name: string;
  phone: string;
  whatsapp: string;
  address: string;
  notes?: string;
  savedMeasurements?: Record<string, DressMeasurements>; // e.g., 'Lehenga': {...}, 'Maxi': {...}
  totalBookings: number;
  totalCustomOrders?: number;
  totalSales: number;
  totalSpent: number;
  pendingBalance: number;
  createdAt: string;
  updatedAt: string;
}

// ==========================================
// 7. PAYMENTS, SALES, EXPENSES, REMINDERS
// ==========================================
export type PaymentType =
  | 'advance'
  | 'remaining_rental'
  | 'security_deposit'
  | 'security_refund'
  | 'damage_deduction'
  | 'sale_full'
  | 'sale_partial'
  | 'custom_advance'
  | 'custom_balance'
  | 'late_fee';

export type PaymentMethod =
  | 'cash'
  | 'bank_transfer'
  | 'easypaisa'
  | 'jazzcash'
  | 'credit_card';

export interface Payment {
  id: string;
  receiptNumber: string;
  bookingId?: string;
  customOrderId?: string;
  saleId?: string;
  customerId?: string;
  customerName: string;
  amount: number;
  type: PaymentType;
  method: PaymentMethod;
  account?: string;
  transactionRef?: string;
  date: string;
  staffName: string;
  settledFromEscrow?: number;
  notes?: string;
  createdAt: string;
}

export interface Sale {
  scheme?: { worker: string; lines: { productId: string; name: string; price: number; rate: number; amount: number }[] };
  id: string;
  invoiceNumber: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  productId?: string;
  customOrderId?: string;
  productName: string;
  productImage?: string;
  quantity?: number;
  defaultPrice: number;
  negotiatedPrice: number;
  discount: number;
  additionalCharges: number;
  finalAmount: number;
  paidAmount: number;
  remainingBalance: number;
  paymentStatus: 'paid' | 'partial' | 'unpaid';
  paymentMethod: PaymentMethod;
  saleDate: string;
  notes?: string;
  alterationNotes?: string;
  deliveryStatus?: 'immediate_takeaway' | 'in_alterations' | 'ready_for_pickup' | 'delivered';
  scheduledDeliveryDate?: string;
  accessories?: OutfitAccessory[];
  measurements?: DressMeasurements;
  staffName: string;
  createdAt: string;
}

export type ExpenseCategory =
  | 'shop_rent'
  | 'electricity'
  | 'salaries'
  | 'artisan_payments'
  | 'fabric_raw_materials'
  | 'embroidery_costs'
  | 'cleaning'
  | 'dress_repair'
  | 'dry_cleaning'
  | 'packaging'
  | 'marketing'
  | 'transport'
  | 'other';

export interface Expense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string;
  paymentMethod: PaymentMethod;
  description?: string;
  receiptImage?: string;
  staffName: string;
  createdAt: string;
}

export type ReminderType =
  | 'delivery_prep'
  | 'delivery_day'
  | 'return_reminder'
  | 'return_day'
  | 'overdue'
  | 'payment_pending'
  | 'security_refund_pending'
  | 'custom_production_stage'
  | 'upcoming_event';

export interface Reminder {
  id: string;
  title: string;
  description: string;
  type: ReminderType;
  dueDate: string;
  bookingId?: string;
  customOrderId?: string;
  customerName?: string;
  customerPhone?: string;
  dressName?: string;
  isCompleted: boolean;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  createdAt: string;
}

export interface AuditLog {
  id: string;
  action: string;
  details: string;
  staffName: string;
  timestamp: string;
  entityType?: string;
  entityId?: string;
}

export interface AppAccessPassword {
  id: string;
  label: string;
  code: string;
  createdAt: string;
}

export interface CustomSocialQrLink {
  id: string;
  label: string;
  url: string;
}

export interface SocialLinksConfig {
  instagram?: string;
  facebook?: string;
  tiktok?: string;
  youtube?: string;
  website?: string;
  googleMaps?: string;
  showWhatsappQrOnBill?: boolean;
  showSocialQrOnBill?: boolean;
  customQrLinks?: CustomSocialQrLink[];
}

export interface BankPaymentDetails {
  bankName?: string;
  accountTitle?: string;
  accountNumber?: string;
  iban?: string;
  easypaisaNumber?: string;
  jazzcashNumber?: string;
  showBankOnBill?: boolean;
}

export interface TrialAppointment {
  id: string;
  customerId?: string;
  customerName: string;
  customerPhone: string;
  dressName: string;
  productId?: string;
  appointmentDate: string; // YYYY-MM-DD
  appointmentTime: string; // HH:mm
  purpose: 'bridal_trial' | 'measurement_session' | 'final_fitting' | 'alteration_pickup';
  status: 'scheduled' | 'completed' | 'rescheduled' | 'cancelled';
  assignedStaff?: string;
  notes?: string;
  createdAt: string;
}

export interface WorkshopTask {
  id: string;
  productId?: string;
  dressName: string;
  taskType: 'dry_cleaning' | 'steam_press' | 'zardozi_repair' | 'alteration' | 'tailoring';
  vendorOrKarigar: string;
  sentDate: string;
  dueDate: string;
  cost: number;
  status: 'pending' | 'in_progress' | 'completed';
  notes?: string;
  createdAt: string;
}

export type InvoicePaperSize = 'a4' | 'letter' | 'a5' | 'thermal_80mm';

export interface WebsiteConfig {
  enabled: boolean;
  slug: string;
  headline: string;
  subheadline: string;
  heroBannerUrl?: string;
  announcement?: string;
  autoSyncOnChange: boolean;
  showPrices: boolean;
  showAvailabilityBadge: boolean;
  whatsappOrderPrefix?: string;
  webhookUrl?: string;
  lastPublishedAt?: string;
  publishedItemCount?: number;
}

export interface CloudBackupRecord {
  id: string;
  createdAt: string;
  createdBy: string;
  counts: {
    products: number;
    bookings: number;
    customers: number;
    sales: number;
    payments: number;
    expenses: number;
    customOrders: number;
  };
  snapshotJson: string;
}

export interface Showcase3DConfig {
  enabled: boolean;
  connectAllCategories: boolean;
  connectedCategories: string[];
  defaultCategory?: string;
  autoCycleDresses: boolean;
  cycleIntervalSeconds?: number;
  showPricesIn3D: boolean;
}

export interface ShopSettings {
  businessName: string;
  ownerName: string;
  tagline: string;
  logoUrl: string;
  phone: string;
  whatsapp: string;
  address: string;
  currency: string;
  timezone: string;
  language: 'en' | 'ur';
  defaultAdvancePercent: number;
  rentalTerms: string;
  billShraits: string;
  securityPolicy: string;
  lateFeePerDay: number;
  invoicePaperSize?: InvoicePaperSize;
  isAppLocked: boolean;
  appPasswords: AppAccessPassword[];
  isFirebaseConnectionLocked?: boolean;
  firebaseConnectionPinHash?: string;
  socialLinks?: SocialLinksConfig;
  bankDetails?: BankPaymentDetails;
  websiteConfig?: WebsiteConfig;
  showcase3D?: Showcase3DConfig;
  updatedAt: string;
}
