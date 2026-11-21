import React from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { Shield, ShieldAlert, ShieldCheck, DollarSign, UserCheck, AlertTriangle } from 'lucide-react';

export const SecurityDepositsView: React.FC = () => {
  const { bookings, payments, getBookingCashSecurityHeld, formatPKR, language } = useBoutique();

  // Active bookings with deposits
  const activeRentals = bookings.filter((b) => b.status === 'rented_out' || b.status === 'overdue');

  // Total cash security deposits received in history
  const totalSecurityReceived = payments
    .filter((p) => p.type === 'security_deposit')
    .reduce((sum, p) => sum + p.amount, 0);

  // Total cash security deposits refunded
  const totalSecurityRefunded = payments
    .filter((p) => p.type === 'security_refund')
    .reduce((sum, p) => sum + p.amount, 0);

  // Total damage deductions retained (capped at security deposits held)
  const totalDamageDeductions = payments
    .filter((p) => p.type === 'damage_deduction')
    .reduce((sum, p) => sum + p.amount, 0);

  // Net cash currently held in escrow
  const currentlyHeldEscrow = activeRentals.reduce(
    (sum, b) => sum + getBookingCashSecurityHeld(b.id),
    0
  );

  // Active verified ID cards currently held
  const activeIdCards = activeRentals.filter(
    (b) => b.holdOriginalIdCard || b.idCardStatus === 'held_by_studio' || b.securityType === 'id_card'
  );

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-xl font-bold font-cinzel text-white">
              {language === 'ur' ? 'سیکیورٹی ڈیپازٹ امانت فنڈز' : 'Security Escrow & ID Vault'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Segregated escrow accounts — Client deposits &amp; original ID cards held at pickup and returned safely on dress return.
          </p>
        </div>
      </div>

      {/* Primary Escrow Metrics Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Currently Held Cash Escrow */}
        <div className="rounded-2xl border border-amber-500/40 bg-gradient-to-b from-amber-950/20 to-[#141414] p-5">
          <div className="flex items-center justify-between text-zinc-400 mb-2">
            <span className="text-xs uppercase font-bold tracking-wider font-cinzel text-amber-300">
              Active Cash Escrow
            </span>
            <ShieldAlert className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <p className="text-2xl font-black text-amber-300 font-cinzel">{formatPKR(currentlyHeldEscrow)}</p>
          <span className="text-[11px] text-zinc-400">
            Held across {activeRentals.filter((b) => getBookingCashSecurityHeld(b.id) > 0).length} active rentals (Total historic: {formatPKR(totalSecurityReceived)})
          </span>
        </div>

        {/* Total Historically Refunded */}
        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5">
          <div className="flex items-center justify-between text-zinc-400 mb-2">
            <span className="text-xs uppercase font-bold tracking-wider font-cinzel">Total Refunded</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-2xl font-bold text-emerald-400 font-cinzel">{formatPKR(totalSecurityRefunded)}</p>
          <span className="text-[11px] text-zinc-500">Returned safely to clients</span>
        </div>

        {/* Damage Deductions & Charges */}
        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5">
          <div className="flex items-center justify-between text-zinc-400 mb-2">
            <span className="text-xs uppercase font-bold tracking-wider font-cinzel">Damage Charges</span>
            <AlertTriangle className="w-4 h-4 text-rose-400" />
          </div>
          <p className="text-2xl font-bold text-rose-400 font-cinzel">{formatPKR(totalDamageDeductions)}</p>
          <span className="text-[11px] text-zinc-500">Compensated fabric &amp; embroidery repairs</span>
        </div>

        {/* Verified ID Cards in Safe */}
        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5">
          <div className="flex items-center justify-between text-zinc-400 mb-2">
            <span className="text-xs uppercase font-bold tracking-wider font-cinzel">Active ID Cards</span>
            <UserCheck className="w-4 h-4 text-[#D4AF37]" />
          </div>
          <p className="text-2xl font-bold text-white font-cinzel">{activeIdCards.length}</p>
          <span className="text-[11px] text-zinc-500">Original ID cards held in safe vault</span>
        </div>
      </div>

      {/* Active Escrow Audit Table */}
      <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-6 space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
          <div>
            <h3 className="text-sm font-bold font-cinzel text-white">Active Escrow Holdings per Booking</h3>
            <p className="text-xs text-zinc-400">Garments currently out with clients and their corresponding security collateral</p>
          </div>
          <span className="text-xs font-mono text-zinc-400">{activeRentals.length} Out on Rental</span>
        </div>

        {activeRentals.length === 0 ? (
          <p className="text-xs text-zinc-500 text-center py-6">No garments are currently out on rental.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#1A1A1A] text-[#F1D78A] uppercase font-cinzel text-[11px] border-b border-zinc-800">
                <tr>
                  <th className="p-3">Booking #</th>
                  <th className="p-3">Client</th>
                  <th className="p-3">Dress Name</th>
                  <th className="p-3">Expected Return</th>
                  <th className="p-3">Security Mode</th>
                  <th className="p-3 text-right">Escrow Amount / ID #</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                {activeRentals.map((b) => {
                  const cashHeld = getBookingCashSecurityHeld(b.id);
                  const hasId = Boolean(b.holdOriginalIdCard || b.idCardStatus === 'held_by_studio' || b.securityType === 'id_card');
                  return (
                    <tr key={b.id} className="hover:bg-[#1A1A1A]/50">
                      <td className="p-3 font-mono font-bold text-amber-300">{b.bookingNumber}</td>
                      <td className="p-3 font-bold text-white">{b.customerName}</td>
                      <td className="p-3 text-zinc-300">{b.productName}</td>
                      <td className="p-3 font-medium text-white">{b.expectedReturnDate}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded bg-zinc-800 text-zinc-300 text-[10px] uppercase font-mono">
                          {hasId && cashHeld > 0
                            ? 'ID + Cash Escrow'
                            : cashHeld > 0
                            ? 'Cash Escrow'
                            : 'Original ID Held'}
                        </span>
                      </td>
                      <td className="p-3 text-right font-bold text-white">
                        {cashHeld > 0 && hasId
                          ? `${formatPKR(cashHeld)} + ${b.idCardType || 'CNIC'} (${b.idCardNumberMasked || 'Verified'})`
                          : cashHeld > 0
                          ? formatPKR(cashHeld)
                          : `${b.idCardType || 'CNIC'} (${b.idCardNumberMasked || 'Verified'})`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
