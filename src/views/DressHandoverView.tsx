import React, { useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { Booking, Payment } from '../types';
import { InvoiceModal } from '../components/InvoiceModal';
import {
  Truck,
  CheckCircle2,
  AlertTriangle,
  CreditCard,
  Shield,
  FileCheck,
  User,
  Phone,
  Calendar,
  Lock,
  Unlock,
  Printer,
  Sparkles,
} from 'lucide-react';
import confetti from 'canvas-confetti';

export const DressHandoverView: React.FC = () => {
  const { bookings, completeHandover, getBookingCashSecurityHeld, formatPKR, currentUser, language } = useBoutique();

  // Pending handovers
  const handoverQueue = bookings.filter((b) =>
    ['confirmed', 'partially_paid', 'fully_paid', 'ready_for_pickup'].includes(b.status)
  );

  const [selectedBookingId, setSelectedBookingId] = useState<string>(handoverQueue[0]?.id || '');
  const selectedBooking = bookings.find((b) => b.id === selectedBookingId);

  // Remaining payment clearance
  const [remainingPaymentMethod, setRemainingPaymentMethod] = useState<Payment['method']>('cash');
  const [remainingPaymentRef, setRemainingPaymentRef] = useState('');
  const [paymentCleared, setPaymentCleared] = useState(false);

  // Security Verification
  const [securityType, setSecurityType] = useState<'id_card' | 'cash_deposit'>(
    selectedBooking?.securityType || 'cash_deposit'
  );
  const [holdOriginalIdCard, setHoldOriginalIdCard] = useState<boolean>(
    Boolean(selectedBooking?.holdOriginalIdCard || selectedBooking?.securityType === 'id_card')
  );
  const [cashSecurityPaid, setCashSecurityPaid] = useState<number>(
    selectedBooking ? getBookingCashSecurityHeld(selectedBooking.id) || selectedBooking.securityDepositAmount || 0 : 0
  );
  const [idCardType, setIdCardType] = useState(selectedBooking?.idCardType || 'CNIC');
  const [idCardNumberMasked, setIdCardNumberMasked] = useState(
    selectedBooking?.idCardNumberMasked || ''
  );
  const [idCardHolderName, setIdCardHolderName] = useState(
    selectedBooking?.idCardHolderName || selectedBooking?.customerName || ''
  );
  const [handoverError, setHandoverError] = useState<string | null>(null);

  // 7-Point Strict Handover Checklist
  const [checklist, setChecklist] = useState({
    paymentReceived: false,
    paymentVerified: false,
    securityVerified: false,
    conditionChecked: false,
    accessoriesChecked: false,
    prepCompleted: false,
    customerConfirmed: false,
  });

  const [dressCondition, setDressCondition] = useState('Pristine / Steamed and Inspected');
  const [handoverNotes, setHandoverNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [lastHandedOverBooking, setLastHandedOverBooking] = useState<Booking | null>(null);

  const remainingBalance = selectedBooking?.remainingBalance || 0;

  // Auto sync when selecting another booking
  const handleSelectBooking = (id: string) => {
    setSelectedBookingId(id);
    setHandoverError(null);
    const b = bookings.find((item) => item.id === id);
    if (b) {
      const held = getBookingCashSecurityHeld(b.id);
      setSecurityType(b.securityType);
      setHoldOriginalIdCard(Boolean(b.holdOriginalIdCard || (b.securityType === 'id_card' && b.idCardStatus !== 'not_used')));
      setCashSecurityPaid(held > 0 ? held : b.securityDepositAmount || 0);
      setIdCardType(b.idCardType || 'CNIC');
      setIdCardNumberMasked(b.idCardNumberMasked || '');
      setIdCardHolderName(b.idCardHolderName || b.customerName || '');
      setPaymentCleared(b.remainingBalance === 0);
      setChecklist({
        paymentReceived: b.remainingBalance === 0,
        paymentVerified: b.remainingBalance === 0,
        securityVerified: false,
        conditionChecked: false,
        accessoriesChecked: false,
        prepCompleted: true,
        customerConfirmed: false,
      });
    }
  };

  const hasValidSecurityCollateral =
    holdOriginalIdCard ||
    (securityType === 'cash_deposit' && Number(cashSecurityPaid) > 0) ||
    Number(cashSecurityPaid) > 0;

  const isBalanceReady = remainingBalance === 0 || paymentCleared;

  const allChecklistItemsPassed =
    isBalanceReady &&
    hasValidSecurityCollateral &&
    checklist.paymentReceived &&
    checklist.paymentVerified &&
    checklist.securityVerified &&
    checklist.conditionChecked &&
    checklist.accessoriesChecked &&
    checklist.prepCompleted &&
    checklist.customerConfirmed;

  const handleExecuteHandover = async () => {
    if (!selectedBooking || !allChecklistItemsPassed) return;
    setHandoverError(null);
    setIsSubmitting(true);

    try {
      const finalSecurityType: 'id_card' | 'cash_deposit' =
        Number(cashSecurityPaid) > 0 && !holdOriginalIdCard ? 'cash_deposit' : holdOriginalIdCard && Number(cashSecurityPaid) <= 0 ? 'id_card' : securityType;

      const res = await completeHandover(selectedBooking.id, {
        remainingPaymentMethod,
        remainingPaymentRef,
        staffName: currentUser.name,
        dressCondition,
        securityVerified: true,
        securityType: finalSecurityType,
        holdOriginalIdCard,
        cashSecurityPaid: Number(cashSecurityPaid) || 0,
        idCardType: holdOriginalIdCard ? idCardType : undefined,
        idCardNumberMasked: holdOriginalIdCard ? idCardNumberMasked : undefined,
        idCardHolderName: holdOriginalIdCard ? (idCardHolderName || selectedBooking.customerName) : undefined,
        notes: handoverNotes,
      });

      if (res.success) {
        confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
        setLastHandedOverBooking({
          ...selectedBooking,
          status: 'rented_out',
          remainingBalance: 0,
          holdOriginalIdCard,
          idCardStatus: holdOriginalIdCard ? 'held_by_studio' : 'not_used',
          securityDepositAmount: Number(cashSecurityPaid) || 0,
          securityDepositCollected: Number(cashSecurityPaid) || 0,
          actualHandoverDate: new Date().toISOString(),
          handoverStaff: currentUser.name,
        });
        setShowReceiptModal(true);
      } else {
        setHandoverError(res.error || 'Could not complete handover.');
      }
    } catch (err) {
      console.error('Handover execution error:', err);
      setHandoverError('Unexpected error during handover.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Truck className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-xl font-bold font-cinzel text-white">
              {language === 'ur' ? 'لباس سپردگی پورٹل (ہینڈ اوور)' : 'Dress Handover Portal'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Mandatory payment clearance, security escrow verification, and 7-point physical inspection before releasing couture garments.
          </p>
        </div>

        <div className="px-3 py-1 rounded-full border border-amber-500/30 bg-amber-500/10 text-amber-300 text-xs font-bold font-mono">
          {handoverQueue.length} Ready for Handover
        </div>
      </div>

      {handoverQueue.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-12 text-center text-zinc-400 space-y-3">
          <Truck className="w-12 h-12 mx-auto text-zinc-600" />
          <h3 className="text-base font-bold text-white font-cinzel">No Pending Handovers</h3>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto">
            All confirmed bookings are either currently rented out or completed. New upcoming bookings will appear here automatically on pickup day.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Handover Queue List */}
          <div className="lg:col-span-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 font-cinzel">
              Select Client Arrival ({handoverQueue.length})
            </h3>

            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {handoverQueue.map((b) => {
                const isSelected = b.id === selectedBookingId;
                return (
                  <button
                    key={b.id}
                    onClick={() => handleSelectBooking(b.id)}
                    className={`w-full text-left p-3.5 rounded-xl border transition cursor-pointer ${
                      isSelected
                        ? 'border-[#D4AF37] bg-[#D4AF37]/10 shadow-lg'
                        : 'border-zinc-800 bg-[#141414] hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex justify-between items-start mb-1.5">
                      <span className="font-bold text-xs text-white font-cinzel">{b.bookingNumber}</span>
                      <span
                        className={`text-[9px] px-2 py-0.5 rounded-full font-bold uppercase ${
                          b.remainingBalance === 0
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-amber-500/20 text-amber-300'
                        }`}
                      >
                        {b.remainingBalance === 0 ? 'Fully Paid' : 'Payment Due'}
                      </span>
                    </div>

                    <p className="text-xs font-semibold text-[#F1D78A]">{b.customerName}</p>
                    <p className="text-[11px] text-zinc-400 line-clamp-1">{b.productName}</p>

                    <div className="flex justify-between items-center text-[10px] text-zinc-500 mt-2 pt-2 border-t border-zinc-800/80">
                      <span>Pickup: {b.deliveryDate}</span>
                      <span className="font-bold text-zinc-300">Bal: {formatPKR(b.remainingBalance)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Handover Clearance Workflow */}
          {selectedBooking && (
            <div className="lg:col-span-8 space-y-5">
              {/* Header Card */}
              <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5 space-y-4">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-3 border-b border-zinc-800 gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={selectedBooking.productImage || 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=300&q=80'}
                      alt={selectedBooking.productName}
                      className="w-14 h-14 object-cover rounded-xl border border-zinc-700"
                    />
                    <div>
                      <span className="text-[10px] font-mono text-[#D4AF37] font-bold">
                        {selectedBooking.bookingNumber}
                      </span>
                      <h3 className="text-sm font-bold text-white">{selectedBooking.productName}</h3>
                      <p className="text-xs text-zinc-400">
                        Client: <strong className="text-zinc-200">{selectedBooking.customerName}</strong> ({selectedBooking.customerPhone})
                      </p>
                    </div>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] uppercase font-bold text-zinc-500 font-cinzel block">
                      Agreed Rental Price
                    </span>
                    <span className="text-base font-bold text-[#F1D78A]">
                      {formatPKR(selectedBooking.negotiatedRentalPrice)}
                    </span>
                  </div>
                </div>

                {/* Financial Clearance Gate (CRITICAL) */}
                <div className="p-4 rounded-xl border border-zinc-800 bg-[#171717] space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-[#D4AF37]" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-white font-cinzel">
                        Rental Payment Clearance Status
                      </h4>
                    </div>

                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                        remainingBalance === 0 || paymentCleared
                          ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                          : 'bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse'
                      }`}
                    >
                      {remainingBalance === 0 || paymentCleared ? 'Payment Cleared' : 'Remaining Balance Unpaid'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                    <div className="p-2.5 rounded-lg bg-black border border-zinc-800">
                      <span className="text-[10px] text-zinc-400 block">Negotiated Rental</span>
                      <span className="font-bold text-white">{formatPKR(selectedBooking.negotiatedRentalPrice)}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black border border-zinc-800">
                      <span className="text-[10px] text-zinc-400 block">Advance Already Paid</span>
                      <span className="font-bold text-emerald-400">{formatPKR(selectedBooking.advancePaid)}</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-black border border-amber-500/30">
                      <span className="text-[10px] text-amber-300 block">Remaining Due Now</span>
                      <span className="font-black text-amber-300 text-sm">{formatPKR(remainingBalance)}</span>
                    </div>
                  </div>

                  {/* Payment Collector if balance > 0 */}
                  {remainingBalance > 0 && !paymentCleared && (
                    <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 space-y-2 text-xs">
                      <p className="font-bold text-amber-300 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Collect Remaining Balance of {formatPKR(remainingBalance)} Before Handover
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] text-zinc-400 block mb-1">Payment Method</label>
                          <select
                            value={remainingPaymentMethod}
                            onChange={(e) => setRemainingPaymentMethod(e.target.value as any)}
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-xs text-white"
                          >
                            <option value="cash">Cash In Hand</option>
                            <option value="bank_transfer">Direct Bank Transfer</option>
                            <option value="easypaisa">EasyPaisa</option>
                            <option value="jazzcash">JazzCash</option>
                          </select>
                        </div>
                        <div>
                          <label className="text-[10px] text-zinc-400 block mb-1">Transaction Ref / Slip #</label>
                          <input
                            type="text"
                            value={remainingPaymentRef}
                            onChange={(e) => setRemainingPaymentRef(e.target.value)}
                            placeholder="Optional ref or slip #"
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-xs text-white"
                          />
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setPaymentCleared(true);
                          setChecklist((prev) => ({
                            ...prev,
                            paymentReceived: true,
                            paymentVerified: true,
                          }));
                        }}
                        className="w-full mt-2 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-bold text-white transition cursor-pointer"
                      >
                        ✓ Confirm Payment of {formatPKR(remainingBalance)} Received
                      </button>
                    </div>
                  )}
                </div>

                {/* Security Deposit Verification */}
                <div className="p-4 rounded-xl border border-zinc-800 bg-[#171717] space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[#D4AF37]" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-white font-cinzel">
                        Security Verification Option
                      </h4>
                    </div>
                    <span className="text-[10px] text-zinc-400">Option A (ID) or Option B (Cash Escrow)</span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setSecurityType('cash_deposit');
                        setHoldOriginalIdCard(false);
                      }}
                      className={`p-2.5 rounded-xl border text-center transition cursor-pointer ${
                        !holdOriginalIdCard
                          ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F1D78A]'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      <span className="font-bold block text-xs">Custom Cash Security</span>
                      <span className="text-[10px] text-zinc-400">Held in store safe</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setSecurityType('id_card');
                        setHoldOriginalIdCard(true);
                      }}
                      className={`p-2.5 rounded-xl border text-center transition cursor-pointer ${
                        holdOriginalIdCard
                          ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#F1D78A]'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      <span className="font-bold block text-xs">Customer Original ID Card</span>
                      <span className="text-[10px] text-zinc-400">CNIC / Passport</span>
                    </button>
                  </div>

                  {holdOriginalIdCard && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div>
                        <label className="text-[10px] text-zinc-400 block mb-1">Verified ID Type</label>
                        <select
                          value={idCardType}
                          onChange={(e) => setIdCardType(e.target.value)}
                          className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white text-xs"
                        >
                          <option value="CNIC">National ID (CNIC)</option>
                          <option value="Passport">Passport</option>
                          <option value="Driving License">Driving License</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-400 block mb-1">Original ID Number</label>
                        <input
                          type="text"
                          value={idCardNumberMasked}
                          onChange={(e) => setIdCardNumberMasked(e.target.value)}
                          placeholder="34104-8054085-2"
                          className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white text-xs font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-400 block mb-1">ID Holder Name</label>
                        <input
                          type="text"
                          value={idCardHolderName}
                          onChange={(e) => setIdCardHolderName(e.target.value)}
                          placeholder={selectedBooking.customerName}
                          className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white text-xs"
                        />
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-3">
                    <div className="flex-1">
                      <label className="text-[10px] text-zinc-400 block mb-1">
                        {holdOriginalIdCard
                          ? 'Optional Extra Cash Security Held (PKR 0 if ID Card only)'
                          : 'Custom Cash Security Amount to Hold (PKR) *'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={cashSecurityPaid}
                        onChange={(e) => setCashSecurityPaid(Number(e.target.value))}
                        className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-amber-300 font-bold text-xs"
                      />
                    </div>
                    <div className="text-[10px] text-zinc-400 pt-4">
                      *Recorded separately from rental revenue.
                    </div>
                  </div>
                </div>

                {/* 7-Point Mandatory Final Handover Checklist */}
                <div className="p-4 rounded-xl border border-[#D4AF37]/30 bg-[#171717] space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                    <div className="flex items-center gap-2">
                      <FileCheck className="w-4 h-4 text-[#D4AF37]" />
                      <h4 className="text-xs font-bold uppercase tracking-wider text-[#F1D78A] font-cinzel">
                        7-Point Release Checklist (Mandatory)
                      </h4>
                    </div>
                    <span className="text-[10px] text-zinc-400">All must be verified to unlock dispatch</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    <label className="flex items-center gap-2 p-2 rounded-lg bg-zinc-900 border border-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checklist.paymentReceived}
                        onChange={(e) => setChecklist({ ...checklist, paymentReceived: e.target.checked })}
                        className="rounded text-[#D4AF37] focus:ring-0"
                      />
                      <span className="text-zinc-200">1. Full Rental Payment Received</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-zinc-900 border border-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checklist.paymentVerified}
                        onChange={(e) => setChecklist({ ...checklist, paymentVerified: e.target.checked })}
                        className="rounded text-[#D4AF37] focus:ring-0"
                      />
                      <span className="text-zinc-200">2. Payment Slip / Cash Verified</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-zinc-900 border border-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checklist.securityVerified}
                        onChange={(e) => setChecklist({ ...checklist, securityVerified: e.target.checked })}
                        className="rounded text-[#D4AF37] focus:ring-0"
                      />
                      <span className="text-zinc-200">3. ID Card Checked OR Cash Deposit Held</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-zinc-900 border border-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checklist.conditionChecked}
                        onChange={(e) => setChecklist({ ...checklist, conditionChecked: e.target.checked })}
                        className="rounded text-[#D4AF37] focus:ring-0"
                      />
                      <span className="text-zinc-200">4. Dress Condition &amp; Embroidery Checked</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-zinc-900 border border-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checklist.accessoriesChecked}
                        onChange={(e) => setChecklist({ ...checklist, accessoriesChecked: e.target.checked })}
                        className="rounded text-[#D4AF37] focus:ring-0"
                      />
                      <span className="text-zinc-200">5. Dupatta, Potli &amp; Accessories Counted</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-zinc-900 border border-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checklist.prepCompleted}
                        onChange={(e) => setChecklist({ ...checklist, prepCompleted: e.target.checked })}
                        className="rounded text-[#D4AF37] focus:ring-0"
                      />
                      <span className="text-zinc-200">6. Steam Iron &amp; Protective Cover Completed</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-zinc-900 border border-zinc-800 cursor-pointer sm:col-span-2">
                      <input
                        type="checkbox"
                        checked={checklist.customerConfirmed}
                        onChange={(e) => setChecklist({ ...checklist, customerConfirmed: e.target.checked })}
                        className="rounded text-[#D4AF37] focus:ring-0"
                      />
                      <span className="text-amber-300 font-semibold">
                        7. Customer Trial &amp; Handover Acceptance Confirmed
                      </span>
                    </label>
                  </div>
                </div>

                {/* Final Handover Button */}
                <div className="pt-2 space-y-2">
                  {handoverError && (
                    <div className="p-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs">
                      {handoverError}
                    </div>
                  )}
                  <button
                    onClick={handleExecuteHandover}
                    disabled={!allChecklistItemsPassed || isSubmitting}
                    className={`w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold text-xs uppercase tracking-wider transition cursor-pointer ${
                      allChecklistItemsPassed
                        ? 'bg-gradient-to-r from-[#D4AF37] via-[#F1D78A] to-[#AA7C11] text-black shadow-xl hover:brightness-110 active:scale-[0.99]'
                        : 'bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700'
                    }`}
                  >
                    {allChecklistItemsPassed ? (
                      <>
                        <Unlock className="w-4 h-4 text-black" />
                        <span>Confirm Handover &amp; Release Dress (Issue Receipt)</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4 text-zinc-500" />
                        <span>Complete Checklist &amp; Payments to Unlock Handover</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Handover Receipt Modal */}
      {lastHandedOverBooking && (
        <InvoiceModal
          isOpen={showReceiptModal}
          onClose={() => setShowReceiptModal(false)}
          docType="handover_receipt"
          booking={lastHandedOverBooking}
        />
      )}
    </div>
  );
};
