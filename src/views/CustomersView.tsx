import React, { useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { Customer } from '../types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  Users,
  Search,
  Plus,
  Phone,
  Share2,
  Calendar,
  CreditCard,
  MapPin,
  Clock,
  Ruler,
  Scissors,
  X,
  Trash2,
} from 'lucide-react';

export const CustomersView: React.FC = () => {
  const { customers, bookings, sales, customOrders, addCustomer, updateCustomer, deleteCustomer, formatPKR, generateWhatsAppLink, language, settings } = useBoutique();

  const [search, setSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerToDelete, setCustomerToDelete] = useState<Customer | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  const [newCust, setNewCust] = useState({
    name: '',
    phone: '',
    whatsapp: '',
    address: '',
    notes: '',
  });

  const filteredCustomers = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.phone.includes(search) ||
      c.address.toLowerCase().includes(search.toLowerCase())
  );

  const handleCreateCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCust.name || !newCust.phone) return;
    await addCustomer({
      ...newCust,
      whatsapp: newCust.whatsapp || newCust.phone,
    });
    setNewCust({ name: '', phone: '', whatsapp: '', address: '', notes: '' });
    setIsAddModalOpen(false);
  };

  const customerBookings = selectedCustomer
    ? bookings.filter((b) => b.customerId === selectedCustomer.id || b.customerPhone === selectedCustomer.phone)
    : [];

  const customerCustomOrders = selectedCustomer
    ? customOrders.filter((o) => o.customerId === selectedCustomer.id || o.customerPhone === selectedCustomer.phone)
    : [];

  const customerSales = selectedCustomer
    ? sales.filter((s) => s.customerId === selectedCustomer.id || s.customerPhone === selectedCustomer.phone)
    : [];

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-xl font-bold font-cinzel text-white">
              {language === 'ur' ? 'گاہکوں کا ریکارڈ (CRM)' : 'Customer CRM & History'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Client profiles, lifetime bookings, direct WhatsApp contact, and pending balances.
          </p>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] px-4 py-2 text-xs font-bold text-black hover:brightness-110 transition shadow-lg cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Client Profile</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="relative w-full sm:w-80">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by client name, mobile #..."
          className="w-full rounded-xl border border-zinc-800 bg-[#161616] pl-9 pr-3 py-2 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#D4AF37] focus:outline-none"
        />
      </div>

      {/* Customers Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredCustomers.map((c) => {
          return (
            <div
              key={c.id}
              className="rounded-2xl border border-zinc-800 bg-[#141414] p-5 hover:border-[#D4AF37]/50 transition shadow-lg space-y-4 flex flex-col justify-between"
            >
              <div>
                <div className="flex justify-between items-start">
                  <div>
                    <h3 className="font-bold text-base text-white font-cinzel">{c.name}</h3>
                    <p className="text-xs text-[#F1D78A] font-mono mt-0.5">{c.phone}</p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <a
                      href={generateWhatsAppLink(
                        c.whatsapp || c.phone,
                        `Assalam-o-Alaikum ${c.name}! Hope you are doing well. This is ${settings.businessName || 'BOUTIQUE RSP'} following up on your luxury bridal requirements.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-xl bg-emerald-600/20 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-600 hover:text-white transition cursor-pointer"
                      title="Send WhatsApp message"
                    >
                      <Share2 className="w-4 h-4" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setCustomerToDelete(c)}
                      className="p-2 rounded-xl bg-zinc-900 text-zinc-400 border border-zinc-800 hover:text-rose-400 hover:border-rose-500/40 transition cursor-pointer"
                      title="Remove client profile"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 text-xs text-zinc-400 space-y-1">
                  <p className="flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                    <span>{c.address || 'Address not listed'}</span>
                  </p>
                  {c.notes && (
                    <p className="text-[11px] text-zinc-500 italic mt-1 line-clamp-2">"{c.notes}"</p>
                  )}
                </div>

                {/* Spending stats */}
                <div className="mt-4 grid grid-cols-3 gap-1.5 sm:gap-2 p-2.5 rounded-xl bg-[#1A1A1A] border border-zinc-800/80 text-xs">
                  <div className="min-w-0">
                    <span className="text-[9px] text-zinc-500 uppercase block truncate">Bookings</span>
                    <span className="font-bold text-white truncate block">{c.totalBookings || 0}</span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[9px] text-zinc-500 uppercase block truncate">Total Spent</span>
                    <span className="font-bold text-[#F1D78A] truncate block">{formatPKR(c.totalSpent || 0)}</span>
                  </div>
                  <div className="min-w-0">
                    <span className="text-[9px] text-zinc-500 uppercase block truncate">Pending</span>
                    <span className={`font-bold truncate block ${c.pendingBalance > 0 ? 'text-amber-400' : 'text-zinc-500'}`}>
                      {formatPKR(c.pendingBalance || 0)}
                    </span>
                  </div>
                </div>
              </div>

              {/* View History Trigger */}
              <button
                onClick={() => setSelectedCustomer(c)}
                className="w-full text-center py-2 rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-semibold text-zinc-200 hover:border-[#D4AF37] hover:text-[#F1D78A] transition cursor-pointer"
              >
                View Full Booking History
              </button>
            </div>
          );
        })}
      </div>

      {/* Customer Full History Drawer Modal */}
      {selectedCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-[#D4AF37]/40 bg-[#141414] p-6 shadow-2xl space-y-5 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <div>
                <h3 className="text-base font-bold font-cinzel text-white">{selectedCustomer.name} Profile</h3>
                <p className="text-xs text-zinc-400">Phone: {selectedCustomer.phone} • {selectedCustomer.address}</p>
              </div>
              <button
                onClick={() => setSelectedCustomer(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Customer Saved Measurements */}
            {selectedCustomer.savedMeasurements && Object.keys(selectedCustomer.savedMeasurements).length > 0 && (
              <div className="p-3.5 rounded-xl bg-black/60 border border-zinc-800 space-y-2">
                <div className="flex items-center gap-2">
                  <Ruler className="w-3.5 h-3.5 text-[#C5A85C]" />
                  <h4 className="font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel text-xs">
                    Saved Client Measurements
                  </h4>
                </div>
                <div className="space-y-2">
                  {Object.entries(selectedCustomer.savedMeasurements).map(([cat, meas]) => (
                    <div key={cat} className="p-2 rounded bg-zinc-900 border border-zinc-800 text-xs">
                      <span className="font-bold text-white block mb-1">{cat}</span>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[11px] text-zinc-300">
                        {meas.chest && <span>Chest: {meas.chest}"</span>}
                        {meas.bust && <span>Bust: {meas.bust}"</span>}
                        {meas.waist && <span>Waist: {meas.waist}"</span>}
                        {meas.hip && <span>Hip: {meas.hip}"</span>}
                        {meas.shoulder && <span>Shoulder: {meas.shoulder}"</span>}
                        {meas.sleeveLength && <span>Sleeves: {meas.sleeveLength}"</span>}
                        {meas.lehengaLength && <span>Lehenga: {meas.lehengaLength}"</span>}
                        {meas.maxiLength && <span>Maxi: {meas.maxiLength}"</span>}
                        {meas.sherwaniLength && <span>Sherwani: {meas.sherwaniLength}"</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Bespoke Custom Orders */}
            {customerCustomOrders.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5">
                  <Scissors className="w-3.5 h-3.5 text-[#C5A85C]" />
                  <h4 className="font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel text-xs">
                    Bespoke Custom Orders ({customerCustomOrders.length})
                  </h4>
                </div>
                <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-xl overflow-hidden bg-black/40">
                  {customerCustomOrders.map((o) => (
                    <div key={o.id} className="p-3 flex justify-between items-center text-xs">
                      <div>
                        <span className="font-mono text-amber-300 font-bold">{o.orderNumber}</span>
                        <p className="font-bold text-white">{o.dressName}</p>
                        <p className="text-[10px] text-zinc-500">
                          {o.category} • Delivery: {o.targetDeliveryDate} • Status: {o.productionStatus.replace(/_/g, ' ')}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-white">{formatPKR(o.agreedPrice)}</p>
                        <p className="text-[10px] text-amber-400">Balance: {formatPKR(o.remainingBalance)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* History Table */}
            <div className="space-y-4 text-xs">
              <h4 className="font-bold uppercase tracking-wider text-white font-cinzel text-xs">
                Rental Bookings History ({customerBookings.length})
              </h4>
              {customerBookings.length === 0 ? (
                <p className="text-zinc-500 text-xs">No rental bookings on record for this customer.</p>
              ) : (
                <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-xl overflow-hidden bg-black/40">
                  {customerBookings.map((b) => (
                    <div key={b.id} className="p-3 flex justify-between items-center text-xs">
                      <div>
                        <span className="font-mono text-amber-300 font-bold">{b.bookingNumber}</span>
                        <p className="font-bold text-white">{b.productName}</p>
                        <p className="text-[10px] text-zinc-500">
                          {b.rentalStartDate} to {b.expectedReturnDate} • Status: {b.status}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-white">{formatPKR(b.negotiatedRentalPrice)}</p>
                        <p className="text-[10px] text-emerald-400">Paid: {formatPKR(b.advancePaid)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {customerSales.length > 0 && (
                <>
                  <h4 className="font-bold uppercase tracking-wider text-white font-cinzel text-xs pt-2">
                    Direct Sales Purchases ({customerSales.length})
                  </h4>
                  <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-xl overflow-hidden bg-black/40">
                    {customerSales.map((s) => (
                      <div key={s.id} className="p-3 flex justify-between items-center text-xs">
                        <div>
                          <span className="font-mono text-amber-300 font-bold">{s.invoiceNumber}</span>
                          <p className="font-bold text-white">{s.productName}</p>
                          <p className="text-[10px] text-zinc-500">Date: {s.saleDate}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-bold text-white">{formatPKR(s.finalAmount)}</p>
                          <p className="text-[10px] text-emerald-400">Paid: {formatPKR(s.paidAmount)}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add Client Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-[#161616] p-5 sm:p-6 shadow-2xl space-y-4 my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-2 border-b border-zinc-800">
              <h3 className="text-sm font-bold font-cinzel text-white">Add New Customer</h3>
              <button onClick={() => setIsAddModalOpen(false)} className="text-zinc-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustomer} className="space-y-3 text-xs">
              <div>
                <label className="block text-zinc-400 mb-1 font-bold">Client Name *</label>
                <input
                  type="text"
                  required
                  value={newCust.name}
                  onChange={(e) => setNewCust({ ...newCust, name: e.target.value })}
                  placeholder="e.g. Fatima Tariq"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1 font-bold">Phone Number *</label>
                <input
                  type="tel"
                  required
                  value={newCust.phone}
                  onChange={(e) => setNewCust({ ...newCust, phone: e.target.value })}
                  placeholder="0300-1234567"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">WhatsApp Number</label>
                <input
                  type="tel"
                  value={newCust.whatsapp}
                  onChange={(e) => setNewCust({ ...newCust, whatsapp: e.target.value })}
                  placeholder="923001234567"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Address / City</label>
                <input
                  type="text"
                  value={newCust.address}
                  onChange={(e) => setNewCust({ ...newCust, address: e.target.value })}
                  placeholder="Gulberg, Lahore"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white"
                />
              </div>

              <div>
                <label className="block text-zinc-400 mb-1">Preferences / Notes</label>
                <textarea
                  rows={2}
                  value={newCust.notes}
                  onChange={(e) => setNewCust({ ...newCust, notes: e.target.value })}
                  placeholder="Wedding date in December, prefers pastel shades..."
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white resize-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-zinc-800 text-zinc-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] text-black font-bold"
                >
                  Save Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog
        isOpen={Boolean(customerToDelete)}
        title="Remove Client Profile"
        itemName={customerToDelete ? `${customerToDelete.name} (${customerToDelete.phone})` : ''}
        message="Are you sure you want to remove this customer profile from the CRM directory?"
        confirmLabel="Remove Client"
        onCancel={() => setCustomerToDelete(null)}
        onConfirm={async () => {
          if (customerToDelete) {
            await deleteCustomer(customerToDelete.id);
            if (selectedCustomer?.id === customerToDelete.id) {
              setSelectedCustomer(null);
            }
            setCustomerToDelete(null);
          }
        }}
      />
    </div>
  );
};
