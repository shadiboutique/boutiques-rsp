import { SchemeWorkerField } from '../components/Scheme';
import React, { useState, useMemo } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { NavTab } from '../components/Sidebar';
import { InvoiceModal } from '../components/InvoiceModal';
import { CloudImage } from '../components/CloudImage';
import { DRESS_QUICK_FILTERS, matchesDressFilter } from '../lib/imageUtils';
import { addDaysToDateStr, getKarachiDateString } from '../lib/dateUtils';
import { Booking, BookingLineItem, Product, Payment, DressMeasurements, OutfitAccessory } from '../types';
import {
  Calendar,
  CalendarClock,
  User,
  Shirt,
  DollarSign,
  AlertCircle,
  ArrowRight,
  Ruler,
  CheckCircle2,
  Search,
  Check,
  UserPlus,
  Users,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  X,
} from 'lucide-react';
import confetti from 'canvas-confetti';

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

const rangesOverlap = (startA: string, endA: string, startB: string, endB: string): boolean => {
  if (!startA || !endA || !startB || !endB) return false;
  return startA <= endB && endA >= startB;
};

interface NewBookingViewProps {
  setActiveTab: (tab: NavTab) => void;
  onBookingCreated?: (bookingId: string) => void;
}

export const NewBookingView: React.FC<NewBookingViewProps> = ({ setActiveTab, onBookingCreated }) => {
  const {
    products,
    bookings,
    customers,
    createBooking,
    isProductAvailable,
    getAvailableQuantityForDates,
    getBookingItemsList,
    getCategoryAccessories,
    saveCustomerMeasurements,
    addListValue,
    formatPKR,
    language,
    addCustomer,
  } = useBoutique();

  // Date calculation defaults: today + pickup tomorrow + event in 2 days + return in 4 days (Asia/Karachi)
  const todayStr = getKarachiDateString();
  const tomorrow = new Date(`${addDaysToDateStr(todayStr, 1)}T00:00:00Z`);
  const eventDay = new Date(`${addDaysToDateStr(todayStr, 2)}T00:00:00Z`);
  const returnDay = new Date(`${addDaysToDateStr(todayStr, 4)}T00:00:00Z`);
  const formatDate = (d: Date) => d.toISOString().split('T')[0];

  const [schemeWorker, setSchemeWorker] = useState('');
  const [rentalStartDate, setRentalStartDate] = useState(formatDate(tomorrow));
  const [deliveryDate, setDeliveryDate] = useState(formatDate(tomorrow));
  const [eventDate, setEventDate] = useState(formatDate(eventDay));
  const [expectedReturnDate, setExpectedReturnDate] = useState(formatDate(returnDay));

  const buildLineItem = (prod: Product): BookingLineItem => ({
    productId: prod.id,
    productName: prod.name,
    productImage: prod.images?.[0] || '',
    category: prod.category,
    subcategory: prod.subcategory,
    size: prod.size,
    color: prod.color,
    quantity: 1,
    defaultRentalPrice: prod.defaultRentalPrice,
    negotiatedRentalPrice: prod.defaultRentalPrice,
  });

  // Start with no pre-selected conflicting dress unless genuinely free for initial dates
  const initialFirstProduct = products.find(
    (p) =>
      p.availableFor !== 'sale_only' &&
      isProductAvailable(p.id, formatDate(tomorrow), formatDate(returnDay))
  );
  const [bookingItems, setBookingItems] = useState<BookingLineItem[]>(() =>
    initialFirstProduct ? [buildLineItem(initialFirstProduct)] : []
  );

  const [customerMode, setCustomerMode] = useState<'new' | 'existing'>('new');
  const [clientSearch, setClientSearch] = useState('');
  const [savedClientNotice, setSavedClientNotice] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState<string>('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [customerNotes, setCustomerNotes] = useState('');

  const primaryProductId = bookingItems[0]?.productId || '';
  const selectedProduct = products.find((p) => p.id === primaryProductId);
  const totalPieces = bookingItems.reduce((sum, item) => sum + Math.max(1, item.quantity || 1), 0);
  const totalCatalogPrice = bookingItems.reduce(
    (sum, item) => sum + (item.defaultRentalPrice || 0) * Math.max(1, item.quantity || 1),
    0
  );

  const [negotiatedPrice, setNegotiatedPrice] = useState<number>(
    initialFirstProduct?.defaultRentalPrice || 0
  );
  const [advancePaid, setAdvancePaid] = useState<number>(
    Math.round((initialFirstProduct?.defaultRentalPrice || 0) * 0.5)
  );
  const [additionalCharges, setAdditionalCharges] = useState<number>(0);
  const [discount, setDiscount] = useState<number>(0);

  // Security options (default: decide/collect at pickup, or record upfront)
  const [securityChoice, setSecurityChoice] = useState<'at_pickup' | 'id_card' | 'cash_deposit'>(
    'at_pickup'
  );
  const [securityDepositAmount, setSecurityDepositAmount] = useState<number>(15000);
  const [collectCashAtBooking, setCollectCashAtBooking] = useState<boolean>(false);
  const [idCardType, setIdCardType] = useState('CNIC');
  const [idCardNumberMasked, setIdCardNumberMasked] = useState('');
  const [idCardHolderName, setIdCardHolderName] = useState('');

  // Dress filter & search states
  const [dressSearch, setDressSearch] = useState('');
  const [dressFilter, setDressFilter] = useState('ALL');
  const [showUnavailableHidden, setShowUnavailableHidden] = useState(false);
  const [showBookedSchedulePanel, setShowBookedSchedulePanel] = useState(true);
  const [bookedScheduleSearch, setBookedScheduleSearch] = useState('');
  const [inspectProductDatesId, setInspectProductDatesId] = useState<string | null>(null);

  const rentalEligibleProducts = useMemo(() => {
    return products.filter((p) => p.availableFor !== 'sale_only');
  }, [products]);

  // Active & upcoming bookings mapped by productId so staff can see exact booked dates per dress
  const productBookingsMap = useMemo(() => {
    const map = new Map<string, Booking[]>();
    const activeBookings = bookings
      .filter((b) => !['cancelled', 'returned'].includes(b.status))
      .slice()
      .sort((a, b) => (a.rentalStartDate || '').localeCompare(b.rentalStartDate || ''));

    activeBookings.forEach((b) => {
      const seenProdIds = new Set<string>();
      getBookingItemsList(b).forEach((item) => {
        if (!item.productId || seenProdIds.has(item.productId)) return;
        seenProdIds.add(item.productId);
        const list = map.get(item.productId) || [];
        list.push(b);
        map.set(item.productId, list);
      });
    });

    return map;
  }, [bookings, getBookingItemsList]);

  const bookedDressesList = useMemo(() => {
    const q = bookedScheduleSearch.trim().toLowerCase();
    return rentalEligibleProducts
      .map((product) => {
        const reservedBookings = productBookingsMap.get(product.id) || [];
        const conflictingBookings = reservedBookings.filter((b) =>
          rangesOverlap(rentalStartDate, expectedReturnDate, b.rentalStartDate, b.expectedReturnDate)
        );
        return { product, reservedBookings, conflictingBookings };
      })
      .filter((entry) => entry.reservedBookings.length > 0)
      .filter((entry) => {
        if (!q) return true;
        const { product, reservedBookings } = entry;
        if (
          product.name.toLowerCase().includes(q) ||
          (product.sku || '').toLowerCase().includes(q) ||
          product.category.toLowerCase().includes(q)
        ) {
          return true;
        }
        return reservedBookings.some(
          (b) =>
            b.bookingNumber.toLowerCase().includes(q) ||
            b.customerName.toLowerCase().includes(q) ||
            b.rentalStartDate.includes(q) ||
            b.eventDate.includes(q) ||
            b.expectedReturnDate.includes(q)
        );
      })
      .sort((a, b) => b.conflictingBookings.length - a.conflictingBookings.length);
  }, [rentalEligibleProducts, productBookingsMap, bookedScheduleSearch, rentalStartDate, expectedReturnDate]);

  const applyDatesAfterReturn = (returnDateStr: string) => {
    const nextStart = addDaysToDateStr(returnDateStr, 1);
    const nextEvent = addDaysToDateStr(returnDateStr, 2);
    const nextReturn = addDaysToDateStr(returnDateStr, 4);
    setRentalStartDate(nextStart);
    setDeliveryDate(nextStart);
    setEventDate(nextEvent);
    setExpectedReturnDate(nextReturn);
    setErrorMsg(null);
  };

  const dateFilterStats = useMemo(() => {
    let availableCount = 0;
    let hiddenCount = 0;

    const matchingSearchCat = rentalEligibleProducts.filter((p) => {
      const matchesCat = matchesDressFilter(p, dressFilter);
      const q = dressSearch.trim().toLowerCase();
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.subcategory && p.subcategory.toLowerCase().includes(q)) ||
        (p.color && p.color.toLowerCase().includes(q)) ||
        (p.fabric && p.fabric.toLowerCase().includes(q));
      return matchesCat && matchesQuery;
    });

    const visibleList: Product[] = [];
    matchingSearchCat.forEach((p) => {
      const dateFree = isProductAvailable(p.id, rentalStartDate, expectedReturnDate);
      if (dateFree) {
        availableCount += 1;
        visibleList.push(p);
      } else {
        hiddenCount += 1;
        if (showUnavailableHidden) {
          visibleList.push(p);
        }
      }
    });

    return { visibleList, availableCount, hiddenCount };
  }, [
    rentalEligibleProducts,
    dressFilter,
    dressSearch,
    rentalStartDate,
    expectedReturnDate,
    isProductAvailable,
    showUnavailableHidden,
  ]);

  // Any items currently in the booking cart that have become conflicted after changing dates
  const conflictedCartItems = useMemo(
    () =>
      bookingItems.filter(
        (item) =>
          !isProductAvailable(
            item.productId,
            rentalStartDate,
            expectedReturnDate,
            undefined,
            item.quantity
          )
      ),
    [bookingItems, rentalStartDate, expectedReturnDate, isProductAvailable]
  );

  // Category Accessories Checklist (Complimentary — zero charges)
  const [accessories, setAccessories] = useState<OutfitAccessory[]>(() =>
    getCategoryAccessories(selectedProduct?.category || 'LEHENGA').map((a) => ({
      ...a,
      price: 0,
    }))
  );
  const [customAccName, setCustomAccName] = useState('');
  const [customAccPrintName, setCustomAccPrintName] = useState('');
  const [saveCustomAccToList, setSaveCustomAccToList] = useState(true);

  // Measurements
  const [measurements, setMeasurements] = useState<DressMeasurements>({
    unit: 'inches',
    chest: 38,
    bust: 38,
    waist: 30,
    shoulder: 14.5,
    sleeveLength: 20,
    lehengaLength: 43,
    flare: 180,
  });
  const [saveMeasurementsToProfile, setSaveMeasurementsToProfile] = useState(true);

  const [paymentMethod, setPaymentMethod] = useState<Payment['method']>('cash');
  const [paymentRef, setPaymentRef] = useState('');
  const [notes, setNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);

  const filteredCustomers = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.whatsapp && c.whatsapp.toLowerCase().includes(q))
    );
  }, [customers, clientSearch]);

  const syncTotalsFromItems = (nextItems: BookingLineItem[]) => {
    const itemsSum = nextItems.reduce(
      (sum, item) => sum + (Number(item.negotiatedRentalPrice) || 0),
      0
    );
    setNegotiatedPrice(itemsSum);
    setAdvancePaid(Math.round(itemsSum * 0.5));
  };

  const mergeAccessoriesForItems = (nextItems: BookingLineItem[]) => {
    setAccessories((prev) => {
      const mergedMap = new Map<string, OutfitAccessory>();
      prev.forEach((a) => {
        if (a.category === 'Custom' || a.isIncluded) {
          mergedMap.set(a.name.toLowerCase(), { ...a, price: 0 });
        }
      });

      nextItems.forEach((item) => {
        const prod = products.find((p) => p.id === item.productId);
        const catAccs = getCategoryAccessories(prod?.category || item.category || 'LEHENGA');
        const prodAccs = prod?.accessories || [];
        [...prodAccs, ...catAccs].forEach((a) => {
          const key = a.name.toLowerCase();
          if (!mergedMap.has(key)) {
            mergedMap.set(key, { ...a, price: 0 });
          }
        });
      });

      return Array.from(mergedMap.values());
    });
  };

  // Add/remove product in booking cart
  const handleToggleProductInBooking = (prod: Product) => {
    const exists = bookingItems.some((item) => item.productId === prod.id);
    if (exists) {
      const nextItems = bookingItems.filter((item) => item.productId !== prod.id);
      setBookingItems(nextItems);
      syncTotalsFromItems(nextItems);
      mergeAccessoriesForItems(nextItems);
      return;
    }

    const freeQty = getAvailableQuantityForDates(prod.id, rentalStartDate, expectedReturnDate);
    if (freeQty <= 0) {
      const conflicts = (productBookingsMap.get(prod.id) || []).filter((b) =>
        rangesOverlap(rentalStartDate, expectedReturnDate, b.rentalStartDate, b.expectedReturnDate)
      );
      const conflictDetails =
        conflicts.length > 0
          ? conflicts
              .map(
                (b) =>
                  `${b.bookingNumber} (${formatShortDate(b.rentalStartDate)} → ${formatShortDate(b.expectedReturnDate)})`
              )
              .join(', ')
          : `${formatShortDate(rentalStartDate)} → ${formatShortDate(expectedReturnDate)}`;
      setErrorMsg(
        `"${prod.name}" is already booked: ${conflictDetails}. Review its booked dates or adjust your dates.`
      );
      setInspectProductDatesId(prod.id);
      return;
    }

    setErrorMsg(null);
    const nextItems = [...bookingItems, buildLineItem(prod)];
    setBookingItems(nextItems);
    syncTotalsFromItems(nextItems);
    mergeAccessoriesForItems(nextItems);
    if (bookingItems.length === 0 && prod.measurements) {
      setMeasurements(prod.measurements);
    }
  };

  const handleRemoveConflictedItems = () => {
    const clean = bookingItems.filter((item) =>
      isProductAvailable(item.productId, rentalStartDate, expectedReturnDate, undefined, item.quantity)
    );
    setBookingItems(clean);
    syncTotalsFromItems(clean);
    mergeAccessoriesForItems(clean);
    setErrorMsg(null);
  };

  const handleItemQuantityChange = (prodId: string, nextQtyRaw: number) => {
    const prod = products.find((p) => p.id === prodId);
    const freeQty = getAvailableQuantityForDates(prodId, rentalStartDate, expectedReturnDate);
    const maxAllowed = Math.max(1, freeQty || prod?.availableQuantity || 1);
    const nextQty = Math.max(1, Math.min(maxAllowed, Math.floor(nextQtyRaw || 1)));

    const nextItems = bookingItems.map((item) => {
      if (item.productId !== prodId) return item;
      const prevQty = Math.max(1, item.quantity || 1);
      if (nextQty === prevQty) return item;
      const unitRate = item.negotiatedRentalPrice / prevQty;
      return {
        ...item,
        quantity: nextQty,
        negotiatedRentalPrice: Math.round(unitRate * nextQty),
      };
    });
    setBookingItems(nextItems);
    syncTotalsFromItems(nextItems);
  };

  const handleItemRateChange = (prodId: string, nextRate: number) => {
    const cleanRate = Math.max(0, Number(nextRate) || 0);
    const nextItems = bookingItems.map((item) =>
      item.productId === prodId ? { ...item, negotiatedRentalPrice: cleanRate } : item
    );
    setBookingItems(nextItems);
    syncTotalsFromItems(nextItems);
  };

  const handleRemoveBookingItem = (prodId: string) => {
    const nextItems = bookingItems.filter((item) => item.productId !== prodId);
    setBookingItems(nextItems);
    syncTotalsFromItems(nextItems);
    mergeAccessoriesForItems(nextItems);
  };

  const handleAddCustomAccessory = async () => {
    const trimmed = customAccName.trim();
    if (!trimmed) return;
    const printLabel = customAccPrintName.trim() || trimmed;
    const exists = accessories.some((a) => a.name.toLowerCase() === trimmed.toLowerCase());
    if (exists) {
      setAccessories((prev) =>
        prev.map((a) =>
          a.name.toLowerCase() === trimmed.toLowerCase()
            ? { ...a, isIncluded: true, printName: printLabel, price: 0 }
            : a
        )
      );
    } else {
      setAccessories((prev) => [
        ...prev,
        {
          id: 'acc-custom-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
          name: trimmed,
          printName: printLabel,
          category: 'Custom',
          isMandatory: false,
          price: 0,
          isIncluded: true,
        },
      ]);
    }
    if (saveCustomAccToList) {
      await addListValue({
        listType: 'invoice_item',
        value: trimmed,
        printName: customAccPrintName.trim() || undefined,
      });
    }
    setCustomAccName('');
    setCustomAccPrintName('');
  };

  const handleSwitchCustomerMode = (mode: 'new' | 'existing') => {
    setCustomerMode(mode);
    setSavedClientNotice(null);
    if (mode === 'new') {
      setCustomerId('');
      setCustomerName('');
      setCustomerPhone('');
      setCustomerWhatsapp('');
      setCustomerAddress('');
      setCustomerNotes('');
    }
  };

  const handleCustomerSelect = (id: string) => {
    setCustomerId(id);
    setSavedClientNotice(null);
    if (!id) return;
    const cust = customers.find((c) => c.id === id);
    if (cust) {
      setCustomerName(cust.name);
      setCustomerPhone(cust.phone);
      setCustomerWhatsapp(cust.whatsapp);
      setCustomerAddress(cust.address);
      setCustomerNotes(cust.notes || '');

      if (
        cust.savedMeasurements &&
        selectedProduct &&
        cust.savedMeasurements[selectedProduct.category]
      ) {
        setMeasurements(cust.savedMeasurements[selectedProduct.category]);
      }
    }
  };

  const handleQuickSaveNewCustomer = async () => {
    setErrorMsg(null);
    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMsg('Please enter new customer name and phone number before saving.');
      return;
    }
    const newCust = await addCustomer({
      name: customerName.trim(),
      phone: customerPhone.trim(),
      whatsapp: customerWhatsapp.trim() || customerPhone.trim(),
      address: customerAddress.trim() || 'Lahore, Pakistan',
      notes: customerNotes.trim() || 'Added directly from booking page',
    });
    setCustomerId(newCust.id);
    setCustomerMode('existing');
    setSavedClientNotice(`Saved "${newCust.name}" to Clients CRM and selected for this booking.`);
  };

  // Calculations
  const totalPayable = Math.max(0, negotiatedPrice + additionalCharges - discount);
  const remainingBalance = Math.max(0, totalPayable - advancePaid);
  const isAvailable = bookingItems.length > 0 && conflictedCartItems.length === 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!customerName || !customerPhone) {
      setErrorMsg('Please enter customer name and phone number.');
      return;
    }

    if (bookingItems.length === 0) {
      setErrorMsg('Please add at least one dress / product to this booking.');
      return;
    }

    if (!rentalStartDate || !expectedReturnDate || rentalStartDate > expectedReturnDate) {
      setErrorMsg('Expected Return Date must be on or after the Rental Start Date.');
      return;
    }

    if (deliveryDate && expectedReturnDate && deliveryDate > expectedReturnDate) {
      setErrorMsg('Pickup / Delivery Date cannot be after the Expected Return Date.');
      return;
    }

    if (conflictedCartItems.length > 0) {
      setErrorMsg(
        `"${conflictedCartItems[0].productName}" does not have enough free stock for these dates. Remove conflicted items or adjust dates.`
      );
      return;
    }

    setIsSubmitting(true);

    try {
      let finalCustId = customerId;
      if (!finalCustId || customerMode === 'new') {
        const newCust = await addCustomer({
          name: customerName.trim(),
          phone: customerPhone.trim(),
          whatsapp: customerWhatsapp.trim() || customerPhone.trim(),
          address: customerAddress.trim() || 'Lahore, Pakistan',
          notes: customerNotes.trim() || 'Added from booking portal',
        });
        finalCustId = newCust.id;
      }

      if (saveMeasurementsToProfile && finalCustId && selectedProduct) {
        await saveCustomerMeasurements(finalCustId, selectedProduct.category, measurements);
      }

      const resolvedSecurityType: 'id_card' | 'cash_deposit' =
        securityChoice === 'id_card' ? 'id_card' : 'cash_deposit';

      const res = await createBooking({
        schemeWorker,
        customerId: finalCustId,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerWhatsapp: customerWhatsapp.trim() || customerPhone.trim(),
        customerAddress: customerAddress.trim() || 'Lahore, Pakistan',
        productId: primaryProductId,
        quantity: totalPieces,
        items: bookingItems,
        rentalStartDate,
        eventDate,
        deliveryDate,
        expectedReturnDate,
        defaultRentalPrice: totalCatalogPrice || selectedProduct?.defaultRentalPrice || 0,
        negotiatedRentalPrice: Number(negotiatedPrice),
        advancePaid: Number(advancePaid),
        securityDepositAmount:
          securityChoice === 'cash_deposit' ? Number(securityDepositAmount) : 0,
        securityType: resolvedSecurityType,
        collectSecurityAtBooking: securityChoice === 'cash_deposit' && collectCashAtBooking,
        holdOriginalIdCard: securityChoice === 'id_card',
        idCardVerified: securityChoice === 'id_card',
        idCardType: securityChoice === 'id_card' ? idCardType : undefined,
        idCardNumberMasked: securityChoice === 'id_card' ? idCardNumberMasked.trim() : undefined,
        idCardHolderName:
          securityChoice === 'id_card' ? idCardHolderName.trim() || customerName.trim() : undefined,
        additionalCharges: Number(additionalCharges),
        discount: Number(discount),
        measurements,
        accessories: accessories.map((a) => ({ ...a, price: 0 })),
        notes,
        paymentMethod,
        paymentRef,
      });

      if (!res.success || !res.booking) {
        throw new Error(res.error || 'Failed to create booking.');
      }

      setCreatedBooking(res.booking);
      confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } });
      setShowInvoiceModal(true);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'An error occurred while creating booking.';
      setErrorMsg(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold font-cinzel text-[#DFCA95]">
            {language === 'ur' ? 'نئی بکنگ درج کریں' : 'Create Rental Booking'}
          </h2>
          <p className="text-xs text-zinc-400">
            Select Customer &amp; Event Dates first — available outfits filter automatically for your chosen dates.
          </p>
        </div>

        <button
          onClick={() => setActiveTab('bookings')}
          className="text-xs text-zinc-400 hover:text-white px-3 py-1.5 rounded-lg border border-zinc-800 bg-[#16171B] cursor-pointer"
        >
          View All Bookings
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column */}
          <div className="lg:col-span-7 space-y-6">
            {/* Step 1: Client Information */}
            <div className="rounded-2xl border border-zinc-800/90 bg-[#141518] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
                <div className="flex items-center gap-2">
                  <User className="w-4 h-4 text-[#C5A85C]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white font-cinzel">
                    1. Client Details (CRM)
                  </h3>
                </div>

                <div className="flex items-center bg-zinc-900 p-1 rounded-xl border border-zinc-800 text-[11px]">
                  <button
                    type="button"
                    onClick={() => handleSwitchCustomerMode('new')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                      customerMode === 'new'
                        ? 'bg-[#C5A85C] text-black font-bold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <UserPlus className="w-3 h-3" />
                    <span>+ New Customer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSwitchCustomerMode('existing')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg font-semibold transition cursor-pointer ${
                      customerMode === 'existing'
                        ? 'bg-[#C5A85C] text-black font-bold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Users className="w-3 h-3" />
                    <span>Existing Client</span>
                  </button>
                </div>
              </div>

              {customerMode === 'existing' && customers.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl border border-zinc-800 bg-zinc-950/70 text-xs">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="text"
                      value={clientSearch}
                      onChange={(e) => setClientSearch(e.target.value)}
                      placeholder="Filter clients by name or phone..."
                      className="w-full rounded-lg border border-zinc-800 bg-zinc-900 pl-8 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
                    />
                  </div>
                  <select
                    value={customerId}
                    onChange={(e) => handleCustomerSelect(e.target.value)}
                    className="w-full text-xs rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-zinc-200 focus:border-[#C5A85C] focus:outline-none cursor-pointer"
                  >
                    <option value="">-- Choose Existing Client --</option>
                    {filteredCustomers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phone})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {savedClientNotice && (
                <div className="flex items-center gap-2 p-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                  <span>{savedClientNotice}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-zinc-400 mb-1 font-semibold">Client Full Name *</label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Ayesha Khan"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-semibold">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-semibold">WhatsApp Number</label>
                  <input
                    type="tel"
                    value={customerWhatsapp}
                    onChange={(e) => setCustomerWhatsapp(e.target.value)}
                    placeholder="923001234567"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-semibold">City / Address</label>
                  <input
                    type="text"
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="DHA Phase 5, Lahore"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                {customerMode === 'new' && (
                  <div className="sm:col-span-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={customerNotes}
                      onChange={(e) => setCustomerNotes(e.target.value)}
                      placeholder="Optional CRM client notes (VIP, bride sister, reference...)"
                      className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleQuickSaveNewCustomer}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#C5A85C]/50 bg-[#C5A85C]/15 text-[#DFCA95] hover:bg-[#C5A85C]/25 text-xs font-bold transition cursor-pointer shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>Save Customer to CRM</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Step 2: Rental, Pickup, Event & Return Dates FIRST (drives live catalog filter) */}
            <div className="rounded-2xl border border-[#C5A85C]/35 bg-[#141518] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-[#C5A85C]" />
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel">
                      2. Select Rental, Pickup, Event &amp; Return Dates First
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      Only dresses free during these dates will appear in Step 3 below.
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-[10px] font-bold">
                  {dateFilterStats.availableCount} Free • {dateFilterStats.hiddenCount} Booked Hidden
                </span>
              </div>

              <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1 font-semibold">
                    Rental Start Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={rentalStartDate}
                    onChange={(e) => {
                      setRentalStartDate(e.target.value);
                      if (e.target.value > expectedReturnDate) {
                        setExpectedReturnDate(e.target.value);
                      }
                    }}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-zinc-200 text-xs focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1 font-semibold">
                    Pickup / Handover *
                  </label>
                  <input
                    type="date"
                    required
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-zinc-200 text-xs focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-amber-300 mb-1 font-semibold">
                    Wedding Event Day *
                  </label>
                  <input
                    type="date"
                    required
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full rounded-xl border border-[#C5A85C]/40 bg-zinc-900 p-2 text-amber-300 text-xs focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1 font-semibold">
                    Expected Return *
                  </label>
                  <input
                    type="date"
                    required
                    value={expectedReturnDate}
                    onChange={(e) => setExpectedReturnDate(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-zinc-200 text-xs focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
              </div>

              {conflictedCartItems.length > 0 && (
                <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-rose-200">
                  <div>
                    <strong className="text-rose-300">Date Conflict in Cart:</strong>{' '}
                    {conflictedCartItems.map((i) => i.productName).join(', ')} is already booked for the updated dates.
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveConflictedItems}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold text-[11px] cursor-pointer shrink-0"
                  >
                    Remove Unavailable Item(s)
                  </button>
                </div>
              )}

              {/* Booked Dresses & Reserved Dates Overview inside Booking Portal */}
              <div className="pt-2 border-t border-zinc-800/80 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBookedSchedulePanel((v) => !v)}
                    className="inline-flex items-center gap-2 text-left text-xs font-semibold text-[#DFCA95] hover:text-white transition cursor-pointer py-1"
                  >
                    <CalendarClock className="w-4 h-4 text-[#C5A85C] shrink-0" />
                    <span>
                      Booked Dress Dates Schedule ({bookedDressesList.length} dress
                      {bookedDressesList.length === 1 ? '' : 'es'} currently reserved)
                    </span>
                    {showBookedSchedulePanel ? (
                      <ChevronUp className="w-3.5 h-3.5 text-zinc-400" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5 text-zinc-400" />
                    )}
                  </button>

                  {showBookedSchedulePanel && bookedDressesList.length > 0 && (
                    <div className="relative w-full sm:w-64">
                      <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
                      <input
                        type="text"
                        value={bookedScheduleSearch}
                        onChange={(e) => setBookedScheduleSearch(e.target.value)}
                        placeholder="Search dress, client, or booking #..."
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-900 pl-8 pr-2.5 py-1.5 text-[11px] text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
                      />
                    </div>
                  )}
                </div>

                {showBookedSchedulePanel && (
                  <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 divide-y divide-zinc-800/80 max-h-64 overflow-y-auto">
                    {bookedDressesList.length === 0 ? (
                      <p className="p-3 text-[11px] text-zinc-400 text-center">
                        {bookedScheduleSearch.trim()
                          ? 'No booked dresses match your search.'
                          : 'No dresses currently have active or upcoming reservations.'}
                      </p>
                    ) : (
                      bookedDressesList.map(({ product, reservedBookings, conflictingBookings }) => {
                        const latestReturnDate = reservedBookings
                          .map((b) => b.expectedReturnDate)
                          .sort()
                          .slice(-1)[0];

                        return (
                          <div key={product.id} className="p-3 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <CloudImage
                                  src={product.images?.[0]}
                                  alt={product.name}
                                  className="w-9 h-9 rounded-lg object-cover border border-zinc-800 shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-white truncate">
                                    {product.name}
                                    {product.sku ? (
                                      <span className="ml-1.5 font-mono text-[10px] font-normal text-zinc-400">
                                        {product.sku}
                                      </span>
                                    ) : null}
                                  </p>
                                  <p className="text-[10px] text-zinc-400">
                                    {product.category} • Stock: {product.availableQuantity} •{' '}
                                    <span
                                      className={
                                        conflictingBookings.length > 0
                                          ? 'text-rose-400 font-semibold'
                                          : 'text-amber-300 font-semibold'
                                      }
                                    >
                                      {conflictingBookings.length > 0
                                        ? `${conflictingBookings.length} conflict with selected dates`
                                        : `${reservedBookings.length} upcoming reservation${
                                            reservedBookings.length === 1 ? '' : 's'
                                          }`}
                                    </span>
                                  </p>
                                </div>
                              </div>

                              {latestReturnDate && (
                                <button
                                  type="button"
                                  onClick={() => applyDatesAfterReturn(latestReturnDate)}
                                  className="px-2.5 py-1.5 rounded-lg border border-[#C5A85C]/40 bg-[#C5A85C]/10 hover:bg-[#C5A85C]/20 text-[10px] font-bold text-[#DFCA95] transition cursor-pointer shrink-0"
                                  title="Set new booking dates to begin the day after this dress returns"
                                >
                                  Book After {formatShortDate(latestReturnDate)}
                                </button>
                              )}
                            </div>

                            <div className="space-y-1 pl-0 sm:pl-11">
                              {reservedBookings.map((b) => {
                                const isConflict = rangesOverlap(
                                  rentalStartDate,
                                  expectedReturnDate,
                                  b.rentalStartDate,
                                  b.expectedReturnDate
                                );
                                return (
                                  <div
                                    key={b.id}
                                    className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-2.5 py-1.5 rounded-lg border text-[11px] tabular-nums ${
                                      isConflict
                                        ? 'border-rose-500/40 bg-rose-950/20 text-rose-200'
                                        : 'border-zinc-800/90 bg-zinc-900/60 text-zinc-300'
                                    }`}
                                  >
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 min-w-0">
                                      <span className="font-mono font-bold text-[#DFCA95]">
                                        {b.bookingNumber}
                                      </span>
                                      <span className="text-zinc-500">•</span>
                                      <span className="font-medium text-white truncate max-w-[140px]">
                                        {b.customerName}
                                      </span>
                                      <span className="text-zinc-500">•</span>
                                      <span className="font-mono text-[10px]">
                                        Start {formatShortDate(b.rentalStartDate)} → Event{' '}
                                        <strong className="text-amber-300">
                                          {formatShortDate(b.eventDate)}
                                        </strong>{' '}
                                        → Return {formatShortDate(b.expectedReturnDate)}
                                      </span>
                                    </div>
                                    <span
                                      className={`text-[10px] font-semibold uppercase tracking-wide ${
                                        isConflict ? 'text-rose-400' : 'text-zinc-400'
                                      }`}
                                    >
                                      {isConflict ? 'Booked on your dates' : b.status.replace(/_/g, ' ')}
                                    </span>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Step 3: Available Multi-Dress Selection */}
            <div className="rounded-2xl border border-zinc-800/90 bg-[#141518] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
                <div className="flex items-center gap-2">
                  <Shirt className="w-4 h-4 text-[#C5A85C]" />
                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-white font-cinzel">
                      3. Available Dresses for {rentalStartDate} → {expectedReturnDate}
                    </h3>
                    <p className="text-[11px] text-zinc-400">
                      Click multiple outfits (Lehenga + Maxi + Sherwani + Mehndi) to add them into one booking.
                    </p>
                  </div>
                </div>
                {dateFilterStats.hiddenCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowUnavailableHidden((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-[11px] px-3 py-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white cursor-pointer"
                  >
                    {showUnavailableHidden ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Hide Booked ({dateFilterStats.hiddenCount})</span>
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Show Booked &amp; Dates ({dateFilterStats.hiddenCount})</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <div className="space-y-3 text-xs">
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                      type="text"
                      value={dressSearch}
                      onChange={(e) => setDressSearch(e.target.value)}
                      placeholder={
                        language === 'ur'
                          ? 'نام، کیٹیگری، رنگ یا فیبرک سے لباس تلاش کریں...'
                          : 'Search available dresses (Maxi, Suits, Lehenga, Sherwani, SKU)...'
                      }
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-900 pl-9 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {DRESS_QUICK_FILTERS.map((flt) => (
                      <button
                        key={flt.id}
                        type="button"
                        onClick={() => setDressFilter(flt.id)}
                        className={`px-2.5 py-1 rounded-xl text-[11px] font-medium transition cursor-pointer ${
                          dressFilter === flt.id
                            ? 'bg-[#C5A85C] text-black font-bold shadow-sm'
                            : 'bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {language === 'ur' ? flt.urLabel : flt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Date-Filtered Dress Grid */}
                <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-96 overflow-y-auto pr-1">
                  {dateFilterStats.visibleList.map((p) => {
                    const inCart = bookingItems.find((item) => item.productId === p.id);
                    const dateFree = isProductAvailable(p.id, rentalStartDate, expectedReturnDate);
                    const dressBookings = productBookingsMap.get(p.id) || [];
                    const conflictBooking = dressBookings.find((b) =>
                      rangesOverlap(rentalStartDate, expectedReturnDate, b.rentalStartDate, b.expectedReturnDate)
                    );
                    const primaryDatePreview = conflictBooking || dressBookings[0];

                    return (
                      <div
                        key={p.id}
                        onClick={() => handleToggleProductInBooking(p)}
                        className={`relative rounded-xl border p-2 transition flex flex-col justify-between ${
                          !dateFree
                            ? 'border-rose-500/40 bg-rose-950/15 opacity-85 hover:opacity-100 cursor-pointer'
                            : inCart
                            ? 'border-[#C5A85C] bg-[#C5A85C]/12 ring-1 ring-[#C5A85C] cursor-pointer'
                            : 'border-zinc-800 bg-zinc-900/70 hover:border-zinc-700 cursor-pointer'
                        }`}
                      >
                        <div>
                          <div className="relative aspect-[4/3] w-full rounded-lg overflow-hidden bg-zinc-950 mb-1.5">
                            <CloudImage
                              src={p.images?.[0]}
                              alt={p.name}
                              className="w-full h-full object-cover"
                            />
                            <span
                              className={`absolute top-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                dateFree ? 'bg-emerald-600/90 text-white' : 'bg-rose-600/90 text-white'
                              }`}
                            >
                              {dateFree ? 'Available' : 'Booked'}
                            </span>
                            {inCart ? (
                              <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-[#C5A85C] text-black text-[9px] font-black flex items-center gap-0.5">
                                <Check className="w-2.5 h-2.5 stroke-[3]" />
                                <span>Added</span>
                              </span>
                            ) : (
                              dateFree && (
                                <span className="absolute top-1 right-1 px-1.5 py-0.5 rounded bg-black/75 border border-zinc-600 text-zinc-200 text-[9px] font-semibold">
                                  + Add
                                </span>
                              )
                            )}
                          </div>
                          <p className="text-[11px] font-bold text-white line-clamp-1">{p.name}</p>
                          <p className="text-[10px] text-zinc-400 line-clamp-1">
                            {p.category} • {p.size} {p.sku ? `• ${p.sku}` : ''}
                          </p>
                          {primaryDatePreview && (
                            <p
                              className={`mt-1 text-[10px] font-mono tabular-nums line-clamp-1 ${
                                conflictBooking ? 'text-rose-300 font-semibold' : 'text-amber-300'
                              }`}
                              title={`${primaryDatePreview.bookingNumber} • ${primaryDatePreview.customerName}`}
                            >
                              {conflictBooking ? 'Booked: ' : 'Reserved: '}
                              {formatShortDate(primaryDatePreview.rentalStartDate)} →{' '}
                              {formatShortDate(primaryDatePreview.expectedReturnDate)}
                            </p>
                          )}
                        </div>
                        <div className="mt-1.5 pt-1 border-t border-zinc-800/80 flex items-center justify-between gap-1.5">
                          <p className="text-[11px] font-bold text-[#DFCA95]">
                            {formatPKR(p.defaultRentalPrice)}
                          </p>
                          {dressBookings.length > 0 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setInspectProductDatesId(p.id);
                              }}
                              className="text-[10px] font-semibold text-zinc-300 hover:text-[#DFCA95] underline underline-offset-2 cursor-pointer shrink-0"
                            >
                              Dates ({dressBookings.length})
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  {dateFilterStats.visibleList.length === 0 && (
                    <div className="col-span-full py-6 text-center text-zinc-500 text-xs">
                      No available rental dresses found for {rentalStartDate} → {expectedReturnDate}. Try clearing filters or adjusting dates.
                    </div>
                  )}
                </div>

                {/* Multi-Item Booking Cart List */}
                <div className="rounded-xl border border-[#C5A85C]/35 bg-[#1A1A1E] p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4 text-[#DFCA95]" />
                      <span className="text-xs font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel">
                        Selected Outfits ({bookingItems.length} item{bookingItems.length === 1 ? '' : 's'} • {totalPieces} pc{totalPieces === 1 ? '' : 's'})
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-white">
                      Subtotal:{' '}
                      <strong className="text-[#DFCA95]">
                        {formatPKR(bookingItems.reduce((s, i) => s + i.negotiatedRentalPrice, 0))}
                      </strong>
                    </span>
                  </div>

                  {bookingItems.length === 0 ? (
                    <p className="text-xs text-zinc-400 py-3 text-center">
                      Click any available dress card above to add it to this booking.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {bookingItems.map((item) => {
                        const prod = products.find((p) => p.id === item.productId);
                        const freeQty = getAvailableQuantityForDates(
                          item.productId,
                          rentalStartDate,
                          expectedReturnDate
                        );
                        const itemAvailable = isProductAvailable(
                          item.productId,
                          rentalStartDate,
                          expectedReturnDate,
                          undefined,
                          item.quantity
                        );
                        const maxQty = Math.max(1, freeQty || prod?.availableQuantity || 1);

                        return (
                          <div
                            key={item.productId}
                            className={`flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-2.5 rounded-xl border ${
                              itemAvailable
                                ? 'border-zinc-800 bg-[#121316]'
                                : 'border-rose-500/50 bg-rose-950/20'
                            }`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <CloudImage
                                src={item.productImage}
                                alt={item.productName}
                                className="w-12 h-12 object-cover rounded-lg border border-zinc-700 shrink-0"
                              />
                              <div className="min-w-0 space-y-0.5">
                                <p className="font-bold text-white truncate">{item.productName}</p>
                                <p className="text-[10px] text-zinc-400 truncate">
                                  {item.category || prod?.category} • Size {item.size || prod?.size || 'Std'} • Cat:{' '}
                                  {formatPKR(item.defaultRentalPrice)}
                                </p>
                                <p
                                  className={`text-[10px] font-semibold ${
                                    itemAvailable ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                >
                                  {freeQty} of {prod?.availableQuantity ?? 1} free for selected dates
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 shrink-0 border-t sm:border-t-0 border-zinc-800 pt-2 sm:pt-0">
                              <div className="inline-flex items-center rounded-lg border border-zinc-700 bg-zinc-900 overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleItemQuantityChange(item.productId, item.quantity - 1)
                                  }
                                  disabled={item.quantity <= 1}
                                  className="p-1.5 text-zinc-300 hover:text-white hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                                  title="Decrease Quantity"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="px-2 font-mono font-bold text-xs text-[#DFCA95]">
                                  {item.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleItemQuantityChange(item.productId, item.quantity + 1)
                                  }
                                  disabled={item.quantity >= maxQty}
                                  className="p-1.5 text-zinc-300 hover:text-white hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                                  title="Increase Quantity"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>

                              <div className="flex items-center gap-1">
                                <span className="text-[10px] text-zinc-400">PKR</span>
                                <input
                                  type="number"
                                  min={0}
                                  value={item.negotiatedRentalPrice}
                                  onChange={(e) =>
                                    handleItemRateChange(item.productId, Number(e.target.value))
                                  }
                                  className="w-24 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-right font-mono font-bold text-xs text-[#DFCA95] focus:border-[#C5A85C] focus:outline-none"
                                  title="Agreed rental price for this item"
                                />
                              </div>

                              <button
                                type="button"
                                onClick={() => handleRemoveBookingItem(item.productId)}
                                className="p-1.5 rounded-lg border border-zinc-800 text-zinc-400 hover:text-rose-400 hover:border-rose-500/40 transition cursor-pointer"
                                title="Remove item from booking"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Step 4: Size & Custom Measurements */}
            <div className="rounded-2xl border border-zinc-800/90 bg-[#141518] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
                <div className="flex items-center gap-2">
                  <Ruler className="w-4 h-4 text-[#C5A85C]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white font-cinzel">
                    4. Fitting &amp; Client Measurements
                  </h3>
                </div>
                <label className="flex items-center gap-1.5 text-[11px] text-zinc-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveMeasurementsToProfile}
                    onChange={(e) => setSaveMeasurementsToProfile(e.target.checked)}
                    className="rounded text-[#C5A85C] focus:ring-[#C5A85C]"
                  />
                  <span>Save to Client CRM Profile</span>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div>
                  <span className="text-[10px] text-zinc-400 block">Chest (Inches)</span>
                  <input
                    type="number"
                    value={measurements.chest || ''}
                    onChange={(e) =>
                      setMeasurements({ ...measurements, chest: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full rounded-lg bg-zinc-900 border border-zinc-700 p-2 text-white"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400 block">Waist</span>
                  <input
                    type="number"
                    value={measurements.waist || ''}
                    onChange={(e) =>
                      setMeasurements({ ...measurements, waist: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full rounded-lg bg-zinc-900 border border-zinc-700 p-2 text-white"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400 block">Shoulder</span>
                  <input
                    type="number"
                    value={measurements.shoulder || ''}
                    onChange={(e) =>
                      setMeasurements({
                        ...measurements,
                        shoulder: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-lg bg-zinc-900 border border-zinc-700 p-2 text-white"
                  />
                </div>
                <div>
                  <span className="text-[10px] text-zinc-400 block">Sleeve Length</span>
                  <input
                    type="number"
                    value={measurements.sleeveLength || ''}
                    onChange={(e) =>
                      setMeasurements({
                        ...measurements,
                        sleeveLength: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full rounded-lg bg-zinc-900 border border-zinc-700 p-2 text-white"
                  />
                </div>
              </div>
            </div>

            {/* Step 5: Accessories */}
            <div className="rounded-2xl border border-zinc-800/90 bg-[#141518] p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-800">
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#C5A85C]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-white font-cinzel">
                    5. Accessories &amp; Custom Invoice Items (
                    {Array.from(
                      new Set(bookingItems.map((i) => i.category).filter(Boolean))
                    ).join(', ') ||
                      selectedProduct?.category ||
                      'LEHENGA'}
                    )
                  </h3>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold uppercase">
                  No Charge (PKR 0)
                </span>
              </div>

              <div className="grid grid-cols-1 xs:grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {accessories.map((acc) => (
                  <label
                    key={acc.id}
                    className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition ${
                      acc.isIncluded
                        ? 'bg-[#C5A85C]/10 border-[#C5A85C]/50 text-white'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-300'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={acc.isIncluded}
                      onChange={() => {
                        setAccessories(
                          accessories.map((a) =>
                            a.id === acc.id ? { ...a, price: 0, isIncluded: !a.isIncluded } : a
                          )
                        );
                      }}
                      className="rounded border-zinc-700 text-[#C5A85C] focus:ring-[#C5A85C]"
                    />
                    <div className="truncate">
                      <span className="block truncate font-medium">{acc.name}</span>
                      {acc.printName && acc.printName !== acc.name && (
                        <span className="text-[10px] text-zinc-400 block truncate">
                          Print: {acc.printName}
                        </span>
                      )}
                      {acc.isIncluded && (
                        <span className="text-[10px] text-emerald-400">Included (No Charge)</span>
                      )}
                    </div>
                  </label>
                ))}
              </div>

              <div className="p-3 rounded-xl border border-zinc-800 bg-zinc-950/70 space-y-2 text-xs">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel">
                  + Add Custom Accessory / Invoice Item
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    type="text"
                    value={customAccName}
                    onChange={(e) => setCustomAccName(e.target.value)}
                    placeholder="e.g. Double Dupatta, Face Veil, Velvet Pouch"
                    className="sm:col-span-5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={customAccPrintName}
                    onChange={(e) => setCustomAccPrintName(e.target.value)}
                    placeholder="Name for print (optional)"
                    className="sm:col-span-4 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomAccessory}
                    className="sm:col-span-3 flex items-center justify-center gap-1 rounded-lg bg-[#C5A85C] hover:brightness-110 text-black font-bold px-3 py-2 text-xs transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Item</span>
                  </button>
                </div>
                <label className="inline-flex items-center gap-2 text-[11px] text-zinc-400 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={saveCustomAccToList}
                    onChange={(e) => setSaveCustomAccToList(e.target.checked)}
                    className="rounded border-zinc-700 text-[#C5A85C] focus:ring-[#C5A85C]"
                  />
                  <span>
                    Also save to Collection Setup → List of Values (Invoice items) for future bookings
                  </span>
                </label>
              </div>
            </div>
          </div>

          {/* Right Column: Pricing & Escrow */}
          <div className="lg:col-span-5 space-y-6">
            <div className="rounded-2xl border border-[#C5A85C]/30 bg-[#16171B] p-4 sm:p-5 space-y-4">
              <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                <div className="flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-[#C5A85C]" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel">
                    6. Flexible Client Pricing
                  </h3>
                </div>
                <span className="text-[10px] px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 font-mono">
                  Custom Negotiable
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between items-center text-zinc-400 text-xs pb-1">
                  <span>Catalog Default Total:</span>
                  <span className="font-mono text-zinc-300 line-through">
                    {formatPKR(totalCatalogPrice || selectedProduct?.defaultRentalPrice || 0)}
                  </span>
                </div>

                <div>
                  <label className="block text-zinc-300 mb-1 font-bold">
                    Agreed Negotiated Rental Price (PKR) *
                  </label>
                  <input
                    type="number"
                    required
                    value={negotiatedPrice}
                    onChange={(e) => setNegotiatedPrice(Number(e.target.value))}
                    className="w-full rounded-xl border border-[#C5A85C]/50 bg-black p-2.5 text-base font-bold text-[#DFCA95] focus:border-[#C5A85C] focus:outline-none"
                  />
                  <span className="text-[10px] text-zinc-500">
                    Adjust freely per customer negotiation
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-zinc-400 mb-1">Additional Charges</label>
                    <input
                      type="number"
                      value={additionalCharges}
                      onChange={(e) => setAdditionalCharges(Number(e.target.value))}
                      placeholder="0"
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white focus:border-[#C5A85C] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-zinc-400 mb-1">Courtesy Discount</label>
                    <input
                      type="number"
                      value={discount}
                      onChange={(e) => setDiscount(Number(e.target.value))}
                      placeholder="0"
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-emerald-400 focus:border-[#C5A85C] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-zinc-800">
                  <div className="flex justify-between items-center mb-1 flex-wrap gap-1">
                    <label className="text-zinc-300 font-bold">Advance Payment Received (PKR) *</label>
                    <span className="text-[10px] text-zinc-400">
                      Suggested: {formatPKR(Math.round(totalPayable * 0.5))}
                    </span>
                  </div>
                  <input
                    type="number"
                    required
                    value={advancePaid}
                    onChange={(e) => setAdvancePaid(Number(e.target.value))}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white font-bold focus:border-[#C5A85C] focus:outline-none"
                  />
                  <div className="flex justify-between items-center text-[10px] text-zinc-400 mt-1">
                    <span>*Accept whatever cash customer has</span>
                    <span className="text-amber-300 font-semibold">
                      Remaining: {formatPKR(remainingBalance)}
                    </span>
                  </div>
                </div>

                <div className="pt-2 border-t border-zinc-800 space-y-2.5">
                  <label className="block text-zinc-300 font-bold uppercase tracking-wider font-cinzel text-[11px]">
                    7. Pickup Security Option
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSecurityChoice('at_pickup')}
                      className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                        securityChoice === 'at_pickup'
                          ? 'border-[#C5A85C] bg-[#C5A85C]/15 text-[#DFCA95]'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      <span className="font-bold block text-[11px]">At Pickup</span>
                      <span className="text-[9px] text-zinc-400">ID / Cash later</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSecurityChoice('id_card')}
                      className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                        securityChoice === 'id_card'
                          ? 'border-[#C5A85C] bg-[#C5A85C]/15 text-[#DFCA95]'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      <span className="font-bold block text-[11px]">Original ID</span>
                      <span className="text-[9px] text-zinc-400">CNIC / Passport</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSecurityChoice('cash_deposit')}
                      className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                        securityChoice === 'cash_deposit'
                          ? 'border-[#C5A85C] bg-[#C5A85C]/15 text-[#DFCA95]'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      <span className="font-bold block text-[11px]">Custom Cash</span>
                      <span className="text-[9px] text-zinc-400">Refundable</span>
                    </button>
                  </div>

                  {securityChoice === 'at_pickup' && (
                    <p className="text-[11px] text-zinc-400 bg-zinc-900/70 border border-zinc-800 rounded-xl p-2.5">
                      Customer pays advance today. On pickup date, original ID card or custom cash deposit + remaining balance will be required before pickup.
                    </p>
                  )}

                  {securityChoice === 'cash_deposit' && (
                    <div className="space-y-2">
                      <div>
                        <label className="block text-zinc-400 mb-1">
                          Custom Cash Security Amount (PKR)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={securityDepositAmount}
                          onChange={(e) => setSecurityDepositAmount(Number(e.target.value))}
                          className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-amber-300 font-bold focus:border-[#C5A85C] focus:outline-none"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-[11px] text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={collectCashAtBooking}
                          onChange={(e) => setCollectCashAtBooking(e.target.checked)}
                          className="rounded border-zinc-700 text-[#C5A85C] focus:ring-[#C5A85C]"
                        />
                        <span>Cash security collected today (otherwise collect at pickup)</span>
                      </label>
                    </div>
                  )}

                  {securityChoice === 'id_card' && (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 xs:grid-cols-2 gap-2">
                        <div>
                          <label className="block text-zinc-400 mb-1">ID Type</label>
                          <select
                            value={idCardType}
                            onChange={(e) => setIdCardType(e.target.value)}
                            className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white focus:border-[#C5A85C] focus:outline-none cursor-pointer"
                          >
                            <option value="CNIC">National ID (CNIC)</option>
                            <option value="Passport">Passport</option>
                            <option value="Driving License">Driving License</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-zinc-400 mb-1">ID Card Number</label>
                          <input
                            type="text"
                            value={idCardNumberMasked}
                            onChange={(e) => setIdCardNumberMasked(e.target.value)}
                            placeholder="34104-8054085-2"
                            className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white focus:border-[#C5A85C] focus:outline-none"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-zinc-400 mb-1">ID Card Holder Name</label>
                        <input
                          type="text"
                          value={idCardHolderName}
                          onChange={(e) => setIdCardHolderName(e.target.value)}
                          placeholder={customerName || 'Holder full name'}
                          className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white focus:border-[#C5A85C] focus:outline-none"
                        />
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-zinc-800">
                  <label className="block text-zinc-400 mb-1 font-semibold">
                    Advance Payment Method
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['cash', 'bank_transfer', 'easypaisa'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPaymentMethod(m)}
                        className={`py-1.5 rounded-lg border text-center uppercase font-mono text-[10px] transition cursor-pointer ${
                          paymentMethod === m
                            ? 'border-[#C5A85C] bg-[#C5A85C]/20 text-[#DFCA95]'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                        }`}
                      >
                        {m.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1">
                    Booking Notes / Special Fitting Requests
                  </label>
                  <textarea
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. Alter sleeves by 1 inch, fitting check scheduled for 11 AM..."
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white text-xs resize-none focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
              </div>

              {/* Summary Box */}
              <div className="p-3.5 rounded-xl border border-zinc-800 bg-black space-y-1.5 text-xs">
                <div className="flex justify-between text-zinc-400">
                  <span>Outfits / Pieces Booked:</span>
                  <span className="font-mono font-bold text-[#DFCA95]">
                    {bookingItems.length} item(s) • {totalPieces} pc(s)
                  </span>
                </div>
                {bookingItems.length > 1 && (
                  <div className="py-1 border-y border-zinc-800/70 space-y-0.5 text-[11px]">
                    {bookingItems.map((it) => (
                      <div key={it.productId} className="flex justify-between text-zinc-300">
                        <span className="truncate pr-2">
                          {it.quantity}× {it.productName}
                        </span>
                        <span className="font-mono text-zinc-200 shrink-0">
                          {formatPKR(it.negotiatedRentalPrice)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex justify-between text-zinc-400">
                  <span>Agreed Rental:</span>
                  <span className="font-semibold text-white">{formatPKR(negotiatedPrice)}</span>
                </div>
                {additionalCharges > 0 && (
                  <div className="flex justify-between text-zinc-400">
                    <span>Additional Charges:</span>
                    <span className="font-semibold text-white">+{formatPKR(additionalCharges)}</span>
                  </div>
                )}
                {discount > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Courtesy Discount:</span>
                    <span className="font-semibold">-{formatPKR(discount)}</span>
                  </div>
                )}
                {(discount > 0 || additionalCharges > 0) && (
                  <div className="flex justify-between text-zinc-200 border-t border-zinc-800/80 pt-1">
                    <span className="font-semibold">Net Rental (After Discount):</span>
                    <span className="font-bold text-white">{formatPKR(totalPayable)}</span>
                  </div>
                )}
                {accessories.some((a) => a.isIncluded) && (
                  <div className="flex justify-between text-zinc-400">
                    <span>Included Accessories:</span>
                    <span className="font-semibold text-emerald-400">No Charge (PKR 0)</span>
                  </div>
                )}
                <div className="flex justify-between text-zinc-400">
                  <span>Advance Received:</span>
                  <span className="font-semibold text-emerald-400">-{formatPKR(advancePaid)}</span>
                </div>
                <div className="flex justify-between text-amber-300 font-bold pt-1 border-t border-zinc-800">
                  <span>Balance Due at Handover:</span>
                  <span>{formatPKR(remainingBalance)}</span>
                </div>
                <div className="flex justify-between text-zinc-400 text-[10px]">
                  <span>Security Escrow:</span>
                  <span className="text-zinc-300 font-mono">
                    {securityChoice === 'at_pickup'
                      ? 'Decide at Pickup (ID Card / Cash)'
                      : securityChoice === 'id_card'
                      ? `ID Card (${idCardType})`
                      : `${formatPKR(securityDepositAmount)}${collectCashAtBooking ? ' (Paid)' : ' (Due at Pickup)'}`}
                  </span>
                </div>
              </div>

          <SchemeWorkerField value={schemeWorker} onChange={setSchemeWorker} />
              <button
                type="submit"
                disabled={isSubmitting || !isAvailable}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] py-3 text-xs font-bold text-black shadow-lg hover:brightness-110 active:scale-[0.99] transition disabled:opacity-50 cursor-pointer"
              >
                <span>Confirm Booking &amp; Generate Advance Receipt</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </form>

      {createdBooking && (
        <InvoiceModal
          isOpen={showInvoiceModal}
          onClose={() => {
            setShowInvoiceModal(false);
            if (onBookingCreated) {
              onBookingCreated(createdBooking.id);
            } else {
              setActiveTab('bookings');
            }
          }}
          docType="booking_confirmation"
          booking={createdBooking}
        />
      )}

      {/* Per-Dress Booked Dates Inspector Modal */}
      {inspectProductDatesId && (() => {
        const inspectedProduct = products.find((p) => p.id === inspectProductDatesId);
        const dressReservations = productBookingsMap.get(inspectProductDatesId) || [];
        if (!inspectedProduct) return null;

        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
            onClick={() => setInspectProductDatesId(null)}
          >
            <div
              className="w-full max-w-lg rounded-2xl border border-[#C5A85C]/40 bg-[#141518] shadow-2xl overflow-hidden text-xs text-white"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-800 bg-[#18191D]">
                <div className="flex items-center gap-3 min-w-0">
                  <CloudImage
                    src={inspectedProduct.images?.[0]}
                    alt={inspectedProduct.name}
                    className="w-11 h-11 rounded-lg object-cover border border-zinc-700 shrink-0"
                  />
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#DFCA95] font-cinzel block">
                      Dress Booking Dates
                    </span>
                    <h3 className="text-sm font-bold text-white truncate">
                      {inspectedProduct.name}{' '}
                      {inspectedProduct.sku ? (
                        <span className="font-mono text-[11px] font-normal text-zinc-400">
                          ({inspectedProduct.sku})
                        </span>
                      ) : null}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectProductDatesId(null)}
                  className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 space-y-3 max-h-[65vh] overflow-y-auto">
                <div className="flex items-center justify-between text-[11px] text-zinc-400 pb-2 border-b border-zinc-800">
                  <span>
                    Currently checking: <strong className="text-white">{formatShortDate(rentalStartDate)} → {formatShortDate(expectedReturnDate)}</strong>
                  </span>
                  <span>Stock: {inspectedProduct.availableQuantity} pc(s)</span>
                </div>

                {dressReservations.length === 0 ? (
                  <p className="py-6 text-center text-zinc-400">
                    This dress has no active or upcoming reservations.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {dressReservations.map((b) => {
                      const isOverlap = rangesOverlap(
                        rentalStartDate,
                        expectedReturnDate,
                        b.rentalStartDate,
                        b.expectedReturnDate
                      );
                      return (
                        <div
                          key={b.id}
                          className={`rounded-xl border p-3 space-y-2 ${
                            isOverlap
                              ? 'border-rose-500/40 bg-rose-950/20'
                              : 'border-zinc-800 bg-zinc-900/70'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <span className="font-mono font-bold text-[#DFCA95]">
                                {b.bookingNumber}
                              </span>
                              <span className="mx-2 text-zinc-600">•</span>
                              <span className="font-bold text-white">{b.customerName}</span>
                              <span className="ml-2 text-zinc-400 font-mono text-[10px]">
                                {b.customerPhone}
                              </span>
                            </div>
                            <span
                              className={`text-[10px] font-bold uppercase ${
                                isOverlap ? 'text-rose-400' : 'text-zinc-400'
                              }`}
                            >
                              {isOverlap ? 'Conflicts with selected dates' : b.status.replace(/_/g, ' ')}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-zinc-800/80 text-[11px] tabular-nums">
                            <div>
                              <span className="block text-[10px] text-zinc-500">Rental Start</span>
                              <strong className="text-zinc-200">{formatShortDate(b.rentalStartDate)}</strong>
                            </div>
                            <div>
                              <span className="block text-[10px] text-zinc-500">Pickup</span>
                              <strong className="text-zinc-200">{formatShortDate(b.deliveryDate)}</strong>
                            </div>
                            <div>
                              <span className="block text-[10px] text-amber-400">Event Day</span>
                              <strong className="text-amber-300">{formatShortDate(b.eventDate)}</strong>
                            </div>
                            <div>
                              <span className="block text-[10px] text-zinc-500">Expected Return</span>
                              <strong className="text-white">{formatShortDate(b.expectedReturnDate)}</strong>
                            </div>
                          </div>

                          <div className="flex justify-end pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                applyDatesAfterReturn(b.expectedReturnDate);
                                setInspectProductDatesId(null);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-[#C5A85C]/40 bg-[#C5A85C]/15 hover:bg-[#C5A85C]/25 text-[11px] font-bold text-[#DFCA95] transition cursor-pointer"
                            >
                              Set Dates Starting {formatShortDate(addDaysToDateStr(b.expectedReturnDate, 1))}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
