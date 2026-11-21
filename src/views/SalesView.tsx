import React, { useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { Sale, Payment, Product } from '../types';
import { InvoiceModal } from '../components/InvoiceModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  ShoppingBag,
  Plus,
  Search,
  Printer,
  DollarSign,
  CreditCard,
  User,
  Phone,
  ArrowRight,
  Shirt,
  Calendar,
  CheckCircle,
  Tag,
  Clock,
  Scissors,
  Crown,
  Trash2,
  Banknote,
  X,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface SalesViewProps {
  onNewSaleClick?: (productId?: string) => void;
}

export const SalesView: React.FC<SalesViewProps> = ({ onNewSaleClick }) => {
  const { products, customers, sales, createSale, deleteSale, collectPayment, formatPKR, language, addCustomer } = useBoutique();

  const [activeTab, setActiveTab] = useState<'invoices' | 'catalog'>('invoices');
  const [search, setSearch] = useState('');
  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [saleToDelete, setSaleToDelete] = useState<Sale | null>(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);

  // Collect Sale Balance Modal
  const [collectSaleTarget, setCollectSaleTarget] = useState<Sale | null>(null);
  const [collectAmount, setCollectAmount] = useState<number>(0);
  const [collectMethod, setCollectMethod] = useState<Payment['method']>('cash');
  const [collectRef, setCollectRef] = useState('');

  // Quick sale modal fallback if onNewSaleClick not supplied
  const [isModalOpen, setIsModalOpen] = useState(false);
  const saleProducts = products.filter((p) => p.availableFor !== 'rental_only' && (p.availableQuantity ?? 0) > 0);
  const [selectedProductId, setSelectedProductId] = useState<string>(saleProducts[0]?.id || products[0]?.id || '');
  const selectedProd = products.find((p) => p.id === selectedProductId) || products[0];

  const [customerId, setCustomerId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');

  const [negotiatedPrice, setNegotiatedPrice] = useState<number>(selectedProd?.defaultSellingPrice || 50000);
  const [discount, setDiscount] = useState<number>(0);
  const [additionalCharges, setAdditionalCharges] = useState<number>(0);
  const [paidAmount, setPaidAmount] = useState<number>(selectedProd?.defaultSellingPrice || 50000);
  const [paymentMethod, setPaymentMethod] = useState<Payment['method']>('cash');
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleProductChange = (prodId: string) => {
    setSelectedProductId(prodId);
    const prod = products.find((p) => p.id === prodId);
    if (prod) {
      setNegotiatedPrice(prod.defaultSellingPrice);
      setPaidAmount(prod.defaultSellingPrice);
    }
  };

  const handleCustomerSelect = (id: string) => {
    setCustomerId(id);
    const c = customers.find((item) => item.id === id);
    if (c) {
      setCustomerName(c.name);
      setCustomerPhone(c.phone);
    }
  };

  const finalAmount = Math.max(0, negotiatedPrice + additionalCharges - discount);
  const remainingBal = Math.max(0, finalAmount - paidAmount);

  const handleCreateSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerName || !customerPhone || !selectedProductId) return;
    setIsSubmitting(true);

    try {
      let finalCustId = customerId;
      if (!finalCustId) {
        const newCust = await addCustomer({
          name: customerName,
          phone: customerPhone,
          whatsapp: customerPhone,
          address: 'Walk-in Boutique Client',
        });
        finalCustId = newCust.id;
      }

      const res = await createSale({
        productId: selectedProductId,
        customerId: finalCustId,
        customerName,
        customerPhone,
        defaultPrice: selectedProd.defaultSellingPrice,
        negotiatedPrice: Number(negotiatedPrice),
        discount: Number(discount),
        additionalCharges: Number(additionalCharges),
        paidAmount: Number(paidAmount),
        paymentMethod,
        notes,
      });

      if (res.success && res.sale) {
        confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } });
        setSelectedSale(res.sale);
        setIsModalOpen(false);
        setShowInvoiceModal(true);
      }
    } catch (err) {
      console.error('Sale error:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredSales = sales.filter(
    (s) =>
      s.invoiceNumber.toLowerCase().includes(search.toLowerCase()) ||
      s.customerName.toLowerCase().includes(search.toLowerCase()) ||
      s.productName.toLowerCase().includes(search.toLowerCase())
  );

  const filteredCatalog = saleProducts.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.category.toLowerCase().includes(search.toLowerCase()) ||
      (p.fabric && p.fabric.toLowerCase().includes(search.toLowerCase())) ||
      (p.color && p.color.toLowerCase().includes(search.toLowerCase()))
  );

  const totalSalesRevenue = sales.reduce((sum, s) => sum + (s.finalAmount || 0), 0);
  const totalCollected = sales.reduce((sum, s) => sum + (s.paidAmount || 0), 0);
  const totalPending = sales.reduce((sum, s) => sum + (s.remainingBalance || 0), 0);

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-[#C5A85C]" />
            <h2 className="text-xl sm:text-2xl font-bold font-cinzel text-gold-gradient">
              {language === 'ur' ? 'براہ راست فروخت و شاپنگ پورٹل' : 'DIRECT SALES & RETAIL INVOICES'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400 mt-0.5">
            {language === 'ur'
              ? 'کاؤنٹر سیلز، گاہکوں کے انوائسز، ریٹیل کیٹلاگ، اور ادائیگیوں کا باضابطہ ریکارڈ۔'
              : 'Direct sales orders, boutique retail catalog, tax invoices, and balance collections.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              if (onNewSaleClick) {
                onNewSaleClick();
              } else {
                setIsModalOpen(true);
              }
            }}
            className="flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] px-4 py-2.5 text-xs font-bold text-black hover:brightness-110 transition shadow-lg cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span>{language === 'ur' ? '+ نئی فروخت (POS پورٹل)' : '+ Open New Sale Portal (POS)'}</span>
          </button>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-zinc-800 bg-[#121316] p-4">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Total Sales Count</span>
            <ShoppingBag className="w-4 h-4 text-[#C5A85C]" />
          </div>
          <p className="text-lg font-bold text-white font-cinzel">{sales.length}</p>
          <span className="text-[10px] text-zinc-500">Completed purchases</span>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#121316] p-4">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Total Invoiced</span>
            <Tag className="w-4 h-4 text-[#C5A85C]" />
          </div>
          <p className="text-sm font-bold text-[#DFCA95] font-mono">{formatPKR(totalSalesRevenue)}</p>
          <span className="text-[10px] text-zinc-500">Gross sales volume</span>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#121316] p-4">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Collected Revenue</span>
            <CreditCard className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-sm font-bold text-emerald-300 font-mono">{formatPKR(totalCollected)}</p>
          <span className="text-[10px] text-zinc-500">Cash & bank payments</span>
        </div>

        <div className="rounded-xl border border-zinc-800 bg-[#121316] p-4">
          <div className="flex items-center justify-between text-zinc-400 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider font-cinzel">Pending Balance</span>
            <Clock className="w-4 h-4 text-amber-400" />
          </div>
          <p className="text-sm font-bold text-amber-300 font-mono">{formatPKR(totalPending)}</p>
          <span className="text-[10px] text-zinc-500">To be collected</span>
        </div>
      </div>

      {/* Tabs Switcher & Search Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="flex items-center gap-2 bg-[#141518] p-1 rounded-xl border border-zinc-800">
          <button
            onClick={() => setActiveTab('invoices')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeTab === 'invoices'
                ? 'bg-[#C5A85C] text-black font-bold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {language === 'ur' ? 'تمام انوائسز و تاریخچہ' : 'Sales Invoices Ledger'} ({sales.length})
          </button>
          <button
            onClick={() => setActiveTab('catalog')}
            className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
              activeTab === 'catalog'
                ? 'bg-[#C5A85C] text-black font-bold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            {language === 'ur' ? 'برائے فروخت ملبوسات' : 'For-Sale Catalog Showcase'} ({saleProducts.length})
          </button>
        </div>

        <div className="relative w-full sm:w-80">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              activeTab === 'invoices'
                ? 'Search by invoice # or client...'
                : 'Search for-sale outfits by name or category...'
            }
            className="w-full rounded-xl border border-zinc-800 bg-[#16171B] pl-9 pr-3 py-2 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none transition"
          />
        </div>
      </div>

      {/* Tab 1: Sales Invoices Table */}
      {activeTab === 'invoices' && (
        <div className="rounded-2xl border border-zinc-800 bg-[#111216] overflow-hidden shadow-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#17181D] text-[#DFCA95] uppercase font-cinzel text-[11px] border-b border-zinc-800">
                <tr>
                  <th className="p-3.5">Invoice #</th>
                  <th className="p-3.5">Date</th>
                  <th className="p-3.5">Client</th>
                  <th className="p-3.5">Sold Garment</th>
                  <th className="p-3.5 text-right">Final Amount</th>
                  <th className="p-3.5 text-right">Paid</th>
                  <th className="p-3.5 text-right">Balance</th>
                  <th className="p-3.5 text-center">Status</th>
                  <th className="p-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/80">
                {filteredSales.map((s) => (
                  <tr key={s.id} className="hover:bg-[#16171B]/60 transition">
                    <td className="p-3.5 font-mono text-[#DFCA95] font-semibold">
                      {s.invoiceNumber}
                    </td>
                    <td className="p-3.5 text-zinc-400 font-mono">{s.saleDate}</td>
                    <td className="p-3.5">
                      <p className="font-semibold text-white">{s.customerName}</p>
                      <p className="text-[11px] text-zinc-400 font-mono">{s.customerPhone}</p>
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center gap-2">
                        {s.productImage ? (
                          <img
                            src={s.productImage}
                            alt=""
                            className="w-8 h-10 object-cover rounded bg-zinc-800 shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-10 rounded bg-zinc-800 flex items-center justify-center text-zinc-500">
                            <Shirt className="w-4 h-4" />
                          </div>
                        )}
                        <div>
                          <p className="font-medium text-zinc-200 line-clamp-1">{s.productName}</p>
                          {s.deliveryStatus && (
                            <span className="text-[9px] text-zinc-400">
                              {s.deliveryStatus === 'in_alterations'
                                ? 'In Alterations'
                                : 'Immediate Takeaway'}
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5 text-right font-mono font-bold text-[#DFCA95]">
                      {formatPKR(s.finalAmount)}
                    </td>
                    <td className="p-3.5 text-right font-mono text-emerald-400">
                      {formatPKR(s.paidAmount)}
                    </td>
                    <td className="p-3.5 text-right font-mono">
                      {s.remainingBalance > 0 ? (
                        <span className="text-amber-400 font-bold">{formatPKR(s.remainingBalance)}</span>
                      ) : (
                        <span className="text-zinc-500">Rs. 0</span>
                      )}
                    </td>
                    <td className="p-3.5 text-center">
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          s.paymentStatus === 'paid'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : s.paymentStatus === 'partial'
                            ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            : 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                        }`}
                      >
                        {s.paymentStatus}
                      </span>
                    </td>
                    <td className="p-3.5 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {s.remainingBalance > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCollectSaleTarget(s);
                              setCollectAmount(s.remainingBalance);
                              setCollectMethod('cash');
                              setCollectRef('');
                            }}
                            className="flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30 text-[10px] font-bold transition cursor-pointer"
                            title="Collect pending balance"
                          >
                            <Banknote className="w-3 h-3" />
                            <span>Collect</span>
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setSelectedSale(s);
                            setShowInvoiceModal(true);
                          }}
                          className="p-1.5 rounded-lg border border-zinc-700 bg-[#16171B] text-zinc-300 hover:text-white hover:border-[#C5A85C] transition cursor-pointer"
                          title="Print Luxury Tax Invoice"
                        >
                          <Printer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSaleToDelete(s)}
                          className="p-1.5 rounded-lg border border-zinc-800 bg-[#16171B] text-zinc-400 hover:text-rose-400 hover:border-rose-500 transition cursor-pointer"
                          title="Remove sale invoice"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}

                {filteredSales.length === 0 && (
                  <tr>
                    <td colSpan={9} className="p-10 text-center text-zinc-500">
                      No sales records found. Click "+ Open New Sale Portal" to record your first sale.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: For-Sale Catalog Showcase */}
      {activeTab === 'catalog' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {filteredCatalog.map((prod) => (
            <div
              key={prod.id}
              className="rounded-2xl border border-zinc-800 bg-[#111216] overflow-hidden hover:border-[#C5A85C]/50 transition flex flex-col justify-between"
            >
              <div>
                <div className="relative aspect-[3/4] w-full bg-zinc-900 overflow-hidden">
                  {prod.images?.[0] ? (
                    <img
                      src={prod.images[0]}
                      alt={prod.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-zinc-600">
                      <Shirt className="w-10 h-10" />
                    </div>
                  )}
                  <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-md bg-black/80 backdrop-blur-sm text-[10px] font-mono text-[#DFCA95] border border-zinc-700">
                    Stock: {prod.availableQuantity}
                  </span>
                  <span className="absolute top-2 right-2 px-2.5 py-0.5 rounded-md bg-[#C5A85C] text-black text-[10px] font-bold uppercase">
                    {prod.availableFor === 'sale_only' ? 'Sale Only' : 'Rent / Sale'}
                  </span>
                </div>

                <div className="p-4 space-y-2">
                  <span className="text-[10px] uppercase font-bold text-[#C5A85C] font-cinzel">
                    {prod.category} • {prod.subcategory}
                  </span>
                  <h4 className="text-sm font-bold text-white line-clamp-1 font-cinzel">
                    {prod.name}
                  </h4>
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <span>{prod.fabric || 'Pure Fabric'}</span>
                    <span className="font-mono text-zinc-300">{prod.size || 'STD'}</span>
                  </div>
                  <div className="pt-2 border-t border-zinc-800 flex items-center justify-between">
                    <div>
                      <span className="text-[10px] text-zinc-500 block">Retail Price</span>
                      <span className="text-sm font-bold text-[#DFCA95] font-cinzel">
                        {formatPKR(prod.defaultSellingPrice || 0)}
                      </span>
                    </div>
                    {prod.defaultRentalPrice > 0 && (
                      <div className="text-right">
                        <span className="text-[10px] text-zinc-500 block">Rental Rate</span>
                        <span className="text-xs text-zinc-300 font-mono">
                          {formatPKR(prod.defaultRentalPrice)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="p-4 pt-0">
                <button
                  onClick={() => {
                    if (onNewSaleClick) {
                      onNewSaleClick(prod.id);
                    } else {
                      setSelectedProductId(prod.id);
                      setIsModalOpen(true);
                    }
                  }}
                  className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black text-xs font-bold font-cinzel hover:brightness-110 transition flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Sell This Piece (POS)</span>
                </button>
              </div>
            </div>
          ))}

          {filteredCatalog.length === 0 && (
            <div className="col-span-full py-12 text-center text-zinc-500 text-xs">
              No for-sale garments match your search criteria.
            </div>
          )}
        </div>
      )}

      {/* Invoice Modal Preview */}
      {selectedSale && (
        <InvoiceModal
          isOpen={showInvoiceModal}
          onClose={() => setShowInvoiceModal(false)}
          docType="sales_invoice"
          sale={selectedSale}
        />
      )}

      {/* Collect Sale Balance Modal */}
      {collectSaleTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#C5A85C]/40 bg-[#121316] p-6 space-y-4 text-xs text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h3 className="text-sm font-bold font-cinzel text-[#DFCA95]">Collect Sale Invoice Balance</h3>
                <p className="text-[11px] text-zinc-400">
                  {collectSaleTarget.invoiceNumber} • {collectSaleTarget.customerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCollectSaleTarget(null)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#18191D] border border-zinc-800 flex justify-between items-center">
              <span className="text-zinc-400">Pending Balance Due:</span>
              <span className="font-mono font-bold text-amber-300 text-sm">
                {formatPKR(collectSaleTarget.remainingBalance)}
              </span>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await collectPayment({
                  targetType: 'sale',
                  targetId: collectSaleTarget.id,
                  amount: collectAmount,
                  method: collectMethod,
                  transactionRef: collectRef,
                });
                if (res.success && res.payment) {
                  const updatedSale: Sale = {
                    ...collectSaleTarget,
                    paidAmount: collectSaleTarget.paidAmount + res.payment.amount,
                    remainingBalance: Math.max(0, collectSaleTarget.remainingBalance - res.payment.amount),
                    paymentStatus: collectSaleTarget.remainingBalance - res.payment.amount <= 0 ? 'paid' : 'partial',
                  };
                  setCollectSaleTarget(null);
                  setSelectedSale(updatedSale);
                  setShowInvoiceModal(true);
                }
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-zinc-400 mb-1">Amount Received (PKR) *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={collectSaleTarget.remainingBalance}
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(Number(e.target.value))}
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-emerald-300 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">Method</label>
                  <select
                    value={collectMethod}
                    onChange={(e) => setCollectMethod(e.target.value as Payment['method'])}
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="bank_transfer">Bank Transfer / Raast</option>
                    <option value="easypaisa">EasyPaisa</option>
                    <option value="jazzcash">JazzCash</option>
                    <option value="credit_card">Credit / Debit Card</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-400 mb-1">Ref / Slip #</label>
                  <input
                    type="text"
                    value={collectRef}
                    onChange={(e) => setCollectRef(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181D] p-2.5 text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCollectSaleTarget(null)}
                  className="px-4 py-2 rounded-xl border border-zinc-700 text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold cursor-pointer"
                >
                  Record &amp; Print Updated Invoice
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(saleToDelete)}
        title="Remove Sales Invoice"
        itemName={saleToDelete ? `${saleToDelete.invoiceNumber} — ${saleToDelete.productName}` : ''}
        message="Are you sure you want to remove this sales invoice? Item stock quantity will be restored to catalog."
        confirmLabel="Remove Invoice"
        onCancel={() => setSaleToDelete(null)}
        onConfirm={async () => {
          if (saleToDelete) {
            await deleteSale(saleToDelete.id);
            setSaleToDelete(null);
          }
        }}
      />
    </div>
  );
};
