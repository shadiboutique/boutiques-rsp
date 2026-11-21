import React, { useEffect, useMemo, useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { Booking, BookingLineItem, DressMeasurements, OutfitAccessory } from '../types';
import {
  X,
  Calendar,
  User,
  Shirt,
  DollarSign,
  CheckCircle2,
  Ruler,
  Plus,
  Minus,
  AlertCircle,
  Save,
  Trash2,
} from 'lucide-react';

interface EditBookingModalProps {
  isOpen: boolean;
  booking: Booking | null;
  onClose: () => void;
  onSaved?: (updated: Booking) => void;
}

export const EditBookingModal: React.FC<EditBookingModalProps> = ({
  isOpen,
  booking,
  onClose,
  onSaved,
}) => {
  const {
    products,
    bookings,
    updateBooking,
    getCategoryAccessories,
    getAvailableQuantityForDates,
    isProductAvailable,
    getBookingItemsList,
    addListValue,
    getBookingRentalPaid,
    formatPKR,
  } = useBoutique();

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');

  const [bookingItems, setBookingItems] = useState<BookingLineItem[]>([]);
  const [addItemProductId, setAddItemProductId] = useState('');

  const [rentalStartDate, setRentalStartDate] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [expectedReturnDate, setExpectedReturnDate] = useState('');

  const [negotiatedRentalPrice, setNegotiatedRentalPrice] = useState(0);
  const [additionalCharges, setAdditionalCharges] = useState(0);
  const [discount, setDiscount] = useState(0);

  const [accessories, setAccessories] = useState<OutfitAccessory[]>([]);
  const [customAccName, setCustomAccName] = useState('');
  const [customAccPrintName, setCustomAccPrintName] = useState('');
  const [saveCustomAccToList, setSaveCustomAccToList] = useState(true);

  const [measurements, setMeasurements] = useState<DressMeasurements>({ unit: 'inches' });
  const [notes, setNotes] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !booking) return;
    setCustomerName(booking.customerName || '');
    setCustomerPhone(booking.customerPhone || '');
    setCustomerWhatsapp(booking.customerWhatsapp || '');
    setCustomerAddress(booking.customerAddress || '');

    const targetProd = products.find((p) => p.id === booking.productId);
    const initialItems: BookingLineItem[] =
      booking.items && booking.items.length > 0
        ? booking.items.map((it) => ({ ...it }))
        : [
            {
              productId: booking.productId,
              productName: booking.productName || targetProd?.name || 'Bridal Dress',
              productImage: booking.productImage || targetProd?.images?.[0] || '',
              category: targetProd?.category,
              subcategory: targetProd?.subcategory,
              size: targetProd?.size,
              color: targetProd?.color,
              quantity: Math.max(1, booking.quantity || 1),
              defaultRentalPrice: booking.defaultRentalPrice || targetProd?.defaultRentalPrice || 0,
              negotiatedRentalPrice: booking.negotiatedRentalPrice || 0,
            },
          ];
    setBookingItems(initialItems);
    const firstNonAdded = products.find(
      (p) => p.availableFor !== 'sale_only' && !initialItems.some((it) => it.productId === p.id)
    );
    setAddItemProductId(firstNonAdded?.id || '');

    setRentalStartDate(booking.rentalStartDate || '');
    setDeliveryDate(booking.deliveryDate || '');
    setEventDate(booking.eventDate || '');
    setExpectedReturnDate(booking.expectedReturnDate || '');

    setNegotiatedRentalPrice(booking.negotiatedRentalPrice || 0);
    setAdditionalCharges(booking.additionalCharges || 0);
    setDiscount(booking.discount || 0);

    const baseCategoryAccs = getCategoryAccessories(targetProd?.category || 'LEHENGA');
    const existingAccs = booking.accessories || [];
    const existingMap = new Map(existingAccs.map((a) => [a.name.toLowerCase(), a]));
    const merged: OutfitAccessory[] = baseCategoryAccs.map((ba) => {
      const match = existingMap.get(ba.name.toLowerCase());
      return match ? { ...match, price: 0 } : { ...ba, price: 0, isIncluded: false };
    });
    existingAccs.forEach((ea) => {
      if (!merged.some((m) => m.name.toLowerCase() === ea.name.toLowerCase())) {
        merged.push({ ...ea, price: 0 });
      }
    });
    setAccessories(merged);

    setMeasurements(booking.measurements || { unit: 'inches' });
    setNotes(booking.notes || '');
    setErrorMsg(null);
  }, [isOpen, booking, products, getCategoryAccessories]);

  const rentalEligibleProducts = useMemo(
    () =>
      products.filter(
        (p) =>
          p.availableFor !== 'sale_only' ||
          p.id === booking?.productId ||
          booking?.items?.some((it) => it.productId === p.id)
      ),
    [products, booking?.productId, booking?.items]
  );

  if (!isOpen || !booking) return null;

  const totalPaidSoFar = getBookingRentalPaid(booking.id);

  const newTotalPayable = Math.max(
    0,
    (Number(negotiatedRentalPrice) || 0) + (Number(additionalCharges) || 0) - (Number(discount) || 0)
  );
  const newRemainingBalance = Math.max(0, newTotalPayable - totalPaidSoFar);

  const dateAvailable =
    bookingItems.length > 0 &&
    bookingItems.every((item) =>
      isProductAvailable(item.productId, rentalStartDate, expectedReturnDate, booking.id, item.quantity)
    );

  const syncNegotiatedFromItems = (nextItems: BookingLineItem[]) => {
    const sum = nextItems.reduce((s, it) => s + (Number(it.negotiatedRentalPrice) || 0), 0);
    setNegotiatedRentalPrice(sum);
  };

  const handleAddItemToEditBooking = () => {
    if (!addItemProductId) return;
    if (bookingItems.some((it) => it.productId === addItemProductId)) return;
    const prod = products.find((p) => p.id === addItemProductId);
    if (!prod) return;
    const nextItems: BookingLineItem[] = [
      ...bookingItems,
      {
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
      },
    ];
    setBookingItems(nextItems);
    syncNegotiatedFromItems(nextItems);

    const catAccs = getCategoryAccessories(prod.category);
    setAccessories((prev) => {
      const seen = new Set(prev.map((a) => a.name.toLowerCase()));
      const additions = catAccs
        .filter((a) => !seen.has(a.name.toLowerCase()))
        .map((a) => ({ ...a, price: 0 }));
      return [...prev, ...additions];
    });

    const nextCandidate = rentalEligibleProducts.find(
      (p) => !nextItems.some((it) => it.productId === p.id)
    );
    setAddItemProductId(nextCandidate?.id || '');
  };

  const handleEditItemQty = (prodId: string, nextQtyRaw: number) => {
    const prod = products.find((p) => p.id === prodId);
    const freeQty = getAvailableQuantityForDates(prodId, rentalStartDate, expectedReturnDate, booking.id);
    const maxQty = Math.max(1, freeQty || prod?.availableQuantity || 1);
    const nextQty = Math.max(1, Math.min(maxQty, Math.floor(nextQtyRaw || 1)));
    const nextItems = bookingItems.map((it) => {
      if (it.productId !== prodId) return it;
      const prevQty = Math.max(1, it.quantity || 1);
      if (nextQty === prevQty) return it;
      const unitRate = it.negotiatedRentalPrice / prevQty;
      return {
        ...it,
        quantity: nextQty,
        negotiatedRentalPrice: Math.round(unitRate * nextQty),
      };
    });
    setBookingItems(nextItems);
    syncNegotiatedFromItems(nextItems);
  };

  const handleEditItemRate = (prodId: string, rate: number) => {
    const nextItems = bookingItems.map((it) =>
      it.productId === prodId ? { ...it, negotiatedRentalPrice: Math.max(0, Number(rate) || 0) } : it
    );
    setBookingItems(nextItems);
    syncNegotiatedFromItems(nextItems);
  };

  const handleRemoveEditItem = (prodId: string) => {
    if (bookingItems.length <= 1) return;
    const nextItems = bookingItems.filter((it) => it.productId !== prodId);
    setBookingItems(nextItems);
    syncNegotiatedFromItems(nextItems);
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
          id: 'acc-edit-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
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

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!customerName.trim() || !customerPhone.trim()) {
      setErrorMsg('Customer name and phone number are required.');
      return;
    }

    if (!['returned', 'cancelled'].includes(booking.status) && !dateAvailable) {
      const badItem = bookingItems.find(
        (it) => !isProductAvailable(it.productId, rentalStartDate, expectedReturnDate, booking.id, it.quantity)
      );
      const freeForBad = badItem
        ? getAvailableQuantityForDates(badItem.productId, rentalStartDate, expectedReturnDate, booking.id)
        : 0;
      setErrorMsg(
        badItem && freeForBad > 0
          ? `"${badItem.productName}" only has ${freeForBad} piece(s) free for these dates.`
          : `"${badItem?.productName || 'Selected dress'}" is already booked on these dates. Choose different dates or remove the conflicting outfit.`
      );
      return;
    }

    setIsSaving(true);
    try {
      const nextStatus = ['rented_out', 'returned', 'overdue', 'cancelled'].includes(booking.status)
        ? booking.status
        : newRemainingBalance === 0
        ? 'fully_paid'
        : totalPaidSoFar > 0
        ? 'partially_paid'
        : 'confirmed';

      const primary = bookingItems[0];
      const totalPieces = bookingItems.reduce((s, i) => s + Math.max(1, i.quantity || 1), 0);
      const summaryProductName = bookingItems
        .map((i) => (i.quantity > 1 ? `${i.quantity}x ${i.productName}` : i.productName))
        .join(' + ');
      const totalDefaultPrice = bookingItems.reduce(
        (s, i) => s + (i.defaultRentalPrice || 0) * Math.max(1, i.quantity || 1),
        0
      );

      const updates: Partial<Booking> = {
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        customerWhatsapp: customerWhatsapp.trim() || customerPhone.trim(),
        customerAddress: customerAddress.trim(),
        productId: primary?.productId || booking.productId,
        productName: summaryProductName || booking.productName,
        productImage: primary?.productImage || booking.productImage,
        defaultRentalPrice: totalDefaultPrice || booking.defaultRentalPrice,
        quantity: Math.max(1, totalPieces),
        items: bookingItems,
        rentalStartDate,
        deliveryDate,
        eventDate,
        expectedReturnDate,
        negotiatedRentalPrice: Number(negotiatedRentalPrice) || 0,
        additionalCharges: Number(additionalCharges) || 0,
        discount: Number(discount) || 0,
        remainingBalance: newRemainingBalance,
        status: nextStatus,
        accessories: accessories.map((a) => ({ ...a, price: 0 })),
        measurements,
        notes: notes.trim(),
      };

      await updateBooking(booking.id, updates);
      onSaved?.({ ...booking, ...updates });
      onClose();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to update booking.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-5 overflow-y-auto">
      <div className="w-full max-w-3xl rounded-2xl border border-[#D4AF37]/40 bg-[#141518] shadow-2xl overflow-hidden my-auto text-xs text-white">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-[#18191D]">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4AF37] font-cinzel block">
              Edit Rental Booking
            </span>
            <h3 className="text-base font-bold font-cinzel text-white mt-0.5">
              {booking.bookingNumber} • {booking.customerName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 sm:p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          {errorMsg && (
            <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. Customer Details */}
          <div className="p-4 rounded-xl border border-zinc-800 bg-[#18191E] space-y-3">
            <div className="flex items-center gap-2 text-[#F1D78A] font-bold uppercase font-cinzel text-[11px]">
              <User className="w-3.5 h-3.5" />
              <span>Client Information</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-zinc-400 mb-1">Client Full Name *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Phone Number *</label>
                <input
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">WhatsApp Number</label>
                <input
                  type="tel"
                  value={customerWhatsapp}
                  onChange={(e) => setCustomerWhatsapp(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Address</label>
                <input
                  type="text"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* 2. Outfits in Booking, Quantities & Schedule Dates */}
          <div className="p-4 rounded-xl border border-zinc-800 bg-[#18191E] space-y-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#F1D78A] font-bold uppercase font-cinzel text-[11px]">
                <Shirt className="w-3.5 h-3.5" />
                <span>Outfits in Booking ({bookingItems.length}) &amp; Rental Dates</span>
              </div>
              {!['returned', 'cancelled'].includes(booking.status) && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    dateAvailable
                      ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                      : 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                  }`}
                >
                  {dateAvailable ? 'All Items Free for Dates' : 'Dates Overlap / Stock Unavailable'}
                </span>
              )}
            </div>

            {/* Booked Items List */}
            <div className="space-y-2">
              {bookingItems.map((item) => {
                const prod = products.find((p) => p.id === item.productId);
                const freeForItem = getAvailableQuantityForDates(
                  item.productId,
                  rentalStartDate,
                  expectedReturnDate,
                  booking.id
                );
                const maxQty = Math.max(1, freeForItem || prod?.availableQuantity || 1);
                const itemOk = isProductAvailable(
                  item.productId,
                  rentalStartDate,
                  expectedReturnDate,
                  booking.id,
                  item.quantity
                );

                const otherBookingsForDress = bookings
                  .filter(
                    (other) =>
                      other.id !== booking.id &&
                      !['cancelled', 'returned'].includes(other.status) &&
                      getBookingItemsList(other).some((it) => it.productId === item.productId)
                  )
                  .sort((a, b) => (a.rentalStartDate || '').localeCompare(b.rentalStartDate || ''));

                return (
                  <div
                    key={item.productId}
                    className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-2.5 rounded-xl border ${
                      itemOk ? 'border-zinc-700/80 bg-zinc-900/70' : 'border-rose-500/50 bg-rose-950/20'
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <p className="font-bold text-white truncate">{item.productName}</p>
                      <p className="text-[10px] text-zinc-400">
                        {item.category || prod?.category} • {freeForItem} free for dates
                      </p>
                      {otherBookingsForDress.length > 0 && (
                        <p className="text-[10px] font-mono text-amber-300/90">
                          Booked Dates:{' '}
                          {otherBookingsForDress
                            .map((ob) => `${ob.bookingNumber} (${ob.rentalStartDate} → ${ob.expectedReturnDate})`)
                            .join(' • ')}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="inline-flex items-center rounded-lg border border-zinc-700 bg-zinc-900 overflow-hidden">
                        <button
                          type="button"
                          onClick={() => handleEditItemQty(item.productId, item.quantity - 1)}
                          disabled={item.quantity <= 1}
                          className="p-1.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2 font-mono font-bold text-xs text-[#DFCA95]">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => handleEditItemQty(item.productId, item.quantity + 1)}
                          disabled={item.quantity >= maxQty}
                          className="p-1.5 text-zinc-300 hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <input
                        type="number"
                        min={0}
                        value={item.negotiatedRentalPrice}
                        onChange={(e) => handleEditItemRate(item.productId, Number(e.target.value))}
                        className="w-24 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-right font-mono font-bold text-xs text-[#F1D78A]"
                        title="Item agreed rate"
                      />

                      {bookingItems.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveEditItem(item.productId)}
                          className="p-1.5 rounded-lg border border-zinc-800 text-zinc-400 hover:text-rose-400 cursor-pointer"
                          title="Remove outfit"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add Another Dress to Booking */}
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={addItemProductId}
                onChange={(e) => setAddItemProductId(e.target.value)}
                className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white focus:border-[#D4AF37] focus:outline-none cursor-pointer"
              >
                <option value="">-- Add another dress (Lehenga, Maxi, Sherwani, Mehndi...) --</option>
                {rentalEligibleProducts
                  .filter((p) => !bookingItems.some((it) => it.productId === p.id))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.category} • {p.size}) — {formatPKR(p.defaultRentalPrice)}
                    </option>
                  ))}
              </select>
              <button
                type="button"
                disabled={!addItemProductId}
                onClick={handleAddItemToEditBooking}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-[#D4AF37]/20 border border-[#D4AF37]/50 text-[#F1D78A] hover:bg-[#D4AF37]/30 px-3.5 py-2 font-bold disabled:opacity-40 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Outfit</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-zinc-400 mb-1 flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-[#D4AF37]" /> Start Date
                </label>
                <input
                  type="date"
                  required
                  value={rentalStartDate}
                  onChange={(e) => setRentalStartDate(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Pickup Date</label>
                <input
                  type="date"
                  required
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Event Date</label>
                <input
                  type="date"
                  required
                  value={eventDate}
                  onChange={(e) => setEventDate(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-amber-300"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Return Date</label>
                <input
                  type="date"
                  required
                  value={expectedReturnDate}
                  onChange={(e) => setExpectedReturnDate(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                />
              </div>
            </div>
          </div>

          {/* 3. Negotiated Pricing */}
          <div className="p-4 rounded-xl border border-zinc-800 bg-[#18191E] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#F1D78A] font-bold uppercase font-cinzel text-[11px]">
                <DollarSign className="w-3.5 h-3.5" />
                <span>Agreed Rate &amp; Balance Recalculation</span>
              </div>
              <span className="text-[11px] text-emerald-400 font-semibold">
                Already Paid: {formatPKR(totalPaidSoFar)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-zinc-400 mb-1">Agreed Rental Fee (PKR)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={negotiatedRentalPrice}
                  onChange={(e) => setNegotiatedRentalPrice(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#D4AF37]/40 bg-zinc-900 p-2.5 text-[#F1D78A] font-bold"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Additional Charges</label>
                <input
                  type="number"
                  min={0}
                  value={additionalCharges}
                  onChange={(e) => setAdditionalCharges(Number(e.target.value))}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white"
                />
              </div>
              <div>
                <label className="block text-zinc-400 mb-1">Courtesy Discount</label>
                <input
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(Number(e.target.value))}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-emerald-400"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-black/50 border border-zinc-800 text-xs">
              <span className="text-zinc-400">
                Updated Net Total: <strong className="text-white">{formatPKR(newTotalPayable)}</strong>
              </span>
              <span className="text-amber-300 font-bold">
                Updated Pending Balance: {formatPKR(newRemainingBalance)}
              </span>
            </div>
          </div>

          {/* 4. Accessories & Custom Invoice Items */}
          <div className="p-4 rounded-xl border border-zinc-800 bg-[#18191E] space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#F1D78A] font-bold uppercase font-cinzel text-[11px]">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Accessories &amp; Custom Invoice Items</span>
              </div>
              <span className="text-[10px] text-emerald-400 font-bold uppercase">No Charge (PKR 0)</span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {accessories.map((acc) => (
                <label
                  key={acc.id}
                  className={`flex items-center gap-2 p-2 rounded-lg border cursor-pointer transition ${
                    acc.isIncluded
                      ? 'bg-[#D4AF37]/10 border-[#D4AF37]/50 text-white'
                      : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={acc.isIncluded}
                    onChange={() =>
                      setAccessories((prev) =>
                        prev.map((a) =>
                          a.id === acc.id ? { ...a, price: 0, isIncluded: !a.isIncluded } : a
                        )
                      )
                    }
                    className="rounded border-zinc-700 text-[#D4AF37]"
                  />
                  <span className="truncate">{acc.name}</span>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 pt-1">
              <input
                type="text"
                value={customAccName}
                onChange={(e) => setCustomAccName(e.target.value)}
                placeholder="Add custom item (Double Dupatta, Face Veil...)"
                className="sm:col-span-5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                value={customAccPrintName}
                onChange={(e) => setCustomAccPrintName(e.target.value)}
                placeholder="Name for print (optional)"
                className="sm:col-span-4 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white"
              />
              <button
                type="button"
                onClick={handleAddCustomAccessory}
                className="sm:col-span-3 flex items-center justify-center gap-1 rounded-lg bg-[#D4AF37] text-black font-bold px-3 py-2 cursor-pointer"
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
                className="rounded border-zinc-700 text-[#D4AF37]"
              />
              <span>Save new custom item to Collection Setup → List of Values</span>
            </label>
          </div>

          {/* 5. Measurements & Notes */}
          <div className="p-4 rounded-xl border border-zinc-800 bg-[#18191E] space-y-3">
            <div className="flex items-center gap-2 text-[#F1D78A] font-bold uppercase font-cinzel text-[11px]">
              <Ruler className="w-3.5 h-3.5" />
              <span>Fitting Measurements &amp; Booking Notes</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>
                <span className="text-[10px] text-zinc-400 block">Chest</span>
                <input
                  type="number"
                  value={measurements.chest || ''}
                  onChange={(e) => setMeasurements({ ...measurements, chest: parseFloat(e.target.value) || 0 })}
                  className="w-full rounded-lg bg-zinc-900 border border-zinc-700 p-2 text-white"
                />
              </div>
              <div>
                <span className="text-[10px] text-zinc-400 block">Waist</span>
                <input
                  type="number"
                  value={measurements.waist || ''}
                  onChange={(e) => setMeasurements({ ...measurements, waist: parseFloat(e.target.value) || 0 })}
                  className="w-full rounded-lg bg-zinc-900 border border-zinc-700 p-2 text-white"
                />
              </div>
              <div>
                <span className="text-[10px] text-zinc-400 block">Shoulder</span>
                <input
                  type="number"
                  value={measurements.shoulder || ''}
                  onChange={(e) => setMeasurements({ ...measurements, shoulder: parseFloat(e.target.value) || 0 })}
                  className="w-full rounded-lg bg-zinc-900 border border-zinc-700 p-2 text-white"
                />
              </div>
              <div>
                <span className="text-[10px] text-zinc-400 block">Sleeve</span>
                <input
                  type="number"
                  value={measurements.sleeveLength || ''}
                  onChange={(e) => setMeasurements({ ...measurements, sleeveLength: parseFloat(e.target.value) || 0 })}
                  className="w-full rounded-lg bg-zinc-900 border border-zinc-700 p-2 text-white"
                />
              </div>
              <div>
                <span className="text-[10px] text-zinc-400 block">Length</span>
                <input
                  type="number"
                  value={measurements.lehengaLength || ''}
                  onChange={(e) => setMeasurements({ ...measurements, lehengaLength: parseFloat(e.target.value) || 0 })}
                  className="w-full rounded-lg bg-zinc-900 border border-zinc-700 p-2 text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-zinc-400 mb-1">Booking Notes / Alteration Instructions</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white resize-none"
              />
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex justify-end gap-2.5 pt-2 border-t border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-zinc-700 text-zinc-300 hover:text-white font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] text-black font-bold hover:brightness-110 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? 'Saving...' : 'Save Booking Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
