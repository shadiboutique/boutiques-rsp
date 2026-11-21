import { jsPDF } from 'jspdf';
import { getKarachiDateString } from './dateUtils';

export interface ManualSection {
  title: string;
  subtitle?: string;
  paragraphs?: string[];
  bullets?: { label: string; text: string }[];
  steps?: string[];
  table?: { headers: string[]; rows: string[][] };
  callout?: { title: string; body: string };
}

export const MANUAL_SECTIONS: ManualSection[] = [
  {
    title: '1. Quick Start, App Lock, Language & Navigation',
    subtitle: 'First-launch checklist, security access, bilingual mode, and global search',
    paragraphs: [
      'BOUTIQUE RSP is an all-in-one bridal & partywear boutique management portal designed for luxury rentals, direct retail POS, bespoke custom bridal orders, security escrow tracking, and automated Pakistani Rupee (PKR) accounting in Asia/Karachi (PKT) time.',
    ],
    bullets: [
      {
        label: 'App Lock Screen & Authorized Credentials',
        text: 'When App Lock is enabled, enter any configured Password/PIN to unlock the boutique screen. You can lock the screen anytime via the Lock icon in the top Header or Sidebar footer.',
      },
      {
        label: 'Role & Staff Switcher (Sidebar Top)',
        text: 'Select the active operator (Owner, Manager, or Staff Member) from the dropdown below the BOUTIQUE RSP logo. Every booking, handover, return, sale, and payment logs the active officer name to the immutable Audit Trail.',
      },
      {
        label: 'Bilingual English / Urdu RTL Switch',
        text: 'Click the globe toggle ("Urdu" / "English") next to your user name in the Sidebar or inside Boutique Settings to switch menus, labels, and invoice headers between English (LTR) and Urdu (RTL).',
      },
      {
        label: 'Global Search Bar (Top Header)',
        text: 'Type at least 2 characters in the top search bar to instantly find dresses, booking numbers (SB-BKG-...), custom orders (SB-CST-...), sales invoices (SB-INV-...), or customers by name/phone. Click any result to jump straight to that record; press Escape or click outside to close.',
      },
      {
        label: 'Live PKT Clock & Alert Badges',
        text: 'Top-right header icons show a live Asia/Karachi (PKT) clock, a pulsing Overdue Returns badge (links directly to Dress Returns), and the active Reminders bell counter.',
      },
      {
        label: 'Offline Support & Install App (PWA)',
        text: 'All data persists locally in real time and works offline. Click "Install App" in the Sidebar footer to install BOUTIQUE RSP as a standalone desktop or tablet app.',
      },
    ],
  },
  {
    title: '2. Executive Dashboard Overview',
    subtitle: 'Command center metrics, instant shortcuts, and preparation queue',
    paragraphs: [
      'The Executive Dashboard gives the boutique owner and floor manager a live, real-time snapshot of stock utilization, daily & monthly cash inflows, pending balances, active security escrow, overdue alerts, and upcoming preparations.',
    ],
    table: {
      headers: ['Dashboard Element', 'What It Shows / Action Performed'],
      rows: [
        ['+ New Booking', 'Opens the rental reservation portal to book 1 or multiple dresses in one invoice.'],
        ['+ New Sale', 'Opens Direct Retail POS to sell stock items (1 or multiple pieces) with alteration notes.'],
        ['Custom Orders', 'Opens the 13-stage bespoke bridal tailoring & karigar production tracker.'],
        ['Edit Booking', 'Opens All Bookings where you can filter, edit details, mark pickup, or settle return.'],
        ['Pickup (N) & Return (N)', 'Filters Bookings directly to ONLY Pickup-Ready orders OR Return-Ready rentals.'],
        ['14 KPI Cards', 'Total Products, Available, Rented Out, Today Bookings, Upcoming, Today Rental, Today Sales, Month Revenue, Expenses, Pending Balances, Overdue Returns, Deposits Held (Escrow), Customers, Est. Net Profit.'],
        ['Financial Bars & Top ROI', 'Visual comparison of Rental Revenue vs Sales vs Expenses vs Escrow + Top 4 high-ROI dresses.'],
        ['Preparation Checklist', 'Lists upcoming reservations missing Dry Cleaning, Ironing, Fitting, or Packaging checks.'],
        ['Counter Action Brief', 'Shows Pickups Due Today/Tomorrow, Returns Due & Overdue (with late days), and Top Pending Balances with 1-click WhatsApp follow-up links.'],
      ],
    },
  },
  {
    title: '3. Inventory, Categories & List of Values',
    subtitle: 'Building your bridal catalog, multi-piece stock, date checks, PDF export & QR hang tags',
    steps: [
      'Inventory & Sizes: Click "+ Add Dress" to register an item. Upload clear photos (auto-compressed), choose Category & Subcategory (e.g., Bridal Lehenga, Barat, Walima, Maxi, Sharara, Groom Sherwani, Mehndi), set Availability Mode (Rental Only, Direct Sale Only, or Both Rent & Sale), Total Stock Qty, Purchase Cost, Default Rental Price, and Default Sale Price.',
      'Phone-Inquiry Date Availability Checker: Click "Check Dates Availability" in Inventory to test any Pickup & Return date range. Each dress card shows live "X Free on Dates" / "Booked on Dates" availability and can hide booked pieces automatically.',
      'Inventory Catalog PDF & CSV Export: Click "Export PDF" to download a formatted A4 landscape catalog report with stock totals (masking purchase costs for restricted staff), or click "CSV" for an Excel spreadsheet.',
      'Tailor Measurements: Record default garment dimensions (Chest/Bust, Waist, Hip, Shirt/Lehenga Length, Flare, Shoulder, Sleeves) so sizes auto-populate during bookings.',
      'Availability Statuses: "Available" (free pieces ready), "Rented" (all pieces currently out with clients), "Maintenance" (open dry-clean/tailor workshop task), or "Sold" (0 stock left after direct sale).',
      'Custom Item Label & QR Studio: Click the QR/Print Label icon on any dress card to customize hang-tag stickers with presets (QR Only, QR + Item Name, QR + Serial/SKU #, QR + Name + Serial #, or Full Hang-Tag), toggle individual fields, and print 1, 2, 4, or 6 copies per sheet.',
      'Categories & Accessories Setup: Organize main boutique categories and view each category\'s default complimentary accessories (e.g., Double Dupatta, Cancan, Potli Pouch, Kulla, Shawl).',
      'List of Values (Accessories & Custom Items): Manage dropdown lists for Categories, Brands, Sizes, Colors, and Custom Invoice Items. Custom Invoice Items appear automatically in Booking and POS accessory checklists at PKR 0 (complimentary) with customizable Print Names for bills.',
    ],
  },
  {
    title: '4. Creating a Rental Booking (+ New Booking)',
    subtitle: 'Walk-in or CRM client linking, multi-dress cart, date overlap guard & advance slip',
    steps: [
      '1. Client Details (CRM): Choose "+ New Customer" (automatically saved to Clients CRM on booking creation, or click "Save Customer Now") OR switch to "Existing Client" to search by name/phone/WhatsApp and auto-load saved address & measurements.',
      '2. Rental Dates & Event Schedule FIRST: Set Rental Start Date, Pickup (Handover) Date, Wedding/Event Date, and Expected Return Date immediately after Client Details. The system uses these dates as a live availability filter.',
      '3. Date-Filtered Dress Selection Cart: Only dresses that are genuinely free for your chosen dates are shown in the catalog selector (booked/unavailable dresses are hidden automatically, with an optional "Show Booked" toggle to inspect dates). Click cards to add 1 or multiple dresses, set quantities, and negotiate rates in one combined booking.',
      '4. Pricing & Net Advance Math: Enter Courtesy Discount (PKR) and Additional Charges (PKR). Net Total = Negotiated Rent + Additional Charges - Discount. Enter Advance Paid (cash/bank/EasyPaisa/JazzCash/card). Remaining Balance = Net Total - Advance Paid (calculated AFTER subtracting discount).',
      '5. Pickup Security Preference: Choose "Decide at Pickup", "Hold Original ID Card (CNIC/Passport/License)", or "Refundable Cash Deposit" (optionally mark collected upfront). Security deposits are recorded as segregated escrow, never operating income.',
      '6. Accessories & Tailor Intake: Tick complimentary accessories (PKR 0) or add custom invoice accessories on the fly. Adjust body measurements in inches.',
      '7. Confirm & Print Slip: Click "Confirm & Generate Official Slip" to save the booking (SB-BKG-...), log the advance payment receipt (REC-...), schedule Prep & Return reminders, and open the Printable Slip / WhatsApp Share modal.',
    ],
  },
  {
    title: '5. Managing, Filtering & Editing Rental Bookings',
    subtitle: 'Master ledger filters, Edit Booking modal, balance collection & quick navigation',
    bullets: [
      {
        label: 'Quick Mode Buttons (Top Bar)',
        text: 'Use "Pickup Ready" or "Return Ready" at the top of Rental Bookings (or from the Dashboard header) to switch instantly between pickups awaiting handover and garments currently out with customers.',
      },
      {
        label: 'Comprehensive Search & Filters',
        text: 'Search by Booking #, Client Name, Phone, Masked CNIC/ID #, or Dress Name. Combine Status Pills (All, Ready for Pickup, Due for Return, Overdue, Returned, Cancelled) with Date Filters (Any Date / Pickup / Event / Return x Today / This Month / Specific Date) and Balance Filters (All / Pending Balance Due / Fully Paid).',
      },
      {
        label: 'Edit Booking Button',
        text: 'Click "Edit" on any booking row, or "Edit Booking" inside Booking Detail View, to modify Customer info, Pickup/Event/Return dates (with live overlap re-validation), Line Item rates/quantities, Courtesy Discount, Additional Charges, Complimentary Accessories, Security Details, Status, and Notes. Remaining balance and CRM pending balances update automatically.',
      },
      {
        label: 'Collect Balance / Installments',
        text: 'Click "Collect" on any unpaid booking row (or use Counter Payment inside Booking Detail) to record partial installments or final clearance via Cash, Bank/Raast, EasyPaisa, JazzCash, or Card and print a receipt immediately.',
      },
    ],
  },
  {
    title: '6. Booking Detail Counter, Dress Handover & Return Rules',
    subtitle: 'Strict pickup gating (PKR 0 balance + ID/cash security), inspection & return settlement',
    paragraphs: [
      'Click any booking row or its "Pickup & Security" / "Return & Settle" button to open the Booking Detail Counter View. Alternatively, use the dedicated Dress Handover or Dress Returns queues from the Sidebar for batch step-by-step checklists.',
    ],
    callout: {
      title: 'MANDATORY PICKUP / HANDOVER RULE (PICKUP LOCK)',
      body: 'Pickup remains LOCKED until BOTH conditions are satisfied: (1) Remaining Rental Balance equals PKR 0, AND (2) Counter Security is recorded — either "Hold the customer\'s original ID card" (CNIC/Passport/License) OR a custom Refundable Cash Security Deposit (or both together). Once satisfied, "Mark picked up" unlocks, switches stock status based on rented vs available pieces, and moves the ID card to "Held by studio".',
    },
    steps: [
      'Counter Handover (Pickup): Record any pending rental payment under "Counter Payment", then under "Counter Security" tick Hold Original ID Card (enter type, number, holder name) and/or enter custom Refundable Cash Deposit and click Save Pickup Security. Enter a handover condition note and click "Mark picked up".',
      'Dedicated Dress Handover Portal: Offers an extended 7-Point Pre-Handover Verification Checklist (payment clearance, security escrow verified, condition inspected, accessories packed, prep finished, client signed off) before releasing the dress.',
      'Dress Return & Damage Settlement: When a customer returns the dress, Late Return Fee defaults to PKR 0 (editable manually if agreed). Enter any Damage Deduction / Repair Charges (PKR) and damage reason if fabric/embroidery requires repair.',
      'Automatic Settlement Math: If Cash Security Held > 0 and Total Charges <= Cash Held, Net Refund = Cash Held - (Damage + Late Fees). If Total Charges exceed Cash Held (or ID Card-only security was used), the difference shows as "Charge to Collect from Customer".',
      'Mandatory Return Release Confirmations: Return completion stays blocked until staff explicitly check "I returned the customer\'s original ID card" and/or "I returned / settled the customer\'s cash security deposit". Only after ticking these confirmations does "Mark returned" finalize settlement and return the dress to inventory.',
      'Security Deposits & ID Vault: Open "Security Deposits" in the Sidebar to audit total active cash escrow held across rented garments and verify which original CNICs/Passports are stored in the boutique safe.',
    ],
  },
  {
    title: '7. 1-Page Adaptive Invoices, Receipts & WhatsApp Sharing',
    subtitle: 'Booking slips, handover/return receipts, paper sizes, QR codes & PDF/PNG export',
    bullets: [
      {
        label: '8 Official Document Types',
        text: 'Booking Confirmation & Advance Slip, Advance Payment Receipt, Final Rental Payment Receipt, Rental Handover & Dispatch Receipt, Security Deposit Escrow Receipt, Dress Return & Inspection Receipt, Security Deposit Refund Receipt, and Direct Sales Invoice.',
      },
      {
        label: 'Automatic 1-Page Adaptive Fitting',
        text: 'Long multi-dress bookings (2+ dresses) and bills with extra bank/QR/Urdu Shraits sections automatically switch into Compact or Dense spacing and compute a print scale factor so the entire invoice stays crisp on 1 page without awkward page splits.',
      },
      {
        label: 'Paper Sizes (Switchable Live in Header)',
        text: 'Switch directly inside the Invoice Preview toolbar between A4 Standard, US Letter, A5 Compact, and 80mm Thermal POS Receipt. Your choice saves automatically to Boutique Settings.',
      },
      {
        label: 'Print, PDF, PNG & WhatsApp Actions',
        text: 'Click "Print" for clean print output, "Download PDF" for an A4/Thermal vector-matched PDF copy, "Download PNG" for an image copy, or "WhatsApp" to either Send Text Summary, Copy PNG Image + Open Chat, or Share PNG/PDF directly.',
      },
    ],
  },
  {
    title: '8. Bespoke Custom Bridal Orders (13-Stage Workflow)',
    subtitle: 'Made-to-order commissions, reference photos, artisan assignment & workshop job cards',
    steps: [
      'Click "+ New Custom Order" in Custom Dress Orders. Choose Order Type ("Custom Rent" or "Custom Purchase / Sale").',
      'Link an existing CRM customer or enter a new customer\'s details (new clients are automatically created and saved in Clients CRM).',
      'Specify Dress Name, Category, Fabric Details (e.g., Pure Silk, Velvet, Organza), Color Preferences, Zardozi/Dabka Embroidery details, Assigned Karigar/Master Tailor, Target Delivery Date, and Event Date.',
      'Upload up to multiple Reference Design Photos (auto-compressed) and record complete tailoring measurements + complimentary accessories.',
      'Enter Estimated Production Cost, Agreed Client Price, and Advance Paid.',
      'Advance through the 13 Production Stages: (1) Inquiry -> (2) Design Approved -> (3) Advance Received -> (4) Fabric Arranged -> (5) Cutting Started -> (6) Stitching in Progress -> (7) Embroidery in Progress -> (8) Finishing -> (9) Quality Check -> (10) Ready for Delivery -> (11) Delivered -> (12) Completed (or Cancelled).',
      'Print Workshop Job Card anytime (includes artisan, embroidery specs, measurements & accessories) and collect remaining installments directly inside the order inspector.',
    ],
  },
  {
    title: '9. Bridal Trials, Dry-Clean & Tailor Workshop Queue',
    subtitle: 'Fitting appointments and garment maintenance tracking',
    bullets: [
      {
        label: 'Bridal Trials & Fittings Tab',
        text: 'Schedule appointments for Bridal Trial, Measurement Taking, Alteration Fitting, or Final Look Verification. Track client, dress, officer, date/time, and send WhatsApp confirmations. Mark Scheduled, Completed, Rescheduled, or Cancelled.',
      },
      {
        label: 'Dry-Clean & Karigar Workshop Tab',
        text: 'Log dresses sent for Dry Cleaning, Hand Embroidery Repair, Fitting Alteration, or Steam Press. While a workshop task is open for a catalog dress, that dress automatically marks as "Maintenance" so it cannot be accidentally booked.',
      },
      {
        label: 'Completing Workshop Tasks',
        text: 'Click Complete to close the maintenance ticket, add the repair cost to the product\'s Maintenance Costs (reflected in ROI Profitability), and automatically restore dress status to Available (unless another active rental holds its stock).',
      },
    ],
  },
  {
    title: '10. Direct Retail POS & Sales Ledger',
    subtitle: 'Selling ready-to-wear outfits, multi-quantity checkout & alteration tracking',
    steps: [
      'Open "+ New Sale / POS". Search and pick any catalog dress eligible for sale (with live available stock > 0). Select Sale Quantity.',
      'Enter Customer Details (Walk-in / New Client auto-saved to CRM, or select Existing Client), Negotiated Sale Price, Courtesy Discount, Alteration Charges, and Paid Amount (with quick 25% / 50% / 100% buttons).',
      'Choose Delivery Mode: "Immediate Takeaway" or "Requires Alterations / Scheduled Pickup" (with alteration notes, tailors measurements, and pickup date).',
      'Complete Sale to generate an Official Sales Invoice (SB-INV-...), reduce inventory quantity automatically (marking Sold if stock reaches 0), and record payment.',
      'Use "Sales Records & Invoices" to search past sales, update Alteration/Delivery status (In Alterations -> Ready for Pickup -> Delivered), collect pending balances, reprint invoices, or delete voided sales (which safely restores stock & reverses client balance).',
    ],
  },
  {
    title: '11. Master Calendar, Reminders & Clients CRM',
    subtitle: 'Visual schedule grid, smart alerts & lifetime client measurement memory',
    bullets: [
      {
        label: 'Master Calendar',
        text: 'Month-by-month interactive grid highlighting Pickups (Amber), Wedding/Event Dates (Gold), and Expected Returns (Sky/Rose). Click any chip to jump straight to that booking\'s Invoice/Details.',
      },
      {
        label: 'Reminders & Alerts',
        text: 'Automatically generates "Prepare Dress for Delivery" (1 day before pickup), "Expected Return" (1 day before return), and "Custom Order Production Deadline" (2 days before target delivery). Add manual follow-ups, enable desktop notifications, tick Done, or launch 1-click WhatsApp reminders.',
      },
      {
        label: 'Clients & Profiles (CRM)',
        text: 'Stores every boutique customer with total bookings, total sales, total custom orders, total spend, pending balance, contact links, and category-wise Saved Measurements (auto-loaded in future bookings & POS).',
      },
    ],
  },
  {
    title: '12. Financials, Audit Reports, PDF Exports & Dress ROI',
    subtitle: 'Double-entry escrow accounting, cash drawer reconciliation, PDF & CSV exports',
    table: {
      headers: ['Financial Module', 'Accounting Rules & Capabilities'],
      rows: [
        ['Payments Ledger', 'Immutable audit log of all Advances, Rental Clearances, Damage/Late Fees, Direct Sales, Custom Orders, Security Deposits, and Security Refunds. Filter by type or search receipt # / client / ref.'],
        ['Expenses & Workshop', 'Record Shop Rent, Electricity, Salaries, Dry Cleaning, Dress Repair, Karigar wages, Packaging, Marketing, and Transport overhead. Includes top-category cost breakdown and Export PDF / CSV buttons.'],
        ['Daily/Monthly/Yearly Audits', 'Filter by Single Date, Month, Year, or Custom Date Range. Reconciles Cash In Hand, Bank/Digital Transfers, Operating Revenue, Expenses, Escrow Held vs Refunded, Net Cash Flow (without double-counting escrow deductions), and Operating Profit. Export PDF, Export CSV, or Print.'],
        ['Financial Reports (P&L)', 'Formal Statement of Profit & Loss across All Time, Single Date, Monthly, Yearly, or Date Range with expense category breakdown and Fiduciary Escrow Disclosure Note. Export PDF, Export CSV, or Print.'],
        ['Product Profitability (ROI)', 'Tracks each dress\'s Purchase Cost + Maintenance Cost vs Total Rental + Sales Revenue, Net Profit, Recovery %, and Rental Count. Export PDF or CSV (honoring purchase-cost masking).'],
        ['Bookings Schedule Manifest', 'Export PDF or CSV directly from Rental Bookings to print a filtered Pickup or Return dispatch manifest for floor staff.'],
      ],
    },
  },
  {
    title: '13. Cloud Multi-User Sync, Website Integration & Settings',
    subtitle: 'Real-time Firebase sync, RBAC team accounts, 1-click website publish & cloud backups',
    bullets: [
      {
        label: 'Multi-User Login & Real-Time Cloud Sync',
        text: 'Sign in with Email/Password or Google from PC or mobile. Every authorized account in the shop accesses the same shared cloud database in real time (no manual refresh needed), with offline persistence and automatic synchronization when back online.',
      },
      {
        label: 'Boutique Identity & Paper Preferences (Settings 1-4)',
        text: 'Upload your boutique logo to Cloud Storage, update Store Name, Owner/Proprietor Name (RANA ASIM), Address, Contact/WhatsApp numbers, Currency (PKR), Language, and Default Invoice Paper Size (A4, Letter, A5, or 80mm Thermal).',
      },
      {
        label: 'Bill Terms / Shraits (Settings 3)',
        text: 'Customize Rental Terms & Conditions in English and/or click "Insert Urdu Shraits Sample" to print standard Pakistani bridal rental clauses automatically at the bottom of every invoice.',
      },
      {
        label: 'QR Codes & Payment Accounts (Settings 5-6)',
        text: 'Add Instagram, Facebook, TikTok, YouTube, Website, Google Maps, WhatsApp QR, or Unlimited Custom QR links. Enter Bank Name, Account Title/Number, IBAN/Raast ID, EasyPaisa, and JazzCash numbers and toggle "Print Bank & Mobile Accounts on Bills".',
      },
      {
        label: 'Website Integration & 1-Click Publish (Settings 7)',
        text: 'Customize your public storefront headline, welcome banner, pricing/WhatsApp visibility toggles, and optional webhook URL. Click "Publish Whole App Data to Website" to push your live catalog & boutique contact details to the shareable storefront URL.',
      },
      {
        label: 'User Registration, Permissions & Master Lock (Settings 8)',
        text: 'Unlock Section 8 with your confidential Owner Master Registration Lock (verified securely on the backend) to register Firebase user accounts, assign Owner/Manager/Staff roles, toggle 10 granular permission flags, activate/deactivate accounts, toggle App Lock, and manage quick PINs.',
      },
      {
        label: 'Cloud Migration, Cloud Snapshots & Exports (Settings 9)',
        text: 'Migrate existing browser data to Firestore via the Migration Wizard, save or restore versioned Cloud Snapshot Backups inside Firebase, download/restore full JSON snapshots, or export clean CSV spreadsheets for Inventory, Bookings, Sales, and Clients.',
      },
    ],
  },
];

function sanitizePdfText(input: string): string {
  // Replace non-Latin1 characters or smart punctuation safely for standard Helvetica PDF fonts
  return String(input || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u2192/g, '->')
    .replace(/\u2713/g, '[OK]')
    .replace(/[^\x20-\x7E\n\r]/g, '');
}

export function createUserManualPdfDocument(
  businessName = 'BOUTIQUE RSP',
  ownerName = 'RANA ASIM'
): jsPDF {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2; // 178
  const footerReserved = 18;
  const maxContentY = pageHeight - footerReserved;

  const gold = [197, 168, 92] as const;
  const darkBg = [16, 17, 21] as const;
  const charcoal = [35, 37, 44] as const;
  const bodyInk = [38, 40, 46] as const;
  const mutedInk = [105, 108, 118] as const;
  const creamTint = [250, 248, 242] as const;
  const borderGray = [215, 212, 204] as const;

  const generatedDate = getKarachiDateString();
  const safeBrand = sanitizePdfText(businessName || 'BOUTIQUE RSP');
  const safeOwner = sanitizePdfText(ownerName || 'RANA ASIM');

  let cursorY = 20;

  const drawPageChrome = (isCover = false) => {
    if (isCover) return;
    // Top subtle running header
    doc.setDrawColor(...gold);
    doc.setLineWidth(0.5);
    doc.line(marginX, 13, pageWidth - marginX, 13);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...charcoal);
    doc.text(`${safeBrand}  |  COMPLETE OPERATIONS & USER MANUAL`, marginX, 10.5);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...mutedInk);
    doc.text(`Prop: ${safeOwner}`, pageWidth - marginX, 10.5, { align: 'right' });
  };

  const ensureSpace = (neededMm: number) => {
    if (cursorY + neededMm > maxContentY) {
      doc.addPage();
      drawPageChrome(false);
      cursorY = 21;
    }
  };

  // =========================================================
  // PAGE 1: LUXURY COVER & QUICK REFERENCE OVERVIEW
  // =========================================================
  doc.setFillColor(...darkBg);
  doc.rect(0, 0, pageWidth, 92, 'F');

  // Gold accent trim bars
  doc.setFillColor(...gold);
  doc.rect(0, 90, pageWidth, 2.5, 'F');
  doc.rect(marginX, 18, 18, 1.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...gold);
  doc.text('LUXURY BRIDAL RENTAL, RETAIL POS & BESPOKE WORKFLOW SUITE', marginX, 26);

  doc.setFont('times', 'bold');
  doc.setFontSize(28);
  doc.setTextColor(255, 255, 255);
  doc.text(safeBrand, marginX, 41);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(240, 224, 178);
  doc.text('Complete Operator User Manual & Standard Operating Procedures', marginX, 52);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(200, 200, 208);
  doc.text(
    sanitizePdfText(
      `Proprietor: ${safeOwner}   |   Currency: PKR   |   Timezone: Asia/Karachi (PKT)   |   Date: ${generatedDate}`
    ),
    marginX,
    66
  );
  doc.text(
    'Covers All 18 Screens, Multi-Dress Bookings, Security Escrow Rules, Damage Settlement, Custom Orders & Backups',
    marginX,
    74
  );

  cursorY = 104;

  // Quick Credentials & Key Rules Summary Box on Cover
  doc.setFillColor(...creamTint);
  doc.setDrawColor(...gold);
  doc.setLineWidth(0.4);
  doc.roundedRect(marginX, cursorY, contentWidth, 40, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...charcoal);
  doc.text('AT-A-GLANCE GOLDEN OPERATING RULES', marginX + 5, cursorY + 7.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...bodyInk);
  const goldenRules = [
    '1. Security & Access: Authenticate with your Boutique Email/Password; sensitive user/lock edits verify via backend Master Lock.',
    '2. Booking Advance Rule: Net Rental = Negotiated Rent + Extras - Discount. Pending = Net Rental - Advance Paid.',
    '3. Strict Pickup Rule: Handover unlocks ONLY when Pending Balance == PKR 0 AND Original ID Card or Cash Security is held.',
    '4. Strict Return Rule: Late Fee defaults to 0. Damage charges deduct from cash security; ID/Cash must be ticked returned.',
    '5. Accounting Integrity: Refundable cash security deposits stay in Fiduciary Escrow (never counted as operating profit).',
  ];
  goldenRules.forEach((line, idx) => {
    doc.text(sanitizePdfText(line), marginX + 5, cursorY + 14.5 + idx * 5);
  });

  cursorY += 50;

  // Placeholder TOC page tracking (we will populate accurate section page numbers cleanly on second pass or reserve space)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(...charcoal);
  doc.text('MANUAL CONTENTS & MODULE INDEX', marginX, cursorY);
  doc.setDrawColor(...gold);
  doc.setLineWidth(0.35);
  doc.line(marginX, cursorY + 2, marginX + 68, cursorY + 2);
  cursorY += 8;

  const tocRowHeight = 7.4;
  const tocPositions: { y: number; title: string; subtitle: string }[] = [];
  MANUAL_SECTIONS.forEach((sec) => {
    tocPositions.push({
      y: cursorY,
      title: sanitizePdfText(sec.title),
      subtitle: sanitizePdfText(sec.subtitle || ''),
    });
    cursorY += tocRowHeight;
  });

  // Bottom Note on Cover Page
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8.5);
  doc.setTextColor(...mutedInk);
  doc.text(
    'Tip: You can re-download an updated copy of this User Manual anytime from the Sidebar footer or Settings.',
    marginX,
    pageHeight - 20
  );

  // =========================================================
  // BODY PAGES: RENDER EVERY SECTION WITH EXACT PAGE TRACKING
  // =========================================================
  const sectionStartPages: number[] = [];

  doc.addPage();
  drawPageChrome(false);
  cursorY = 21;

  for (let sIdx = 0; sIdx < MANUAL_SECTIONS.length; sIdx++) {
    const sec = MANUAL_SECTIONS[sIdx];
    // Guarantee section header + initial content fits cleanly on current page
    ensureSpace(32);
    sectionStartPages[sIdx] = doc.getNumberOfPages();

    // Section Title Banner
    doc.setFillColor(...charcoal);
    doc.roundedRect(marginX, cursorY, contentWidth, 12, 1.8, 1.8, 'F');
    doc.setFillColor(...gold);
    doc.rect(marginX, cursorY, 3, 12, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(255, 255, 255);
    doc.text(sanitizePdfText(sec.title), marginX + 6, cursorY + 5.5);

    if (sec.subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(225, 210, 165);
      doc.text(sanitizePdfText(sec.subtitle), marginX + 6, cursorY + 10);
    }
    cursorY += 16;

    // Paragraphs
    if (sec.paragraphs && sec.paragraphs.length > 0) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(...bodyInk);
      for (const p of sec.paragraphs) {
        const lines = doc.splitTextToSize(sanitizePdfText(p), contentWidth);
        ensureSpace(lines.length * 4.6 + 3);
        doc.text(lines, marginX, cursorY);
        cursorY += lines.length * 4.6 + 2.5;
      }
    }

    // Callout Box
    if (sec.callout) {
      const cTitle = sanitizePdfText(sec.callout.title);
      const cLines = doc.splitTextToSize(sanitizePdfText(sec.callout.body), contentWidth - 10);
      const boxH = 10 + cLines.length * 4.5 + 3;
      ensureSpace(boxH + 4);

      doc.setFillColor(...creamTint);
      doc.setDrawColor(...gold);
      doc.setLineWidth(0.5);
      doc.roundedRect(marginX, cursorY, contentWidth, boxH, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(140, 100, 20);
      doc.text(cTitle, marginX + 5, cursorY + 6.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(...bodyInk);
      doc.text(cLines, marginX + 5, cursorY + 11.5);
      cursorY += boxH + 4;
    }

    // Bullets
    if (sec.bullets && sec.bullets.length > 0) {
      for (const item of sec.bullets) {
        const label = sanitizePdfText(item.label + ': ');
        const textLines = doc.splitTextToSize(sanitizePdfText(item.text), contentWidth - 7);
        const blockH = 5 + textLines.length * 4.4 + 2.2;
        ensureSpace(blockH);

        doc.setFillColor(...gold);
        doc.circle(marginX + 2, cursorY - 1.2, 1, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(...charcoal);
        doc.text(label, marginX + 5.5, cursorY);
        cursorY += 4.6;

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(...bodyInk);
        doc.text(textLines, marginX + 5.5, cursorY);
        cursorY += textLines.length * 4.4 + 2.4;
      }
    }

    // Steps
    if (sec.steps && sec.steps.length > 0) {
      for (let i = 0; i < sec.steps.length; i++) {
        const raw = sanitizePdfText(sec.steps[i]);
        const hasNumberPrefix = /^\d+\./.test(raw);
        const prefix = hasNumberPrefix ? '' : `Step ${i + 1}: `;
        const stepLines = doc.splitTextToSize(prefix + raw, contentWidth - 8);
        const blockH = stepLines.length * 4.5 + 2.5;
        ensureSpace(blockH);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(145, 110, 30);
        doc.text('>>', marginX + 1, cursorY);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.2);
        doc.setTextColor(...bodyInk);
        doc.text(stepLines, marginX + 6.5, cursorY);
        cursorY += blockH;
      }
    }

    // Table
    if (sec.table) {
      const col1W = Math.round(contentWidth * 0.28);
      const col2W = contentWidth - col1W;

      ensureSpace(14);
      doc.setFillColor(...charcoal);
      doc.rect(marginX, cursorY, contentWidth, 7.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      doc.text(sanitizePdfText(sec.table.headers[0] || ''), marginX + 3, cursorY + 5);
      doc.text(sanitizePdfText(sec.table.headers[1] || ''), marginX + col1W + 3, cursorY + 5);
      cursorY += 7.5;

      for (let rIdx = 0; rIdx < sec.table.rows.length; rIdx++) {
        const [c1, c2] = sec.table.rows[rIdx];
        const l1 = doc.splitTextToSize(sanitizePdfText(c1), col1W - 5);
        const l2 = doc.splitTextToSize(sanitizePdfText(c2), col2W - 5);
        const linesCount = Math.max(l1.length, l2.length);
        const rowH = Math.max(7.5, linesCount * 4.3 + 3.2);

        ensureSpace(rowH + 2);

        if (rIdx % 2 === 1) {
          doc.setFillColor(...creamTint);
          doc.rect(marginX, cursorY, contentWidth, rowH, 'F');
        }
        doc.setDrawColor(...borderGray);
        doc.setLineWidth(0.2);
        doc.rect(marginX, cursorY, col1W, rowH, 'S');
        doc.rect(marginX + col1W, cursorY, col2W, rowH, 'S');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(...charcoal);
        doc.text(l1, marginX + 2.5, cursorY + 4.8);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.5);
        doc.setTextColor(...bodyInk);
        doc.text(l2, marginX + col1W + 2.5, cursorY + 4.8);

        cursorY += rowH;
      }
      cursorY += 4;
    }

    cursorY += 4;
  }

  // =========================================================
  // BACKFILL ACCURATE TOC PAGE NUMBERS ON PAGE 1
  // =========================================================
  doc.setPage(1);
  tocPositions.forEach((item, idx) => {
    const pg = sectionStartPages[idx] || 2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(...charcoal);
    doc.text(item.title, marginX, item.y);

    // Subtle dotted leader & page number
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...mutedInk);
    const titleW = doc.getTextWidth(item.title) + 3;
    const subTrunc = item.subtitle.length > 52 ? item.subtitle.slice(0, 49) + '...' : item.subtitle;
    if (titleW < 105 && subTrunc) {
      doc.text(`- ${subTrunc}`, marginX + titleW, item.y);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(150, 112, 24);
    doc.text(`Page ${pg}`, pageWidth - marginX, item.y, { align: 'right' });

    doc.setDrawColor(235, 232, 224);
    doc.setLineWidth(0.2);
    doc.line(marginX, item.y + 1.8, pageWidth - marginX, item.y + 1.8);
  });

  // =========================================================
  // STAMP FOOTERS ON ALL PAGES
  // =========================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...borderGray);
    doc.setLineWidth(0.3);
    doc.line(marginX, pageHeight - 13, pageWidth - marginX, pageHeight - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...mutedInk);
    doc.text(
      `${safeBrand} User Manual  |  Proprietor: ${safeOwner}  |  Generated: ${generatedDate} (PKT)`,
      marginX,
      pageHeight - 8
    );
    doc.setFont('helvetica', 'bold');
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 8, { align: 'right' });
  }

  return doc;
}

export function downloadUserManualPdf(
  businessName = 'BOUTIQUE RSP',
  ownerName = 'RANA ASIM'
): string {
  const doc = createUserManualPdfDocument(businessName, ownerName);
  const slug = (businessName || 'BOUTIQUE_RSP')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const filename = `${slug || 'BOUTIQUE_RSP'}_User_Manual.pdf`;
  doc.save(filename);
  return filename;
}
