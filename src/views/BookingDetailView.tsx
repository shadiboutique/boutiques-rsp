import React, { useEffect, useMemo, useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { Booking, BookingStatus, Payment } from '../types';
import { InvoiceModal, InvoiceDocType } from '../components/InvoiceModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { EditBookingModal } from '../components/EditBookingModal';
import { getKarachiDateString } from '../lib/dateUtils';
import {
  ArrowLeft,
  Printer,
  Share2,
  Flower2,
  Edit3,
  XCircle,
  Banknote,
  Shield,
  Lock,
  Unlock,
  CheckCircle2,
  RotateCcw,
  Trash2,
  ShoppingBag,
  ArrowRight,
  Search,
  AlertTriangle,
  CreditCard,
  X,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface BookingDetailViewProps {
  bookingId: string;
  onBack: () => void;
  onOpenInventory?: () => void;
}

export const BookingDetailView: React.FC<BookingDetailViewProps> = ({
  bookingId,
  onBack,
  onOpenInventory,
}) => {
  const {
    bookings,
    products,
    payments,
    settings,
    currentUser,
    collectPayment,
    savePickupSecurity,
    markBookingPickedUp,
    processReturn,
    updateBooking,
    deleteBooking,
    getBookingCashSecurityHeld,
    getBookingRentalPaid,
    formatPKR,
    generateWhatsAppLink,
  } = useBoutique();

  const booking = bookings.find((b) => b.id === bookingId);
  const product = products.find((p) => p.id === booking?.productId);

  const todayStr = getKarachiDateString();

  // Invoice Modal
  const [invoiceDocType, setInvoiceDocType] = useState<InvoiceDocType>('booking_confirmation');
  const [invoicePayment, setInvoicePayment] = useState<Payment | undefined>(undefined);
  const [isInvoiceOpen, setIsInvoiceOpen] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Table search
  const [itemSearch, setItemSearch] = useState('');

  // Counter Payment state
  const [payAmount, setPayAmount] = useState<number>(booking?.remainingBalance || 0);
  const [payMethod, setPayMethod] = useState<Payment['method']>('cash');
  const [payAccount, setPayAccount] = useState<string>('Cash on hand');
  const [payRef, setPayRef] = useState<string>('');
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);

  // Counter Security state
  const [holdOriginalIdCard, setHoldOriginalIdCard] = useState<boolean>(
    Boolean(booking?.holdOriginalIdCard || (booking?.securityType === 'id_card' && booking?.idCardStatus !== 'not_used'))
  );
  const [idCardType, setIdCardType] = useState<string>(booking?.idCardType || 'CNIC');
  const [idCardNumberMasked, setIdCardNumberMasked] = useState<string>(booking?.idCardNumberMasked || '');
  const [idCardHolderName, setIdCardHolderName] = useState<string>(
    booking?.idCardHolderName || booking?.verifiedCustomerName || booking?.customerName || ''
  );
  const [cashSecurityToCollect, setCashSecurityToCollect] = useState<string>('');
  const [secMethod, setSecMethod] = useState<Payment['method']>('cash');
  const [secReceivedInto, setSecReceivedInto] = useState<string>('Cash on hand');
  const [isSavingSecurity, setIsSavingSecurity] = useState(false);

  // Handover note
  const [dressConditionAtHandover, setDressConditionAtHandover] = useState<string>('Pristine / Steamed & Inspected');
  const [isPickingUp, setIsPickingUp] = useState(false);

  // Return & Settle state
  const [actualReturnDate, setActualReturnDate] = useState<string>(todayStr);
  const [damageDeduction, setDamageDeduction] = useState<number>(0);
  const [damageNotes, setDamageNotes] = useState<string>('');
  const [lateFees, setLateFees] = useState<number>(0);
  const [refundMethod, setRefundMethod] = useState<Payment['method']>('cash');
  const [refundFrom, setRefundFrom] = useState<string>('Cash on hand');
  const [damagePaymentMethod, setDamagePaymentMethod] = useState<Payment['method']>('cash');
  const [confirmIdReturned, setConfirmIdReturned] = useState<boolean>(false);
  const [confirmCashReturned, setConfirmCashReturned] = useState<boolean>(false);
  const [isReturning, setIsReturning] = useState(false);

  // Edit Rental Modal
  const [isEditOpen, setIsEditOpen] = useState(false);

  // Cancel & Delete dialogs
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Keep local form defaults synced when booking changes
  useEffect(() => {
    if (!booking) return;
    const netPay = Math.max(0, (booking.negotiatedRentalPrice || 0) + (booking.additionalCharges || 0) - (booking.discount || 0));
    const paidSum = getBookingRentalPaid(booking.id);
    setPayAmount(Math.max(0, netPay - paidSum));
    setHoldOriginalIdCard(
      Boolean(booking.holdOriginalIdCard || (booking.securityType === 'id_card' && booking.idCardStatus !== 'not_used'))
    );
    setIdCardType(booking.idCardType || 'CNIC');
    setIdCardNumberMasked(booking.idCardNumberMasked || '');
    setIdCardHolderName(booking.idCardHolderName || booking.verifiedCustomerName || booking.customerName || '');

    // Default Late Return Fee to 0 (staff may enter a custom charge manually if needed)
    setLateFees(0);
  }, [booking?.id, booking?.remainingBalance, booking?.status, payments]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(t);
  }, [toast]);

  const bookingPayments = useMemo(
    () => payments.filter((p) => p.bookingId === bookingId),
    [payments, bookingId]
  );

  const cashSecurityHeld = booking ? getBookingCashSecurityHeld(booking.id) : 0;

  const bookingLineItems = useMemo(() => {
    if (!booking) return [];
    if (booking.items && booking.items.length > 0) return booking.items;
    return [
      {
        productId: booking.productId,
        productName: booking.productName,
        productImage: booking.productImage,
        category: product?.category,
        subcategory: product?.subcategory,
        size: product?.size,
        color: product?.color,
        quantity: booking.quantity || 1,
        defaultRentalPrice: booking.defaultRentalPrice,
        negotiatedRentalPrice: booking.negotiatedRentalPrice,
      },
    ];
  }, [booking, product]);

  const filteredRows = useMemo(() => {
    if (!booking) return [];
    const base = bookingLineItems.map((item, idx) => {
      const itemProd = products.find((p) => p.id === item.productId);
      const cat = item.category || itemProd?.category;
      const subcat = item.subcategory || itemProd?.subcategory;
      const sz = item.size || itemProd?.size;
      const col = item.color || itemProd?.color;
      return {
        title: item.productName,
        sub: cat ? `${cat}${subcat ? ` • ${subcat}` : ''}` : 'Bridal Ensemble',
        sizeColor: sz || col ? `${sz || '—'} / ${col || '—'}` : '—',
        qty: item.quantity || 1,
        fee: item.negotiatedRentalPrice,
        deposit: idx === 0 ? cashSecurityHeld : null,
      };
    });
    if (!itemSearch.trim()) return base;
    const q = itemSearch.trim().toLowerCase();
    return base.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.sub.toLowerCase().includes(q) ||
        r.sizeColor.toLowerCase().includes(q)
    );
  }, [booking, bookingLineItems, products, cashSecurityHeld, itemSearch]);

  if (!booking) {
    return (
      <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-10 text-center space-y-4">
        <p className="text-sm text-zinc-300">This booking record could not be found or was deleted.</p>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2 text-xs font-bold text-black cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Bookings</span>
        </button>
      </div>
    );
  }

  const netRentalPayable = Math.max(
    0,
    (booking.negotiatedRentalPrice || 0) + (booking.additionalCharges || 0) - (booking.discount || 0)
  );
  const totalRentalPaid = getBookingRentalPaid(booking.id);
  const effectiveRemainingBalance =
    booking.status === 'cancelled'
      ? booking.remainingBalance
      : Math.max(0, netRentalPayable - totalRentalPaid);

  const isPrePickup = !['rented_out', 'returned', 'cancelled'].includes(booking.status);
  const isOutWithCustomer = booking.status === 'rented_out' || booking.status === 'overdue';
  const isReturned = booking.status === 'returned';
  const isCancelled = booking.status === 'cancelled';

  const hasIdCardSelected = Boolean(booking.holdOriginalIdCard);
  const isBalanceSettled = effectiveRemainingBalance <= 0;
  const isSecurityReady = hasIdCardSelected || cashSecurityHeld > 0;
  const canMarkPickedUp = isPrePickup && isBalanceSettled && isSecurityReady;

  // Return & Settle calculations
  const totalReturnCharges = Math.max(0, Number(damageDeduction) || 0) + Math.max(0, Number(lateFees) || 0);
  const netCashRefund = Math.max(0, cashSecurityHeld - totalReturnCharges);
  const extraChargesToCollect = Math.max(0, totalReturnCharges - cashSecurityHeld);

  const idCardWasHeld = Boolean(
    booking.holdOriginalIdCard ||
      booking.idCardStatus === 'held_by_studio' ||
      (booking.securityType === 'id_card' && booking.idCardStatus !== 'not_used')
  );
  const requiresIdReturnCheck = idCardWasHeld;
  const requiresCashReturnCheck = cashSecurityHeld > 0;
  const canMarkReturned =
    isOutWithCustomer &&
    (!requiresIdReturnCheck || confirmIdReturned) &&
    (!requiresCashReturnCheck || confirmCashReturned);

  const getStatusBadge = (status: BookingStatus) => {
    switch (status) {
      case 'confirmed':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">Confirmed</span>;
      case 'partially_paid':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">Partially Paid</span>;
      case 'fully_paid':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">Fully Paid</span>;
      case 'ready_for_pickup':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">Ready for Pickup</span>;
      case 'rented_out':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#D4AF37]/20 text-[#F1D78A] border border-[#D4AF37]/40">Picked Up / Rented Out</span>;
      case 'returned':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-600/20 text-emerald-300 border border-emerald-500/40">Returned &amp; Settled</span>;
      case 'overdue':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse">Overdue</span>;
      case 'cancelled':
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-zinc-800 text-zinc-400 border border-zinc-700">Cancelled</span>;
      default:
        return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-zinc-800 text-zinc-300">{status}</span>;
    }
  };

  const getIdSecurityLabel = () => {
    if (booking.idCardStatus === 'returned') return { text: 'Returned to customer', tone: 'text-emerald-400' };
    if (booking.idCardStatus === 'held_by_studio' || (isOutWithCustomer && idCardWasHeld)) {
      return { text: 'Held by studio', tone: 'text-amber-300 font-bold' };
    }
    if (booking.holdOriginalIdCard || booking.idCardStatus === 'expected_at_pickup') {
      return { text: 'Expected at pickup', tone: 'text-sky-300 font-semibold' };
    }
    return { text: 'Not used', tone: 'text-zinc-400' };
  };

  const idSecInfo = getIdSecurityLabel();

  const defaultDocTypeForStatus = (): InvoiceDocType => {
    if (isReturned) return cashSecurityHeld > 0 ? 'security_refund_receipt' : 'return_receipt';
    if (isOutWithCustomer) return 'handover_receipt';
    if (booking.remainingBalance === 0) return 'final_payment_receipt';
    return 'booking_confirmation';
  };

  const handleOpenInvoice = (docType?: InvoiceDocType, pay?: Payment) => {
    setInvoiceDocType(docType || defaultDocTypeForStatus());
    setInvoicePayment(pay);
    setIsInvoiceOpen(true);
  };

  const handleRecordCounterPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (payAmount <= 0 || effectiveRemainingBalance <= 0) return;
    setIsRecordingPayment(true);
    try {
      const res = await collectPayment({
        targetType: 'booking',
        targetId: booking.id,
        amount: Number(payAmount),
        method: payMethod,
        account: payAccount,
        transactionRef: payRef.trim() || undefined,
        notes: `Counter payment (${payAccount}) for ${booking.bookingNumber}`,
      });
      if (res.success) {
        setPayRef('');
        setToast({ type: 'success', message: 'Payment recorded.' });
      } else {
        setToast({ type: 'error', message: res.error || 'Could not record payment.' });
      }
    } finally {
      setIsRecordingPayment(false);
    }
  };

  const handleSavePickupSecurity = async (e: React.FormEvent) => {
    e.preventDefault();
    const cashVal = Math.max(0, Number(cashSecurityToCollect) || 0);
    setIsSavingSecurity(true);
    try {
      const res = await savePickupSecurity(booking.id, {
        holdOriginalIdCard,
        idCardType,
        idCardNumberMasked: idCardNumberMasked.trim(),
        idCardHolderName: idCardHolderName.trim() || booking.customerName,
        cashDepositToAdd: cashVal,
        method: secMethod,
        receivedInto: secReceivedInto,
      });
      if (res.success) {
        setCashSecurityToCollect('');
        if (holdOriginalIdCard && cashVal === 0 && cashSecurityHeld === 0) {
          setToast({ type: 'success', message: 'ID card selected as pickup security. No cash deposit was collected.' });
        } else if (holdOriginalIdCard && (cashVal > 0 || cashSecurityHeld > 0)) {
          setToast({ type: 'success', message: 'ID card and cash security recorded.' });
        } else {
          setToast({ type: 'success', message: `Custom cash security deposit of ${formatPKR(cashVal)} recorded.` });
        }
      } else {
        setToast({ type: 'error', message: res.error || 'Could not save pickup security.' });
      }
    } finally {
      setIsSavingSecurity(false);
    }
  };

  const handleMarkPickedUp = async () => {
    if (!canMarkPickedUp) return;
    setIsPickingUp(true);
    try {
      const res = await markBookingPickedUp(booking.id, {
        staffName: currentUser.name,
        dressCondition: dressConditionAtHandover,
        idCardNumberMasked: idCardNumberMasked.trim() || booking.idCardNumberMasked,
        idCardHolderName: idCardHolderName.trim() || booking.idCardHolderName || booking.customerName,
      });
      if (res.success) {
        confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } });
        setToast({
          type: 'success',
          message: hasIdCardSelected && cashSecurityHeld > 0
            ? 'Pickup recorded, ID card & cash security secured.'
            : hasIdCardSelected
            ? 'Pickup recorded and ID card secured.'
            : 'Pickup recorded and cash security secured.',
        });
      } else {
        setToast({ type: 'error', message: res.error || 'Could not complete pickup.' });
      }
    } finally {
      setIsPickingUp(false);
    }
  };

  const handleMarkReturned = async () => {
    if (!canMarkReturned) return;
    setIsReturning(true);
    try {
      const res = await processReturn(booking.id, {
        actualReturnDate,
        staffName: currentUser.name,
        dressCondition: totalReturnCharges > 0 ? `Damage/Late Note: ${damageNotes || 'Charges settled on return'}` : 'Returned in Good Condition',
        damageDeduction: Math.max(0, Number(damageDeduction) || 0),
        damageNotes: damageNotes.trim() || undefined,
        lateFees: Math.max(0, Number(lateFees) || 0),
        refundAmount: netCashRefund,
        extraDamageCollected: extraChargesToCollect,
        damagePaymentMethod,
        refundMethod,
        refundFrom,
        idCardReturnedConfirmed: requiresIdReturnCheck ? confirmIdReturned : undefined,
        cashSecurityReturnedConfirmed: requiresCashReturnCheck ? confirmCashReturned : undefined,
        notes: `Returned via Counter Settlement. ${damageNotes ? `Damage note: ${damageNotes}. ` : ''}`,
      });
      if (res.success) {
        confetti({ particleCount: 75, spread: 60, origin: { y: 0.6 } });
        setToast({ type: 'success', message: 'Dress marked returned and security settled.' });
      } else {
        setToast({ type: 'error', message: res.error || 'Could not close rental return.' });
      }
    } finally {
      setIsReturning(false);
    }
  };

  const includedAccessories = (booking.accessories || []).filter((a) => a.isIncluded);

  const createdLabel = booking.createdAt
    ? new Date(booking.createdAt).toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  const lineItemStatusText = isReturned
    ? 'Returned to Shop'
    : isOutWithCustomer
    ? 'Picked Up (With Customer)'
    : isCancelled
    ? 'Cancelled'
    : 'In Shop';

  const getPaymentTitle = (p: Payment) => {
    switch (p.type) {
      case 'advance':
        return 'Advance Rental Payment';
      case 'remaining_rental':
        return 'Rental Balance Payment';
      case 'security_deposit':
        return 'Refundable Cash Security Held';
      case 'security_refund':
        return 'Security Deposit Refunded';
      case 'damage_deduction':
        return 'Damage Repair Charge';
      case 'late_fee':
        return 'Late Return Charge';
      default:
        return 'Rental Payment';
    }
  };

  return (
    <div className="space-y-6 pb-10">
      {/* Top Bar */}
      <div className="space-y-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-400 hover:text-[#DFCA95] transition cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>All bookings</span>
        </button>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-2xl font-black font-cinzel text-white tracking-wide">
                {booking.bookingNumber}
              </h2>
              {getStatusBadge(booking.status)}
            </div>
            {createdLabel && (
              <p className="text-xs text-zinc-400 mt-1">Created {createdLabel}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {!isCancelled && (
              <button
                type="button"
                onClick={() => setIsEditOpen(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-[#1B1B1E] hover:border-[#D4AF37] hover:text-[#F1D78A] px-4 py-2.5 text-xs font-bold text-white transition cursor-pointer"
              >
                <Edit3 className="w-4 h-4 text-[#D4AF37]" />
                <span>Edit Booking</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleOpenInvoice()}
              className="inline-flex items-center gap-2 rounded-xl border border-[#D4AF37]/50 bg-[#1B1B1E] hover:bg-[#D4AF37]/15 px-4 py-2.5 text-xs font-bold text-[#F1D78A] transition cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print Slip / Invoice</span>
            </button>

            <a
              href={generateWhatsAppLink(
                booking.customerWhatsapp || booking.customerPhone,
                `Assalam-o-Alaikum ${booking.customerName}! Booking ${booking.bookingNumber} for ${booking.productName} at ${settings.businessName}.\nPickup: ${booking.deliveryDate} | Return: ${booking.expectedReturnDate}\nNet Rental (after discount): ${formatPKR(netRentalPayable)} | Paid: ${formatPKR(totalRentalPaid)} | Pending Balance: ${formatPKR(effectiveRemainingBalance)}\nSecurity Held: ${cashSecurityHeld > 0 ? formatPKR(cashSecurityHeld) : ''}${cashSecurityHeld > 0 && hasIdCardSelected ? ' + ' : ''}${hasIdCardSelected ? `Original ID Card (${booking.idCardType || 'CNIC'})` : cashSecurityHeld === 0 ? 'Pending at Pickup' : ''}. Thank you!`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white transition"
            >
              <Share2 className="w-4 h-4" />
              <span>Share on WhatsApp</span>
            </a>
          </div>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (7/12): Agreement + Financial Breakdown + Payment History */}
        <div className="lg:col-span-7 space-y-6">
          {/* RENTAL AGREEMENT & INVOICE CARD */}
          <div className="rounded-2xl border border-zinc-800 bg-[#141518] p-6 space-y-5 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#D4AF37] font-cinzel block">
                  Rental Agreement &amp; Invoice
                </span>
                <h3 className="text-xl font-black text-white mt-1">{booking.productName}</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  {bookingLineItems.length > 1
                    ? `Multi-Outfit Booking (${bookingLineItems.length} dresses • ${booking.quantity || bookingLineItems.reduce((s, i) => s + i.quantity, 0)} pcs)`
                    : `${product?.category || 'Bridal Dress'} • Item ${product?.id || booking.productId}${
                        (booking.quantity || 1) > 1 ? ` • Qty: ${booking.quantity}` : ''
                      }`}
                </p>
              </div>
              <div className="w-11 h-11 rounded-2xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 flex items-center justify-center shrink-0">
                <Flower2 className="w-5 h-5 text-[#D4AF37]" />
              </div>
            </div>

            {/* 4-column Metadata Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-zinc-800/90 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 block">Customer</span>
                <p className="font-bold text-white mt-1">{booking.customerName}</p>
                <p className="text-[11px] text-zinc-400 font-mono">{booking.customerPhone}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 block">Event Date</span>
                <p className="font-bold text-[#F1D78A] mt-1">{booking.eventDate}</p>
                <p className="text-[11px] text-zinc-500">Rental occasion</p>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 block">Pickup</span>
                <p className="font-bold text-white mt-1">{booking.deliveryDate}</p>
                <p className="text-[11px] text-zinc-500">From the boutique</p>
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 block">Return</span>
                <p className="font-bold text-white mt-1">{booking.expectedReturnDate}</p>
                <p className="text-[11px] text-zinc-500">By close of business</p>
              </div>
            </div>

            {/* Line Items Search & Table */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    placeholder="Search line items..."
                    className="w-full rounded-xl border border-zinc-800 bg-zinc-900/80 pl-8 pr-3 py-1.5 text-xs text-white placeholder-zinc-500 focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <span className="text-[11px] text-zinc-500">
                  Showing {filteredRows.length} item{filteredRows.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="rounded-xl border border-zinc-800 overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#1B1C21] text-zinc-400 uppercase text-[10px] font-bold tracking-wider border-b border-zinc-800">
                    <tr>
                      <th className="px-3.5 py-2.5">Line Item</th>
                      <th className="px-3 py-2.5">Size / Color</th>
                      <th className="px-3 py-2.5 text-center">Qty</th>
                      <th className="px-3 py-2.5 text-right">Fee</th>
                      <th className="px-3.5 py-2.5 text-right">Cash Deposit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70">
                    {filteredRows.map((row, idx) => (
                      <tr key={idx} className="bg-[#121316]">
                        <td className="px-3.5 py-3">
                          <p className="font-bold text-white">{row.title}</p>
                          <p className="text-[11px] text-zinc-400">{row.sub}</p>
                        </td>
                        <td className="px-3 py-3 text-zinc-300">{row.sizeColor}</td>
                        <td className="px-3 py-3 text-center font-mono font-bold text-[#DFCA95]">{row.qty}</td>
                        <td className="px-3 py-3 text-right font-bold text-white">{formatPKR(row.fee)}</td>
                        <td className="px-3.5 py-3 text-right font-bold text-amber-300">
                          {row.deposit !== null ? formatPKR(row.deposit) : <span className="text-zinc-500 text-[10px] font-normal">Shared Escrow</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {includedAccessories.length > 0 && (
                <div className="p-3 rounded-xl border border-zinc-800 bg-zinc-900/50 text-xs">
                  <span className="text-[10px] uppercase font-bold tracking-wider text-zinc-400 block mb-1">
                    Included Accessories (Complimentary / PKR 0)
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {includedAccessories.map((acc) => (
                      <span
                        key={acc.id}
                        className="px-2 py-0.5 rounded-lg bg-[#D4AF37]/10 border border-[#D4AF37]/30 text-[#F1D78A] text-[11px] font-medium"
                      >
                        {acc.printName || acc.name}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Financial Totals Breakdown */}
            <div className="space-y-2.5 pt-2 border-t border-zinc-800 text-xs">
              <div className="flex justify-between items-center text-zinc-300">
                <span>Rental fee</span>
                <span className="font-bold text-white">{formatPKR(booking.negotiatedRentalPrice)}</span>
              </div>

              {(booking.additionalCharges || 0) > 0 && (
                <div className="flex justify-between items-center text-zinc-300">
                  <span>Additional charges</span>
                  <span className="font-bold text-white">+{formatPKR(booking.additionalCharges)}</span>
                </div>
              )}

              {(booking.discount || 0) > 0 && (
                <div className="flex justify-between items-center text-emerald-400">
                  <span>Courtesy discount</span>
                  <span className="font-bold">-{formatPKR(booking.discount)}</span>
                </div>
              )}

              {((booking.discount || 0) > 0 || (booking.additionalCharges || 0) > 0) && (
                <div className="flex justify-between items-center text-zinc-200 pt-1 border-t border-zinc-800/70">
                  <span className="font-semibold">Net rental (after discount)</span>
                  <span className="font-bold text-white">{formatPKR(netRentalPayable)}</span>
                </div>
              )}

              <div className="flex justify-between items-center text-emerald-400">
                <span>Advance &amp; counter payments received</span>
                <span className="font-bold">- {formatPKR(totalRentalPaid)}</span>
              </div>

              {/* Highlighted Pending Balance Row */}
              <div
                className={`flex justify-between items-center px-3.5 py-2.5 rounded-xl border ${
                  effectiveRemainingBalance > 0
                    ? 'bg-amber-500/10 border-amber-500/40 text-amber-200'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                }`}
              >
                <span className="font-bold text-xs">Pending balance</span>
                <span className="font-black text-base font-mono">{formatPKR(effectiveRemainingBalance)}</span>
              </div>

              <div className="flex justify-between items-center text-zinc-300 pt-1">
                <span>Refundable security deposit (Cash)</span>
                <span className="font-bold text-amber-300">
                  {formatPKR(cashSecurityHeld)}
                  {isReturned && (booking.refundAmount || 0) > 0 && (
                    <span className="text-emerald-400 text-[11px] ml-2">
                      (Refunded {formatPKR(booking.refundAmount || 0)})
                    </span>
                  )}
                </span>
              </div>

              <div className="flex justify-between items-center text-zinc-300">
                <span>ID card security</span>
                <span className={`text-xs ${idSecInfo.tone}`}>
                  {idSecInfo.text}
                  {(booking.holdOriginalIdCard || booking.idCardStatus === 'held_by_studio' || booking.idCardStatus === 'returned') &&
                    booking.idCardNumberMasked && (
                      <span className="text-zinc-400 font-mono ml-1.5">
                        ({booking.idCardType || 'CNIC'}: {booking.idCardNumberMasked})
                      </span>
                    )}
                </span>
              </div>

              {isReturned && ((booking.damageDeduction || 0) > 0 || (booking.lateFees || 0) > 0) && (
                <div className="flex justify-between items-center text-rose-400 pt-1 border-t border-zinc-800/70">
                  <span>Damage / Late charges settled on return</span>
                  <span className="font-bold">
                    {formatPKR((booking.damageDeduction || 0) + (booking.lateFees || 0))}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* PAYMENT HISTORY CARD */}
          <div className="rounded-2xl border border-zinc-800 bg-[#141518] p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div>
                <h3 className="text-sm font-bold text-white">Payment history</h3>
                <p className="text-xs text-zinc-400">Every amount received or settled against this rental</p>
              </div>
              <div className="w-9 h-9 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-center">
                <CreditCard className="w-4 h-4 text-[#D4AF37]" />
              </div>
            </div>

            {bookingPayments.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">
                No payment transactions recorded yet for this booking.
              </p>
            ) : (
              <div className="divide-y divide-zinc-800/70">
                {bookingPayments.map((p) => {
                  const isRefund = p.type === 'security_refund';
                  const isFee = p.type === 'damage_deduction' || p.type === 'late_fee';
                  const isSec = p.type === 'security_deposit';
                  return (
                    <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isRefund
                              ? 'bg-sky-500/15 text-sky-400'
                              : isFee
                              ? 'bg-rose-500/15 text-rose-400'
                              : isSec
                              ? 'bg-amber-500/15 text-amber-300'
                              : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {isRefund ? (
                            <RotateCcw className="w-4 h-4" />
                          ) : isFee ? (
                            <AlertTriangle className="w-4 h-4" />
                          ) : isSec ? (
                            <Shield className="w-4 h-4" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white truncate">{getPaymentTitle(p)}</p>
                          <p className="text-[11px] text-zinc-400 truncate">
                            {p.date} • {p.method.replace('_', ' ').toUpperCase()}
                            {p.account ? ` • ${p.account}` : ''} • {p.receiptNumber}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono font-bold text-xs ${
                            isRefund ? 'text-sky-300' : isFee ? 'text-rose-300' : 'text-emerald-300'
                          }`}
                        >
                          {isRefund ? '-' : ''}
                          {formatPKR(p.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleOpenInvoice(
                              p.type === 'security_refund'
                                ? 'security_refund_receipt'
                                : p.type === 'security_deposit'
                                ? 'security_deposit_receipt'
                                : p.type === 'advance'
                                ? 'advance_receipt'
                                : 'final_payment_receipt',
                              p
                            )
                          }
                          className="p-1.5 rounded-lg border border-zinc-800 text-zinc-400 hover:text-[#DFCA95] hover:border-[#D4AF37]/40 transition cursor-pointer"
                          title="Print Receipt"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT COLUMN (5/12): Counter Workflow Cards */}
        <div className="lg:col-span-5 space-y-5">
          {/* RETURN & SETTLE (when Out With Customer) */}
          {isOutWithCustomer && (
            <div className="rounded-2xl border border-[#D4AF37]/40 bg-[#141518] p-5 space-y-4 shadow-xl">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4AF37] font-cinzel block">
                  Return &amp; Settle
                </span>
                <h3 className="text-base font-bold text-white mt-0.5">Close out the rental</h3>
                <p className="text-xs text-zinc-400 mt-1">
                  Record any damage charges or late fees. Confirm the customer&apos;s security is handed back before closing the rental.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">Return Date</label>
                  <input
                    type="date"
                    value={actualReturnDate}
                    onChange={(e) => setActualReturnDate(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">Late Return Fee (PKR)</label>
                  <input
                    type="number"
                    min={0}
                    value={lateFees}
                    onChange={(e) => setLateFees(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-amber-300 font-bold focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-2.5 text-xs">
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">
                    Damage deduction / repair charges (PKR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={damageDeduction}
                    onChange={(e) => setDamageDeduction(Math.max(0, Number(e.target.value) || 0))}
                    placeholder="0"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white font-bold focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                {damageDeduction > 0 && (
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">Damage description / reason</label>
                    <input
                      type="text"
                      value={damageNotes}
                      onChange={(e) => setDamageNotes(e.target.value)}
                      placeholder="e.g. Torn hem border, missing embellishment, heavy stain..."
                      className="w-full rounded-xl border border-rose-500/40 bg-zinc-900 p-2.5 text-white focus:border-rose-400 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Settlement Calculation Preview */}
              {(cashSecurityHeld > 0 || totalReturnCharges > 0) && (
                <div className="p-3.5 rounded-xl border border-zinc-800 bg-black/60 space-y-1.5 text-xs">
                  {cashSecurityHeld > 0 && (
                    <div className="flex justify-between text-zinc-300">
                      <span>Cash Security Held:</span>
                      <span className="font-bold text-white">{formatPKR(cashSecurityHeld)}</span>
                    </div>
                  )}
                  {totalReturnCharges > 0 && (
                    <div className="flex justify-between text-rose-400">
                      <span>Total Damage + Late Charges:</span>
                      <span className="font-bold">{formatPKR(totalReturnCharges)}</span>
                    </div>
                  )}
                  {cashSecurityHeld > 0 && (
                    <div className="flex justify-between text-emerald-400 font-bold pt-1 border-t border-zinc-800">
                      <span>Net Refund to Customer:</span>
                      <span>{formatPKR(netCashRefund)}</span>
                    </div>
                  )}
                  {extraChargesToCollect > 0 && (
                    <div className="flex justify-between text-amber-300 font-bold pt-1 border-t border-zinc-800">
                      <span>Charge to Collect from Customer:</span>
                      <span>{formatPKR(extraChargesToCollect)}</span>
                    </div>
                  )}
                </div>
              )}

              {netCashRefund > 0 && (
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">Refund method</label>
                    <select
                      value={refundMethod}
                      onChange={(e) => setRefundMethod(e.target.value as Payment['method'])}
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white"
                    >
                      <option value="cash">Cash</option>
                      <option value="bank_transfer">Bank Transfer</option>
                      <option value="easypaisa">EasyPaisa</option>
                      <option value="jazzcash">JazzCash</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">Refund from</label>
                    <select
                      value={refundFrom}
                      onChange={(e) => setRefundFrom(e.target.value)}
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white"
                    >
                      <option value="Cash on hand">Cash on hand</option>
                      <option value="Studio Vault Escrow">Studio Vault Escrow</option>
                      <option value="Bank Account">Bank Account</option>
                    </select>
                  </div>
                </div>
              )}

              {extraChargesToCollect > 0 && (
                <div className="text-xs">
                  <label className="block text-amber-300 font-semibold mb-1">
                    Collect Damage / Late Charge Via ({formatPKR(extraChargesToCollect)})
                  </label>
                  <select
                    value={damagePaymentMethod}
                    onChange={(e) => setDamagePaymentMethod(e.target.value as Payment['method'])}
                    className="w-full rounded-xl border border-amber-500/40 bg-zinc-900 p-2.5 text-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank Transfer / Raast</option>
                    <option value="easypaisa">EasyPaisa</option>
                    <option value="jazzcash">JazzCash</option>
                    <option value="credit_card">Card</option>
                  </select>
                </div>
              )}

              {/* Mandatory Return Confirmation Checkboxes */}
              <div className="space-y-2.5">
                {requiresIdReturnCheck && (
                  <label
                    className={`block p-3.5 rounded-xl border cursor-pointer transition ${
                      confirmIdReturned
                        ? 'border-emerald-500/60 bg-emerald-500/10'
                        : 'border-zinc-700 bg-zinc-900/70'
                    }`}
                  >
                    <p className="text-[11px] text-zinc-400 mb-2 font-mono">
                      ID card held — {booking.idCardType || 'CNIC'} • Number:{' '}
                      {booking.idCardNumberMasked || 'Verified'} • Holder:{' '}
                      {booking.idCardHolderName || booking.customerName}
                    </p>
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={confirmIdReturned}
                        onChange={(e) => setConfirmIdReturned(e.target.checked)}
                        className="mt-0.5 rounded border-zinc-600 text-[#D4AF37] focus:ring-[#D4AF37]"
                      />
                      <div>
                        <span className="text-xs font-bold text-white block">
                          I returned the customer&apos;s original ID card
                        </span>
                        <span className="text-[11px] text-zinc-400 block mt-0.5">
                          Return settlement stays blocked until you confirm the ID card was handed back.
                        </span>
                      </div>
                    </div>
                  </label>
                )}

                {requiresCashReturnCheck && (
                  <label
                    className={`block p-3.5 rounded-xl border cursor-pointer transition ${
                      confirmCashReturned
                        ? 'border-emerald-500/60 bg-emerald-500/10'
                        : 'border-zinc-700 bg-zinc-900/70'
                    }`}
                  >
                    <p className="text-[11px] text-zinc-400 mb-2 font-mono">
                      Cash security held: {formatPKR(cashSecurityHeld)} • Net refund due: {formatPKR(netCashRefund)}
                    </p>
                    <div className="flex items-start gap-2.5">
                      <input
                        type="checkbox"
                        checked={confirmCashReturned}
                        onChange={(e) => setConfirmCashReturned(e.target.checked)}
                        className="mt-0.5 rounded border-zinc-600 text-[#D4AF37] focus:ring-[#D4AF37]"
                      />
                      <div>
                        <span className="text-xs font-bold text-white block">
                          I returned / settled the customer&apos;s cash security deposit ({formatPKR(netCashRefund)})
                        </span>
                        <span className="text-[11px] text-zinc-400 block mt-0.5">
                          Return settlement stays blocked until you confirm the security deposit was returned or settled.
                        </span>
                      </div>
                    </div>
                  </label>
                )}
              </div>

              <button
                type="button"
                disabled={!canMarkReturned || isReturning}
                onClick={handleMarkReturned}
                className={`w-full flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-xs transition ${
                  canMarkReturned
                    ? 'bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] text-black hover:brightness-110 shadow-lg cursor-pointer'
                    : 'bg-sky-500/20 text-sky-300/70 border border-sky-500/30 cursor-not-allowed'
                }`}
              >
                <RotateCcw className="w-4 h-4" />
                <span>{isReturning ? 'Settling Return...' : 'Mark returned'}</span>
              </button>
            </div>
          )}

          {/* RETURNED SUMMARY CARD */}
          {isReturned && (
            <div className="rounded-2xl border border-emerald-500/40 bg-[#141518] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 block font-cinzel">
                    Rental Closed &amp; Settled
                  </span>
                  <h3 className="text-sm font-bold text-white">Returned on {booking.actualReturnDate || booking.expectedReturnDate}</h3>
                </div>
              </div>
              <div className="p-3 rounded-xl bg-black/50 border border-zinc-800 text-xs space-y-1">
                {booking.idCardStatus === 'returned' && (
                  <p className="text-emerald-300">✓ Original ID card returned to customer</p>
                )}
                {cashSecurityHeld > 0 && (
                  <p className="text-emerald-300">
                    ✓ Cash security settled (Refunded: {formatPKR(booking.refundAmount || 0)})
                  </p>
                )}
                {((booking.damageDeduction || 0) > 0 || (booking.lateFees || 0) > 0) && (
                  <p className="text-rose-300">
                    Damage / Late charges collected: {formatPKR((booking.damageDeduction || 0) + (booking.lateFees || 0))}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleOpenInvoice('security_refund_receipt')}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-[#D4AF37]/50 bg-[#D4AF37]/10 text-[#F1D78A] hover:bg-[#D4AF37]/20 text-xs font-bold cursor-pointer transition"
              >
                <Printer className="w-4 h-4" />
                <span>Print Return &amp; Security Settlement Slip</span>
              </button>
            </div>
          )}

          {/* BOOKING ACTIONS */}
          {!isCancelled && (
            <div className="rounded-2xl border border-zinc-800 bg-[#141518] p-5 space-y-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4AF37] font-cinzel block">
                  Booking Actions
                </span>
                <h3 className="text-sm font-bold text-white mt-0.5">Update this rental</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Adjust the dates, negotiated fee, or notes for this reservation.
                </p>
              </div>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setIsEditOpen(true)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-zinc-700 bg-zinc-900 hover:border-[#D4AF37] text-xs font-bold text-white transition cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit rental</span>
                </button>

                {!isReturned && (
                  <button
                    type="button"
                    onClick={() => setConfirmCancelOpen(true)}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-rose-500/40 bg-rose-500/5 hover:bg-rose-500/15 text-xs font-bold text-rose-400 transition cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>Cancel rental</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* COUNTER PAYMENT — Collect Remaining Balance (Pre-Pickup) */}
          {isPrePickup && (
            <div className="rounded-2xl border border-zinc-800 bg-[#141518] p-5 space-y-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4AF37] font-cinzel block">
                  Counter Payment
                </span>
                <h3 className="text-sm font-bold text-white mt-0.5">Collect a balance</h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Record remaining rental payment received from this customer before pickup.
                </p>
              </div>

              {booking.remainingBalance <= 0 ? (
                <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 flex items-center justify-between text-xs">
                  <span className="text-emerald-300 font-bold flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    Full rental balance cleared
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenInvoice('final_payment_receipt')}
                    className="text-[11px] font-bold text-[#F1D78A] underline cursor-pointer"
                  >
                    Print Slip
                  </button>
                </div>
              ) : (
                <form onSubmit={handleRecordCounterPayment} className="space-y-3 text-xs">
                  <div>
                    <label className="block text-zinc-300 font-semibold mb-1">Amount (PKR)</label>
                    <input
                      type="number"
                      required
                      min={1}
                      max={effectiveRemainingBalance}
                      value={payAmount}
                      onChange={(e) => setPayAmount(Number(e.target.value))}
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-emerald-300 font-bold focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-zinc-300 font-semibold mb-1">Payment method</label>
                      <select
                        value={payMethod}
                        onChange={(e) => setPayMethod(e.target.value as Payment['method'])}
                        className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white"
                      >
                        <option value="cash">Cash</option>
                        <option value="bank_transfer">Bank Transfer / Raast</option>
                        <option value="easypaisa">EasyPaisa</option>
                        <option value="jazzcash">JazzCash</option>
                        <option value="credit_card">Card</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-zinc-300 font-semibold mb-1">Received into</label>
                      <select
                        value={payAccount}
                        onChange={(e) => setPayAccount(e.target.value)}
                        className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white"
                      >
                        <option value="Cash on hand">Cash on hand</option>
                        <option value="Bank Account">Bank Account</option>
                        <option value="EasyPaisa Wallet">EasyPaisa Wallet</option>
                        <option value="JazzCash Wallet">JazzCash Wallet</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-zinc-400 mb-1">Reference / Slip # (optional)</label>
                    <input
                      type="text"
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                      placeholder="Receipt or transfer ref"
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isRecordingPayment}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] text-black font-bold hover:brightness-110 transition cursor-pointer disabled:opacity-50"
                  >
                    <Banknote className="w-4 h-4" />
                    <span>{isRecordingPayment ? 'Recording...' : 'Record payment'}</span>
                  </button>
                </form>
              )}
            </div>
          )}

          {/* COUNTER SECURITY — Choose pickup security (Pre-Pickup) */}
          {isPrePickup && (
            <div className="rounded-2xl border border-zinc-800 bg-[#141518] p-5 space-y-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#D4AF37] font-cinzel block">
                  Counter Security
                </span>
                <h3 className="text-sm font-bold text-white mt-0.5">Choose pickup security</h3>
                <p className="text-xs text-zinc-400 mt-1">
                  Record the customer&apos;s original ID card or custom refundable cash deposit received before pickup.
                  This is separate from rental payments. Collected so far:{' '}
                  <strong className="text-amber-300">{formatPKR(cashSecurityHeld)}</strong>.
                </p>
              </div>

              <form onSubmit={handleSavePickupSecurity} className="space-y-3.5 text-xs">
                {/* Original ID Card Checkbox */}
                <label className="flex items-start gap-2.5 p-3 rounded-xl border border-zinc-800 bg-zinc-900/60 cursor-pointer hover:border-[#D4AF37]/40 transition">
                  <input
                    type="checkbox"
                    checked={holdOriginalIdCard}
                    onChange={(e) => setHoldOriginalIdCard(e.target.checked)}
                    className="mt-0.5 rounded border-zinc-600 text-[#D4AF37] focus:ring-[#D4AF37]"
                  />
                  <div>
                    <span className="font-bold text-white block">
                      Hold the customer&apos;s original ID card
                    </span>
                    <span className="text-[11px] text-zinc-400 block mt-0.5">
                      No cash deposit is required when holding the original ID card. Confirm receipt again when marking pickup. You may also record both options.
                    </span>
                  </div>
                </label>

                {holdOriginalIdCard && (
                  <div className="space-y-2.5 p-3 rounded-xl border border-zinc-800 bg-black/40">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-zinc-300 font-semibold mb-1">ID Card Type</label>
                        <select
                          value={idCardType}
                          onChange={(e) => setIdCardType(e.target.value)}
                          className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                        >
                          <option value="CNIC">CNIC</option>
                          <option value="Passport">Passport</option>
                          <option value="Driving License">Driving License</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-zinc-300 font-semibold mb-1">ID card number</label>
                        <input
                          type="text"
                          value={idCardNumberMasked}
                          onChange={(e) => setIdCardNumberMasked(e.target.value)}
                          placeholder="34104-8054085-2"
                          className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white font-mono"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block text-zinc-300 font-semibold mb-1">ID card holder name</label>
                      <input
                        type="text"
                        value={idCardHolderName}
                        onChange={(e) => setIdCardHolderName(e.target.value)}
                        placeholder={booking.customerName}
                        className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                      />
                    </div>
                  </div>
                )}

                {/* Custom Refundable Cash Security Input */}
                <div>
                  <label className="block text-zinc-300 font-semibold mb-1">
                    Custom refundable cash deposit to collect (PKR)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={cashSecurityToCollect}
                    onChange={(e) => setCashSecurityToCollect(e.target.value)}
                    placeholder={
                      booking.securityDepositAmount > cashSecurityHeld
                        ? `Suggested: ${booking.securityDepositAmount - cashSecurityHeld} (or any custom cash)`
                        : 'Enter custom cash amount (or 0 if ID card)'
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-amber-300 font-bold focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                {(Number(cashSecurityToCollect) || 0) > 0 && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-zinc-300 font-semibold mb-1">Payment method</label>
                      <select
                        value={secMethod}
                        onChange={(e) => setSecMethod(e.target.value as Payment['method'])}
                        className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                      >
                        <option value="cash">Cash</option>
                        <option value="bank_transfer">Bank Transfer</option>
                        <option value="easypaisa">EasyPaisa</option>
                        <option value="jazzcash">JazzCash</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-zinc-300 font-semibold mb-1">Received into</label>
                      <select
                        value={secReceivedInto}
                        onChange={(e) => setSecReceivedInto(e.target.value)}
                        className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                      >
                        <option value="Cash on hand">Cash on hand</option>
                        <option value="Studio Vault Escrow">Studio Vault Escrow</option>
                        <option value="Bank Account">Bank Account</option>
                      </select>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSavingSecurity}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-zinc-700 bg-zinc-900 hover:border-[#D4AF37] hover:text-[#F1D78A] text-white font-bold transition cursor-pointer"
                >
                  <Shield className="w-4 h-4 text-[#D4AF37]" />
                  <span>
                    {holdOriginalIdCard && (Number(cashSecurityToCollect) || 0) === 0
                      ? 'Save ID card security'
                      : 'Save pickup security'}
                  </span>
                </button>
              </form>
            </div>
          )}

          {/* PICKUP / HANDOVER LOCK OR UNLOCKED ACTION (Pre-Pickup) */}
          {isPrePickup && (
            <div
              className={`rounded-2xl border p-5 space-y-3 ${
                canMarkPickedUp
                  ? 'border-emerald-500/40 bg-[#141518]'
                  : 'border-amber-500/40 bg-[#141518]'
              }`}
            >
              {!canMarkPickedUp ? (
                <>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-amber-400 font-cinzel block">
                      Pickup Security &amp; Balance Required
                    </span>
                    <h3 className="text-sm font-bold text-white mt-0.5">Pickup blocked until settled</h3>
                    <p className="text-xs text-zinc-400 mt-1">
                      Pickup is only possible after full remaining rental balance is paid AND customer gives their original ID card or custom refundable cash deposit.
                    </p>
                  </div>

                  <div className="space-y-1.5 text-xs p-3 rounded-xl bg-black/50 border border-zinc-800">
                    <p className={isBalanceSettled ? 'text-emerald-400' : 'text-amber-300 font-semibold'}>
                      {isBalanceSettled
                        ? '✓ Remaining rental balance cleared (PKR 0)'
                        : `• Pending rental balance: ${formatPKR(effectiveRemainingBalance)} still due`}
                    </p>
                    <p className={isSecurityReady ? 'text-emerald-400' : 'text-amber-300 font-semibold'}>
                      {isSecurityReady
                        ? `✓ Security saved (${hasIdCardSelected ? 'Original ID Card' : ''}${hasIdCardSelected && cashSecurityHeld > 0 ? ' + ' : ''}${cashSecurityHeld > 0 ? formatPKR(cashSecurityHeld) : ''})`
                        : '• Save either Original ID Card OR custom Cash Security Deposit above'}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-sky-500/20 border border-sky-500/30 text-sky-300/80 font-bold text-xs cursor-not-allowed"
                  >
                    <Lock className="w-4 h-4" />
                    <span>Pickup locked</span>
                  </button>
                </>
              ) : (
                <>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-emerald-400 font-cinzel block">
                      Handover
                    </span>
                    <h3 className="text-sm font-bold text-white mt-0.5">Ready for pickup?</h3>
                    <p className="text-xs text-zinc-400 mt-1">
                      {hasIdCardSelected
                        ? "Pending balance is zero. Confirm the customer's original ID card is received and stored safely before releasing dress."
                        : `Pending balance is zero and refundable cash deposit (${formatPKR(cashSecurityHeld)}) is held safely.`}
                    </p>
                  </div>

                  <div className="text-xs">
                    <label className="block text-zinc-400 mb-1">Handover condition note</label>
                    <input
                      type="text"
                      value={dressConditionAtHandover}
                      onChange={(e) => setDressConditionAtHandover(e.target.value)}
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={isPickingUp}
                    onClick={handleMarkPickedUp}
                    className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] text-black font-bold text-xs hover:brightness-110 shadow-lg transition cursor-pointer"
                  >
                    <Unlock className="w-4 h-4" />
                    <span>{isPickingUp ? 'Recording Pickup...' : 'Mark picked up'}</span>
                  </button>
                </>
              )}
            </div>
          )}

          {/* LINE ITEM STATUS */}
          <div className="rounded-2xl border border-zinc-800 bg-[#141518] p-5 space-y-3 text-xs">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#D4AF37]/10 border border-[#D4AF37]/30 flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4 h-4 text-[#D4AF37]" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 block font-cinzel">
                  Line Item Status
                </span>
                <p className="text-sm font-bold text-white">{lineItemStatusText}</p>
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-zinc-800/80 text-zinc-400">
              <div className="flex justify-between">
                <span>{bookingLineItems.length > 1 ? 'Outfits in Booking' : 'Product ID'}</span>
                <span className="font-mono text-zinc-200">
                  {bookingLineItems.length > 1
                    ? `${bookingLineItems.length} dresses`
                    : booking.productId}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Quantity reserved</span>
                <span className="font-mono text-zinc-200">{booking.quantity || 1} pc(s)</span>
              </div>
            </div>

            {onOpenInventory && (
              <button
                type="button"
                onClick={onOpenInventory}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#DFCA95] hover:underline cursor-pointer pt-1"
              >
                <span>Open inventory</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* PERMANENT RECORD REMOVAL */}
          <div className="rounded-2xl border border-zinc-800 bg-[#141518] p-5 space-y-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-rose-400 font-cinzel block">
                Permanent Record Removal
              </span>
              <h3 className="text-sm font-bold text-white mt-0.5">Delete booking</h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                This removes the booking and its linked payment entries and event history.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-rose-500/40 bg-rose-500/5 hover:bg-rose-500/15 text-xs font-bold text-rose-400 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete permanently</span>
            </button>
          </div>
        </div>
      </div>

      {/* Full Edit Booking Modal */}
      <EditBookingModal
        isOpen={isEditOpen}
        booking={booking}
        onClose={() => setIsEditOpen(false)}
        onSaved={() => setToast({ type: 'success', message: 'Booking updated successfully.' })}
      />

      {/* Cancel Rental Confirm */}
      <ConfirmDialog
        isOpen={confirmCancelOpen}
        title="Cancel Rental Booking"
        itemName={`${booking.bookingNumber} — ${booking.customerName}`}
        message="Mark this booking as cancelled? Dates will become free for other clients."
        confirmLabel="Cancel Rental"
        onCancel={() => setConfirmCancelOpen(false)}
        onConfirm={async () => {
          await updateBooking(booking.id, { status: 'cancelled' });
          setConfirmCancelOpen(false);
          setToast({ type: 'success', message: 'Booking marked as cancelled.' });
        }}
      />

      {/* Delete Permanently Confirm */}
      <ConfirmDialog
        isOpen={confirmDeleteOpen}
        title="Delete Booking Permanently"
        itemName={`${booking.bookingNumber} — ${booking.customerName}`}
        message="This permanently removes the booking and its linked payment records and reminders."
        confirmLabel="Delete Permanently"
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={async () => {
          await deleteBooking(booking.id);
          setConfirmDeleteOpen(false);
          onBack();
        }}
      />

      {/* Official Slip / Invoice Modal */}
      <InvoiceModal
        isOpen={isInvoiceOpen}
        onClose={() => {
          setIsInvoiceOpen(false);
          setInvoicePayment(undefined);
        }}
        docType={invoiceDocType}
        booking={booking}
        payment={invoicePayment}
      />

      {/* Floating Toast */}
      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-xl px-4 py-3 text-xs font-bold shadow-2xl border ${
            toast.type === 'success'
              ? 'bg-emerald-700 text-white border-emerald-500'
              : 'bg-rose-800 text-white border-rose-500'
          }`}
        >
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} className="opacity-80 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
