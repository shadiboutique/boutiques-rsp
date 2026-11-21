import React, { useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { Booking } from '../types';
import { InvoiceModal } from '../components/InvoiceModal';
import { diffDaysDateStr, getKarachiDateString } from '../lib/dateUtils';
import {
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Calendar,
  Sparkles,
  Printer,
  FileCheck2,
  XCircle,
} from 'lucide-react';
import confetti from 'canvas-confetti';

export const DressReturnsView: React.FC = () => {
  const { bookings, processReturn, getBookingCashSecurityHeld, formatPKR, currentUser, settings, language } = useBoutique();

  // Active rented out dresses
  const activeRentals = bookings.filter((b) => b.status === 'rented_out' || b.status === 'overdue');

  const [selectedBookingId, setSelectedBookingId] = useState<string>(activeRentals[0]?.id || '');
  const selectedBooking = bookings.find((b) => b.id === selectedBookingId);

  const todayStr = getKarachiDateString();
  const [actualReturnDate, setActualReturnDate] = useState(todayStr);
  const [dressCondition, setDressCondition] = useState('Excellent Condition (No Damage)');
  const [hasDamage, setHasDamage] = useState(false);
  const [damageNotes, setDamageNotes] = useState('');
  const [damageDeduction, setDamageDeduction] = useState<number>(0);
  const [isLate, setIsLate] = useState(false);
  const [lateFees, setLateFees] = useState<number>(0);
  const [returnNotes, setReturnNotes] = useState('');

  const [inspectionChecks, setInspectionChecks] = useState({
    fabricChecked: false,
    embroideryIntact: false,
    accessoriesReturned: false,
    liningDryCleanCheck: false,
  });

  const [confirmIdReturned, setConfirmIdReturned] = useState(false);
  const [confirmCashReturned, setConfirmCashReturned] = useState(false);
  const [damagePaymentMethod, setDamagePaymentMethod] = useState<'cash' | 'bank_transfer' | 'easypaisa' | 'jazzcash' | 'credit_card'>('cash');
  const [returnError, setReturnError] = useState<string | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showRefundModal, setShowRefundModal] = useState(false);
  const [lastReturnedBooking, setLastReturnedBooking] = useState<Booking | null>(null);

  const handleSelectRental = (id: string) => {
    setSelectedBookingId(id);
    setReturnError(null);
    const b = bookings.find((item) => item.id === id);
    if (b) {
      // Check if overdue using exact Asia/Karachi calendar days
      const diffDays = diffDaysDateStr(b.expectedReturnDate, actualReturnDate);

      setIsLate(diffDays > 0);
      setLateFees(0);

      setHasDamage(false);
      setDamageDeduction(0);
      setDamageNotes('');
      setConfirmIdReturned(false);
      setConfirmCashReturned(false);
      setInspectionChecks({
        fabricChecked: false,
        embroideryIntact: false,
        accessoriesReturned: false,
        liningDryCleanCheck: false,
      });
    }
  };

  const depositHeld = selectedBooking ? getBookingCashSecurityHeld(selectedBooking.id) : 0;
  const hadIdCard = Boolean(
    selectedBooking &&
      (selectedBooking.holdOriginalIdCard ||
        selectedBooking.idCardStatus === 'held_by_studio' ||
        (selectedBooking.securityType === 'id_card' && selectedBooking.idCardStatus !== 'not_used'))
  );
  const totalReturnCharges = Math.max(0, Number(damageDeduction) || 0) + Math.max(0, Number(lateFees) || 0);
  const netRefundAmount = Math.max(0, depositHeld - totalReturnCharges);
  const extraChargesToCollect = Math.max(0, totalReturnCharges - depositHeld);

  const allChecksComplete =
    inspectionChecks.fabricChecked &&
    inspectionChecks.embroideryIntact &&
    inspectionChecks.accessoriesReturned &&
    inspectionChecks.liningDryCleanCheck &&
    (!hadIdCard || confirmIdReturned) &&
    (depositHeld <= 0 || confirmCashReturned);

  const handleExecuteReturn = async () => {
    if (!selectedBooking || !allChecksComplete) return;
    setReturnError(null);
    setIsSubmitting(true);

    try {
      const res = await processReturn(selectedBooking.id, {
        actualReturnDate,
        staffName: currentUser.name,
        dressCondition: hasDamage ? `Damage Detected: ${damageNotes}` : dressCondition,
        damageDeduction: Number(damageDeduction),
        damageNotes,
        lateFees: Number(lateFees),
        refundAmount: netRefundAmount,
        extraDamageCollected: extraChargesToCollect,
        damagePaymentMethod,
        idCardReturnedConfirmed: hadIdCard ? confirmIdReturned : undefined,
        cashSecurityReturnedConfirmed: depositHeld > 0 ? confirmCashReturned : undefined,
        notes: returnNotes,
      });

      if (res.success) {
        confetti({ particleCount: 75, spread: 60, origin: { y: 0.6 } });
        setLastReturnedBooking({
          ...selectedBooking,
          status: 'returned',
          actualReturnDate,
          idCardStatus: hadIdCard ? 'returned' : selectedBooking.idCardStatus,
          damageDeduction: Number(damageDeduction),
          lateFees: Number(lateFees),
          refundAmount: netRefundAmount,
        });
        setShowRefundModal(true);
        const remainingActive = activeRentals.filter((r) => r.id !== selectedBooking.id);
        setSelectedBookingId(remainingActive[0]?.id || '');
      } else {
        setReturnError(res.error || 'Could not process return.');
      }
    } catch (err) {
      console.error('Return processing error:', err);
      setReturnError('Unexpected error processing return.');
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
            <RotateCcw className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-xl font-bold font-cinzel text-white">
              {language === 'ur' ? 'لباس کی واپسی و سیکیورٹی معائنہ' : 'Dress Return & Security Refund'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Inspection checklist, damage deduction, late penalty calculation, and security deposit release.
          </p>
        </div>

        <div className="px-3 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs font-bold font-mono">
          {activeRentals.length} Currently Rented Out
        </div>
      </div>

      {activeRentals.length === 0 ? (
        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-12 text-center text-zinc-400 space-y-3">
          <RotateCcw className="w-12 h-12 mx-auto text-zinc-600" />
          <h3 className="text-base font-bold text-white font-cinzel">No Dresses Awaiting Return</h3>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto">
            All rented dresses have been returned to the boutique. When a dress is handed over to a client, it will appear here for return inspection.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Active Rentals List */}
          <div className="lg:col-span-4 space-y-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400 font-cinzel">
              Active Rentals ({activeRentals.length})
            </h3>

            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {activeRentals.map((b) => {
                const isSelected = b.id === selectedBookingId;
                const isOverdue = b.status === 'overdue' || Boolean(b.expectedReturnDate && b.expectedReturnDate < todayStr);
                return (
                  <button
                    key={b.id}
                    onClick={() => handleSelectRental(b.id)}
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
                          isOverdue ? 'bg-rose-500/20 text-rose-400 animate-pulse' : 'bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        {isOverdue ? 'Overdue Return' : 'Due: ' + b.expectedReturnDate}
                      </span>
                    </div>

                    <p className="text-xs font-semibold text-[#F1D78A]">{b.customerName}</p>
                    <p className="text-[11px] text-zinc-400 line-clamp-1">{b.productName}</p>

                    <div className="flex justify-between items-center text-[10px] text-zinc-500 mt-2 pt-2 border-t border-zinc-800/80">
                      <span>Deposit: {b.securityType === 'cash_deposit' ? formatPKR(b.securityDepositAmount) : 'ID Card'}</span>
                      <span className="text-zinc-300 font-mono">Dispatched: {b.deliveryDate}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Column: Return Inspection & Refund Workflow */}
          {selectedBooking && (
            <div className="lg:col-span-8 space-y-5">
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

                  <div className="text-right text-xs">
                    <span className="text-[10px] uppercase font-bold text-zinc-500 font-cinzel block">
                      Expected Return Date
                    </span>
                    <span className="text-sm font-bold text-white">{selectedBooking.expectedReturnDate}</span>
                  </div>
                </div>

                {/* Return Date & Condition Check */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block text-zinc-400 mb-1 font-semibold">Actual Return Date</label>
                    <input
                      type="date"
                      value={actualReturnDate}
                      onChange={(e) => {
                        setActualReturnDate(e.target.value);
                        const diffDays = diffDaysDateStr(selectedBooking.expectedReturnDate, e.target.value);
                        setIsLate(diffDays > 0);
                        setLateFees(0);
                      }}
                      className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-zinc-400 mb-1 font-semibold">Inspection Officer</label>
                    <input
                      type="text"
                      disabled
                      value={currentUser.name}
                      className="w-full rounded-xl border border-zinc-800 bg-zinc-900/50 p-2.5 text-zinc-400"
                    />
                  </div>
                </div>

                {/* Inspection Checklist */}
                <div className="p-4 rounded-xl border border-zinc-800 bg-[#171717] space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-white font-cinzel">
                      Dress Condition Inspection Checklist
                    </h4>
                    <span className="text-[10px] text-zinc-400">All must be checked</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    <label className="flex items-center gap-2 p-2 rounded-lg bg-zinc-900 border border-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inspectionChecks.fabricChecked}
                        onChange={(e) => setInspectionChecks({ ...inspectionChecks, fabricChecked: e.target.checked })}
                        className="rounded text-[#D4AF37]"
                      />
                      <span>1. Fabric Free of Tears / Burns</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-zinc-900 border border-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inspectionChecks.embroideryIntact}
                        onChange={(e) => setInspectionChecks({ ...inspectionChecks, embroideryIntact: e.target.checked })}
                        className="rounded text-[#D4AF37]"
                      />
                      <span>2. Zardozi / Dabka / Tilla Intact</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-zinc-900 border border-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inspectionChecks.accessoriesReturned}
                        onChange={(e) => setInspectionChecks({ ...inspectionChecks, accessoriesReturned: e.target.checked })}
                        className="rounded text-[#D4AF37]"
                      />
                      <span>3. Dupatta &amp; Potli Pouch Counted</span>
                    </label>

                    <label className="flex items-center gap-2 p-2 rounded-lg bg-zinc-900 border border-zinc-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inspectionChecks.liningDryCleanCheck}
                        onChange={(e) => setInspectionChecks({ ...inspectionChecks, liningDryCleanCheck: e.target.checked })}
                        className="rounded text-[#D4AF37]"
                      />
                      <span>4. Inner Cancan &amp; Lining Checked</span>
                    </label>
                  </div>
                </div>

                {/* Damage & Deduction Section */}
                <div className="p-4 rounded-xl border border-zinc-800 bg-[#171717] space-y-3 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white font-cinzel">Was Any Damage or Staining Observed?</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setHasDamage(false);
                          setDamageDeduction(0);
                        }}
                        className={`px-3 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                          !hasDamage ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300' : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                        }`}
                      >
                        No Damage (Full Refund)
                      </button>
                      <button
                        type="button"
                        onClick={() => setHasDamage(true)}
                        className={`px-3 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                          hasDamage ? 'border-rose-500 bg-rose-500/20 text-rose-300' : 'border-zinc-700 bg-zinc-900 text-zinc-400'
                        }`}
                      >
                        Damage Found (Deduction)
                      </button>
                    </div>
                  </div>

                  {hasDamage && (
                    <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/5 space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <div>
                          <label className="text-[10px] text-zinc-400 block mb-1">
                            Damage Repair / Cleaning Deduction (PKR) *
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={damageDeduction}
                            onChange={(e) => setDamageDeduction(Math.max(0, Number(e.target.value) || 0))}
                            placeholder="e.g. 2000"
                            className="w-full rounded-lg border border-rose-500/50 bg-black p-2 text-rose-300 font-bold"
                          />
                        </div>
                        <div>
                          <label className="text-[10px] text-zinc-400 block mb-1">Damage Description &amp; Reason *</label>
                          <input
                            type="text"
                            value={damageNotes}
                            onChange={(e) => setDamageNotes(e.target.value)}
                            placeholder="e.g. Minor embroidery snag on hem, needs artisan repair"
                            className="w-full rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Late return fee (defaults to 0, optional manual override) */}
                  {isLate && (
                    <div className="p-2.5 rounded-lg border border-amber-500/40 bg-amber-500/10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-400" />
                        <span className="text-amber-300 font-semibold">Past Return Date — Late Fee (Optional, Default 0)</span>
                      </div>
                      <input
                        type="number"
                        min={0}
                        value={lateFees}
                        onChange={(e) => setLateFees(Math.max(0, Number(e.target.value) || 0))}
                        className="w-32 rounded-lg border border-amber-500/40 bg-black px-2.5 py-1 text-right font-bold text-amber-300"
                      />
                    </div>
                  )}
                </div>

                {/* Security Deposit & ID Card Return Settlement Card */}
                <div className="p-4 rounded-xl border border-[#D4AF37]/30 bg-black space-y-3 text-xs">
                  <div className="flex justify-between items-center pb-2 border-b border-zinc-800">
                    <span className="font-bold text-white uppercase font-cinzel">Security Settlement &amp; Return Confirmation</span>
                    <span className="text-zinc-400 font-mono">
                      {depositHeld > 0 && hadIdCard
                        ? 'ID Card + Cash Escrow'
                        : depositHeld > 0
                        ? 'Cash Escrow'
                        : 'Verified ID Card'}
                    </span>
                  </div>

                  {depositHeld > 0 && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-zinc-400">
                        <span>Cash Security Held:</span>
                        <span className="font-semibold text-white">{formatPKR(depositHeld)}</span>
                      </div>
                      {totalReturnCharges > 0 && (
                        <div className="flex justify-between text-rose-400">
                          <span>Damage + Late Charges Deduction:</span>
                          <span className="font-semibold">-{formatPKR(totalReturnCharges)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-sm font-bold text-emerald-400 pt-1 border-t border-zinc-800">
                        <span>Net Security Refund to Customer:</span>
                        <span>{formatPKR(netRefundAmount)}</span>
                      </div>
                    </div>
                  )}

                  {extraChargesToCollect > 0 && (
                    <div className="p-3 rounded-lg border border-amber-500/40 bg-amber-500/10 space-y-2">
                      <div className="flex justify-between items-center font-bold text-amber-300">
                        <span>Damage / Late Charge Due from Customer:</span>
                        <span>{formatPKR(extraChargesToCollect)}</span>
                      </div>
                      <div>
                        <label className="text-[10px] text-zinc-300 block mb-1">Collected Via</label>
                        <select
                          value={damagePaymentMethod}
                          onChange={(e) => setDamagePaymentMethod(e.target.value as any)}
                          className="w-full rounded-lg border border-zinc-700 bg-zinc-900 p-2 text-xs text-white"
                        >
                          <option value="cash">Cash</option>
                          <option value="bank_transfer">Bank Transfer</option>
                          <option value="easypaisa">EasyPaisa</option>
                          <option value="jazzcash">JazzCash</option>
                        </select>
                      </div>
                    </div>
                  )}

                  {/* Mandatory Confirmation Checkboxes */}
                  {hadIdCard && (
                    <label
                      className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer ${
                        confirmIdReturned ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-zinc-800 bg-zinc-900/70'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={confirmIdReturned}
                        onChange={(e) => setConfirmIdReturned(e.target.checked)}
                        className="mt-0.5 rounded text-[#D4AF37]"
                      />
                      <div>
                        <span className="font-bold text-white block">
                          I returned the customer&apos;s original ID card ({selectedBooking.idCardType || 'CNIC'}:{' '}
                          {selectedBooking.idCardNumberMasked || 'Verified'})
                        </span>
                        <span className="text-[10px] text-zinc-400">
                          Return stays blocked until you confirm the original ID card was handed back.
                        </span>
                      </div>
                    </label>
                  )}

                  {depositHeld > 0 && (
                    <label
                      className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer ${
                        confirmCashReturned ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-zinc-800 bg-zinc-900/70'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={confirmCashReturned}
                        onChange={(e) => setConfirmCashReturned(e.target.checked)}
                        className="mt-0.5 rounded text-[#D4AF37]"
                      />
                      <div>
                        <span className="font-bold text-white block">
                          I returned / settled the customer&apos;s cash security deposit ({formatPKR(netRefundAmount)})
                        </span>
                        <span className="text-[10px] text-zinc-400">
                          Return stays blocked until you confirm cash security was returned/settled.
                        </span>
                      </div>
                    </label>
                  )}
                </div>

                {returnError && (
                  <div className="p-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs">
                    {returnError}
                  </div>
                )}

                {/* Final Return Button */}
                <button
                  onClick={handleExecuteReturn}
                  disabled={!allChecksComplete || isSubmitting}
                  className={`w-full py-3.5 rounded-xl font-bold text-xs uppercase tracking-wider transition cursor-pointer ${
                    allChecksComplete
                      ? 'bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] text-black shadow-lg hover:brightness-110 active:scale-[0.99]'
                      : 'bg-zinc-800 text-zinc-500 cursor-not-allowed border border-zinc-700'
                  }`}
                >
                  {allChecksComplete
                    ? '✓ Complete Return Inspection & Release Security'
                    : 'Complete Inspection & Confirm Security Return to Finalize'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Security Refund Receipt Modal */}
      {lastReturnedBooking && (
        <InvoiceModal
          isOpen={showRefundModal}
          onClose={() => setShowRefundModal(false)}
          docType="security_refund_receipt"
          booking={lastReturnedBooking}
        />
      )}
    </div>
  );
};
