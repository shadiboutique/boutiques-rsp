import { SchemeWorkerField } from '../components/Scheme';
import React, { useState, useMemo, useEffect } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { NavTab } from '../components/Sidebar';
import { Product, PaymentMethod, OutfitAccessory, DressMeasurements, Sale } from '../types';
import { InvoiceModal } from '../components/InvoiceModal';
import { DRESS_QUICK_FILTERS, matchesDressFilter } from '../lib/imageUtils';
import {
  ShoppingBag,
  Search,
  Check,
  Plus,
  Scissors,
  Tag,
  CreditCard,
  User,
  Phone,
  MapPin,
  Calendar,
  AlertCircle,
  Clock,
  Printer,
  Share2,
  Sparkles,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
  Shirt,
  Sparkle,
  Crown,
  Minus,
  UserPlus,
} from 'lucide-react';
import confetti from 'canvas-confetti';

interface NewSaleViewProps {
  setActiveTab: (tab: NavTab) => void;
  preselectedProductId?: string;
}

export const NewSaleView: React.FC<NewSaleViewProps> = ({ setActiveTab, preselectedProductId }) => {
  const {
    products,
    customers,
    addCustomer,
    createSale,
    addListValue,
    formatPKR,
    language,
    getCategoryAccessories,
    generateWhatsAppLink,
    settings,
  } = useBoutique();

  // Filter products available for direct purchase with stock > 0
  const availableForSaleProducts = useMemo(() => {
    return products.filter(
      (p) => p.availableFor !== 'rental_only' && (p.availableQuantity ?? 0) > 0
    );
  }, [products]);

  // Selected product
  const [schemeWorker, setSchemeWorker] = useState('');
  const [selectedProductId, setSelectedProductId] = useState<string>(
    preselectedProductId && availableForSaleProducts.some((p) => p.id === preselectedProductId)
      ? preselectedProductId
      : availableForSaleProducts[0]?.id || ''
  );

  const selectedProduct = products.find((p) => p.id === selectedProductId);

  // Search & category filter for catalog picker
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('ALL');

  const filteredProducts = useMemo(() => {
    return availableForSaleProducts.filter((p) => {
      const matchesFilter = matchesDressFilter(p, selectedCategoryFilter);
      const matchesSearch =
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.subcategory && p.subcategory.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (p.fabric && p.fabric.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (p.color && p.color.toLowerCase().includes(searchQuery.toLowerCase()));
      return matchesFilter && matchesSearch;
    });
  }, [availableForSaleProducts, selectedCategoryFilter, searchQuery]);

  // Client Selection / Registration
  const [customerMode, setCustomerMode] = useState<'existing' | 'new'>('new');
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [clientSearch, setClientSearch] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [customerAddress, setCustomerAddress] = useState('Walk-in Boutique Client');

  // Quantity & Sizing & Tailoring
  const [saleQuantity, setSaleQuantity] = useState<number>(1);
  const [selectedSize, setSelectedSize] = useState<string>(selectedProduct?.size || 'Standard Fit');
  const [needsAlterations, setNeedsAlterations] = useState(false);
  const [alterationNotes, setAlterationNotes] = useState('');
  const [alterationCharges, setAlterationCharges] = useState<number>(0);
  const [deliveryMode, setDeliveryMode] = useState<'immediate_takeaway' | 'in_alterations'>('immediate_takeaway');
  const [scheduledDeliveryDate, setScheduledDeliveryDate] = useState('');

  // Category Measurements
  const [measurements, setMeasurements] = useState<DressMeasurements>({
    unit: 'inches',
    bust: 0,
    waist: 0,
    hip: 0,
    shoulder: 0,
    sleeveLength: 0,
    flare: 0,
    lehengaLength: 0,
    shirtLength: 0,
    notes: '',
  });
  const [showMeasurementsDrawer, setShowMeasurementsDrawer] = useState(false);

  // Dynamic Outfit Accessories Checklist (No charges on accessories)
  const [activeAccessories, setActiveAccessories] = useState<OutfitAccessory[]>(() => {
    if (!selectedProduct) return [];
    return getCategoryAccessories(selectedProduct.category).map((acc) => ({
      ...acc,
      price: 0,
      isIncluded: false,
    }));
  });
  const [customAccName, setCustomAccName] = useState('');
  const [customAccPrintName, setCustomAccPrintName] = useState('');
  const [saveCustomAccToList, setSaveCustomAccToList] = useState(true);
  const [savedClientNotice, setSavedClientNotice] = useState<string | null>(null);

  // When selected product changes, reset prices and accessories
  const [negotiatedPrice, setNegotiatedPrice] = useState<number>(
    selectedProduct?.defaultSellingPrice || 50000
  );
  const [discount, setDiscount] = useState<number>(0);
  const [paidAmount, setPaidAmount] = useState<number>(
    selectedProduct?.defaultSellingPrice || 50000
  );
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [transactionRef, setTransactionRef] = useState('');
  const [balanceDueDate, setBalanceDueDate] = useState('');
  const [staffNotes, setStaffNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [saleError, setSaleError] = useState<string | null>(null);

  useEffect(() => {
    if (!preselectedProductId) return;
    const match = availableForSaleProducts.find((p) => p.id === preselectedProductId);
    if (match && match.id !== selectedProductId) {
      setSelectedProductId(match.id);
      setSaleQuantity(1);
      setSelectedSize(match.size || 'Standard Fit');
      setNegotiatedPrice(match.defaultSellingPrice || 50000);
      setDiscount(0);
      setAlterationCharges(0);
      setPaidAmount(match.defaultSellingPrice || 50000);
      setActiveAccessories(
        getCategoryAccessories(match.category).map((a) => ({ ...a, price: 0, isIncluded: false }))
      );
    }
  }, [preselectedProductId, availableForSaleProducts]);

  const handleProductSelect = (product: Product) => {
    setSelectedProductId(product.id);
    setSaleQuantity(1);
    setSelectedSize(product.size || 'Standard Fit');
    setNegotiatedPrice(product.defaultSellingPrice || 50000);
    setDiscount(0);
    setAlterationCharges(0);
    const catAccs = getCategoryAccessories(product.category);
    setActiveAccessories(catAccs.map((a) => ({ ...a, price: 0, isIncluded: false })));

    // Set initial full payment
    setPaidAmount(product.defaultSellingPrice || 50000);
  };

  const handleSaleQuantityChange = (nextRaw: number) => {
    const maxStock = Math.max(1, selectedProduct?.availableQuantity || 1);
    const nextQty = Math.max(1, Math.min(maxStock, Math.floor(nextRaw || 1)));
    const prevQty = Math.max(1, saleQuantity);
    if (nextQty === prevQty) return;
    const unitSelling = negotiatedPrice / prevQty;
    const updatedSelling = Math.round(unitSelling * nextQty);
    setSaleQuantity(nextQty);
    setNegotiatedPrice(updatedSelling);
    setPaidAmount(Math.max(0, updatedSelling + alterationCharges - discount));
  };

  const handleAddCustomAccessory = async () => {
    const trimmed = customAccName.trim();
    if (!trimmed) return;
    const printLabel = customAccPrintName.trim() || trimmed;
    const existsIdx = activeAccessories.findIndex((a) => a.name.toLowerCase() === trimmed.toLowerCase());
    if (existsIdx >= 0) {
      setActiveAccessories((prev) =>
        prev.map((a, idx) => (idx === existsIdx ? { ...a, isIncluded: true, printName: printLabel, price: 0 } : a))
      );
    } else {
      setActiveAccessories((prev) => [
        ...prev,
        {
          id: 'acc-sale-' + Date.now() + '-' + Math.random().toString(36).slice(2, 5),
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

  const handleQuickSaveNewCustomer = async () => {
    setSaleError(null);
    if (!customerName.trim() || !customerPhone.trim()) {
      setSaleError('Please enter customer full name and phone number before saving.');
      return;
    }
    const createdCustomer = await addCustomer({
      name: customerName.trim(),
      phone: customerPhone.trim(),
      whatsapp: customerWhatsapp.trim() || customerPhone.trim(),
      address: customerAddress.trim() || 'Walk-in Boutique Client',
      notes: 'Saved from Direct Sales POS',
    });
    setSelectedCustomerId(createdCustomer.id);
    setCustomerMode('existing');
    setSavedClientNotice(`Saved "${createdCustomer.name}" to Clients CRM.`);
  };

  const handleSelectExistingClient = (cust: (typeof customers)[0]) => {
    setSelectedCustomerId(cust.id);
    setSavedClientNotice(null);
    setCustomerName(cust.name);
    setCustomerPhone(cust.phone);
    setCustomerWhatsapp(cust.whatsapp || cust.phone);
    setCustomerAddress(cust.address || 'Karachi, Pakistan');

    // Auto-load pre-saved category measurements if available
    if (selectedProduct && cust.savedMeasurements?.[selectedProduct.category]) {
      setMeasurements(cust.savedMeasurements[selectedProduct.category]);
    }
  };

  const handleAccessoryToggle = (index: number) => {
    setActiveAccessories((prev) =>
      prev.map((acc, idx) =>
        idx === index ? { ...acc, price: 0, isIncluded: !acc.isIncluded } : acc
      )
    );
  };

  // Calculations (Accessories are complimentary / no charge)
  const totalAdditionalCharges = alterationCharges;
  const netFinalAmount = Math.max(
    0,
    Number(negotiatedPrice) + Number(totalAdditionalCharges) - Number(discount)
  );
  const remainingBalance = Math.max(0, netFinalAmount - Number(paidAmount));

  // Quick payment percentage triggers
  const setPaymentPercentage = (pct: number) => {
    const calc = Math.round((netFinalAmount * pct) / 100);
    setPaidAmount(calc);
  };

  const handleSubmitSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaleError(null);
    if (!selectedProductId || !selectedProduct) {
      setSaleError('Please select a dress for sale.');
      return;
    }
    if (!customerName.trim() || !customerPhone.trim()) {
      setSaleError('Please enter customer full name and phone number.');
      return;
    }

    setIsSubmitting(true);
    try {
      let finalCustId = selectedCustomerId;
      if (!finalCustId || customerMode === 'new') {
        const createdCustomer = await addCustomer({
          name: customerName.trim(),
          phone: customerPhone.trim(),
          whatsapp: customerWhatsapp.trim() || customerPhone.trim(),
          address: customerAddress.trim() || 'Karachi, Pakistan',
          notes: `Boutique sale client for ${selectedProduct.name}`,
        });
        finalCustId = createdCustomer.id;
      }

      const res = await createSale({
        schemeWorker,
        productId: selectedProductId,
        quantity: saleQuantity,
        customerId: finalCustId,
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        defaultPrice: selectedProduct.defaultSellingPrice || 50000,
        negotiatedPrice: Number(negotiatedPrice),
        discount: Number(discount),
        additionalCharges: totalAdditionalCharges,
        paidAmount: Math.min(netFinalAmount, Math.max(0, Number(paidAmount) || 0)),
        paymentMethod,
        notes: [
          staffNotes,
          transactionRef ? `Tx Ref: ${transactionRef}` : '',
          balanceDueDate ? `Balance Due Date: ${balanceDueDate}` : '',
        ]
          .filter(Boolean)
          .join(' | '),
        alterationNotes: needsAlterations ? alterationNotes : undefined,
        deliveryStatus:
          deliveryMode === 'in_alterations' ? 'in_alterations' : 'immediate_takeaway',
        scheduledDeliveryDate:
          deliveryMode === 'in_alterations' ? scheduledDeliveryDate : undefined,
        accessories: activeAccessories
          .filter((a) => a.isIncluded)
          .map((a) => ({ ...a, price: 0 })),
        measurements: showMeasurementsDrawer ? measurements : undefined,
      });

      if (res.success && res.sale) {
        confetti({
          particleCount: 80,
          spread: 70,
          origin: { y: 0.6 },
          colors: ['#C5A85C', '#DFCA95', '#FFFFFF', '#D4AF37'],
        });
        setCompletedSale(res.sale);
        setShowInvoiceModal(true);
      } else {
        setSaleError(res.error || 'Failed to complete sale transaction.');
      }
    } catch (err: any) {
      setSaleError(err.message || 'Error occurred while saving sale.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartAnotherSale = () => {
    setShowInvoiceModal(false);
    setCompletedSale(null);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerWhatsapp('');
    setAlterationNotes('');
    setNeedsAlterations(false);
    setDiscount(0);
    setAlterationCharges(0);
    setStaffNotes('');
    setTransactionRef('');
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-[#C5A85C]/30 bg-gradient-to-r from-[#17171B] via-[#121316] to-[#0A0A0C] p-6 sm:p-8">
        <div className="relative z-10 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <Crown className="w-5 h-5 text-[#C5A85C]" />
              <span className="text-[11px] font-bold uppercase tracking-widest text-[#C5A85C] font-cinzel">
                {(settings.businessName || 'BOUTIQUE RSP').toUpperCase()} RETAIL CHECKOUT
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold font-cinzel text-gold-gradient mt-1">
              {language === 'ur' ? 'براہ راست فروخت و شاپنگ پورٹل' : 'DIRECT SALES & POINT OF SALE (POS)'}
            </h1>
            <p className="text-xs text-zinc-400 mt-1 max-w-xl">
              {language === 'ur'
                ? 'ملبوسات کی فوری یا ایڈوانس بک شدہ فروخت، سائزنگ و ماسٹر ٹیلر الٹریشنز، لوازمات کی خریداری، اور خودکار انوائس جنریشن۔'
                : 'Direct boutique sales, client alteration notes, category accessory packages, official tax invoice generation, and inventory deduction.'}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('sales')}
              className="flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-[#16171B] px-3.5 py-2 text-xs font-semibold text-zinc-300 hover:text-white hover:bg-zinc-800 transition cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#C5A85C]" />
              <span>{language === 'ur' ? 'تمام فروخت شدہ ریکارڈز' : 'View Sales Ledger'}</span>
            </button>
            <button
              onClick={() => setActiveTab('custom_orders')}
              className="flex items-center gap-1.5 rounded-xl border border-[#C5A85C]/30 bg-[#C5A85C]/10 px-3.5 py-2 text-xs font-semibold text-[#DFCA95] hover:bg-[#C5A85C]/20 transition cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5 text-[#C5A85C]" />
              <span>{language === 'ur' ? 'کسٹم برائیڈل آرڈر' : 'Custom Order'}</span>
            </button>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmitSale} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Product Selection, Client Info, Alterations, Accessories (8 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* STEP 1: Select Outfit For Sale */}
          <div className="rounded-2xl border border-zinc-800/90 bg-[#111216] p-5">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80 mb-4">
              <div className="flex items-center gap-2">
                <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[#C5A85C] text-black text-xs font-bold font-mono">
                  1
                </span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-white font-cinzel">
                  {language === 'ur' ? 'فروخت کے لیے لباس کا انتخاب' : 'Select Dress For Sale'}
                </h3>
              </div>
              <span className="text-xs text-[#DFCA95]">
                {availableForSaleProducts.length} {language === 'ur' ? 'دستیاب ملبوسات' : 'pieces in stock'}
              </span>
            </div>

            {/* Filter & Search Bar */}
            <div className="space-y-3 mb-4">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={
                    language === 'ur'
                      ? 'نام، کیٹیگری، فیبرک، یا رنگ سے تلاش کریں...'
                      : 'Search dresses by name, category, fabric, or color...'
                  }
                  className="w-full rounded-xl border border-zinc-800 bg-[#17181D] pl-9 pr-3 py-2 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none transition"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {DRESS_QUICK_FILTERS.map((flt) => (
                  <button
                    key={flt.id}
                    type="button"
                    onClick={() => setSelectedCategoryFilter(flt.id)}
                    className={`px-3 py-1.5 text-xs rounded-xl font-medium transition whitespace-nowrap cursor-pointer ${
                      selectedCategoryFilter === flt.id
                        ? 'bg-[#C5A85C] text-black font-bold shadow-sm'
                        : 'bg-[#17181D] border border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {language === 'ur' ? flt.urLabel : flt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Products Horizontal / Grid Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 max-h-[340px] overflow-y-auto pr-1">
              {filteredProducts.map((p) => {
                const isSelected = p.id === selectedProductId;
                return (
                  <div
                    key={p.id}
                    onClick={() => handleProductSelect(p)}
                    className={`relative rounded-xl border p-2.5 transition cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? 'border-[#C5A85C] bg-[#C5A85C]/10 shadow-[0_0_15px_rgba(197,168,92,0.15)] ring-1 ring-[#C5A85C]'
                        : 'border-zinc-800 bg-[#16171B] hover:border-zinc-700 hover:bg-[#1A1B20]'
                    }`}
                  >
                    <div>
                      <div className="relative aspect-[3/4] w-full rounded-lg overflow-hidden bg-zinc-900 mb-2">
                        {p.images?.[0] ? (
                          <img
                            src={p.images[0]}
                            alt={p.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-zinc-600">
                            <Shirt className="w-8 h-8" />
                          </div>
                        )}
                        <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-sm text-[10px] font-mono text-[#DFCA95] border border-zinc-700/60">
                          Qty: {p.availableQuantity}
                        </span>
                        {isSelected && (
                          <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#C5A85C] text-black flex items-center justify-center">
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </div>
                        )}
                      </div>

                      <h4 className="text-xs font-bold text-white line-clamp-1 font-cinzel">
                        {p.name}
                      </h4>
                      <div className="flex items-center justify-between text-[11px] text-zinc-400 mt-0.5">
                        <span className="line-clamp-1">{p.category}</span>
                        <span className="text-zinc-500 font-mono">{p.size || 'STD'}</span>
                      </div>
                    </div>

                    <div className="mt-2 pt-2 border-t border-zinc-800/80 flex items-center justify-between">
                      <span className="text-xs font-bold text-[#DFCA95]">
                        {formatPKR(p.defaultSellingPrice || 0)}
                      </span>
                      <span className="text-[10px] text-emerald-400 font-medium">In Stock</span>
                    </div>
                  </div>
                );
              })}

              {filteredProducts.length === 0 && (
                <div className="col-span-full py-8 text-center text-zinc-500 text-xs">
                  {language === 'ur'
                    ? 'کوئی دستیاب لباس نہیں ملا۔'
                    : 'No matching dresses available for sale in inventory.'}
                </div>
              )}
            </div>
          </div>

          {/* STEP 2: Client Profile & CRM */}
          <div className="rounded-2xl border border-zinc-800/90 bg-[#111216] p-5">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80 mb-4">
              <div className="flex items-center gap-2">
                <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[#C5A85C] text-black text-xs font-bold font-mono">
                  2
                </span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-white font-cinzel">
                  {language === 'ur' ? 'گاہک کا پروفائل (CRM)' : 'Client CRM & Contact Details'}
                </h3>
              </div>

              {/* Mode switch */}
              <div className="flex items-center bg-[#17181D] p-1 rounded-xl border border-zinc-800">
                <button
                  type="button"
                  onClick={() => setCustomerMode('new')}
                  className={`px-3 py-1 text-xs rounded-lg font-medium transition cursor-pointer ${
                    customerMode === 'new'
                      ? 'bg-[#C5A85C] text-black font-bold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {language === 'ur' ? 'نیا گاہک' : 'Walk-in Client'}
                </button>
                <button
                  type="button"
                  onClick={() => setCustomerMode('existing')}
                  className={`px-3 py-1 text-xs rounded-lg font-medium transition cursor-pointer ${
                    customerMode === 'existing'
                      ? 'bg-[#C5A85C] text-black font-bold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {language === 'ur' ? 'موجودہ گاہک' : 'Existing Client'}
                </button>
              </div>
            </div>

            {customerMode === 'existing' && (
              <div className="mb-4">
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  {language === 'ur' ? 'رجسٹرڈ گاہک منتخب کریں' : 'Select from Client Directory'}
                </label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => {
                    const cust = customers.find((c) => c.id === e.target.value);
                    if (cust) handleSelectExistingClient(cust);
                  }}
                  className="w-full rounded-xl border border-zinc-800 bg-[#17181D] px-3.5 py-2.5 text-xs text-zinc-200 focus:border-[#C5A85C] focus:outline-none"
                >
                  <option value="">-- Choose Existing Client --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone}) - {c.totalBookings || 0} Rentals / {c.totalSales || 0} Sales
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  {language === 'ur' ? 'گاہک کا مکمل نام *' : 'Full Name *'}
                </label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="e.g. Ayesha Khan"
                    className="w-full rounded-xl border border-zinc-800 bg-[#17181D] pl-9 pr-3.5 py-2.5 text-xs text-zinc-200 focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  {language === 'ur' ? 'موبائل نمبر *' : 'Primary Phone *'}
                </label>
                <div className="relative">
                  <Phone className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="text"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="0300-1234567"
                    className="w-full rounded-xl border border-zinc-800 bg-[#17181D] pl-9 pr-3.5 py-2.5 text-xs text-zinc-200 focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  {language === 'ur' ? 'واٹس ایپ نمبر (رسید کے لیے)' : 'WhatsApp Number (for Receipt)'}
                </label>
                <input
                  type="text"
                  value={customerWhatsapp}
                  onChange={(e) => setCustomerWhatsapp(e.target.value)}
                  placeholder="0300-1234567"
                  className="w-full rounded-xl border border-zinc-800 bg-[#17181D] px-3.5 py-2.5 text-xs text-zinc-200 focus:border-[#C5A85C] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                  {language === 'ur' ? 'پتہ / شہر' : 'City / Address'}
                </label>
                <input
                  type="text"
                  value={customerAddress}
                  onChange={(e) => setCustomerAddress(e.target.value)}
                  placeholder="e.g. DHA Phase 6, Karachi"
                  className="w-full rounded-xl border border-zinc-800 bg-[#17181D] px-3.5 py-2.5 text-xs text-zinc-200 focus:border-[#C5A85C] focus:outline-none"
                />
              </div>
            </div>

            {savedClientNotice && (
              <div className="mt-3 flex items-center gap-2 p-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                <span>{savedClientNotice}</span>
              </div>
            )}

            {customerMode === 'new' && (
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={handleQuickSaveNewCustomer}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#C5A85C]/50 bg-[#C5A85C]/15 text-[#DFCA95] hover:bg-[#C5A85C]/25 text-xs font-bold transition cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Save Customer to CRM</span>
                </button>
              </div>
            )}
          </div>

          {/* STEP 3: Sizing, Alterations & Master Tailor Instructions */}
          <div className="rounded-2xl border border-zinc-800/90 bg-[#111216] p-5">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80 mb-4">
              <div className="flex items-center gap-2">
                <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[#C5A85C] text-black text-xs font-bold font-mono">
                  3
                </span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-white font-cinzel">
                  {language === 'ur' ? 'سائزنگ، الٹریشنز و ماسٹر ٹیلر' : 'Sizing & Tailor Alterations'}
                </h3>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowMeasurementsDrawer(!showMeasurementsDrawer)}
                  className="text-xs text-[#C5A85C] hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Scissors className="w-3 h-3" />
                  <span>{showMeasurementsDrawer ? 'Hide Measurements' : 'Custom Measurements'}</span>
                </button>
              </div>
            </div>

            {/* Standard Size Selector */}
            <div className="mb-4">
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">
                {language === 'ur' ? 'لباس کا سائز' : 'Garment Size'}
              </label>
              <div className="flex flex-wrap gap-2">
                {['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Custom Altered'].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setSelectedSize(sz)}
                    className={`px-3 py-1.5 text-xs rounded-xl font-medium transition cursor-pointer ${
                      selectedSize === sz
                        ? 'bg-[#C5A85C] text-black font-bold'
                        : 'bg-[#17181D] border border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Category Measurements Expandable */}
            {showMeasurementsDrawer && (
              <div className="rounded-xl border border-[#C5A85C]/30 bg-[#17181D] p-4 mb-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-[#DFCA95] uppercase font-cinzel">
                    {selectedProduct?.category || 'Couture'} Specific Measurements (Inches)
                  </span>
                  <span className="text-[10px] text-zinc-400">Auto-saved to client profile</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Chest / Bust</label>
                    <input
                      type="number"
                      step="0.5"
                      value={measurements.bust || ''}
                      onChange={(e) => setMeasurements({ ...measurements, bust: parseFloat(e.target.value) || 0 })}
                      placeholder="e.g. 36 in"
                      className="w-full rounded-lg border border-zinc-700 bg-[#121316] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Waist</label>
                    <input
                      type="number"
                      step="0.5"
                      value={measurements.waist || ''}
                      onChange={(e) => setMeasurements({ ...measurements, waist: parseFloat(e.target.value) || 0 })}
                      placeholder="e.g. 30 in"
                      className="w-full rounded-lg border border-zinc-700 bg-[#121316] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Hip</label>
                    <input
                      type="number"
                      step="0.5"
                      value={measurements.hip || ''}
                      onChange={(e) => setMeasurements({ ...measurements, hip: parseFloat(e.target.value) || 0 })}
                      placeholder="e.g. 40 in"
                      className="w-full rounded-lg border border-zinc-700 bg-[#121316] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Length</label>
                    <input
                      type="number"
                      step="0.5"
                      value={measurements.lehengaLength || measurements.shirtLength || ''}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value) || 0;
                        setMeasurements({
                          ...measurements,
                          lehengaLength: val,
                          shirtLength: val,
                        });
                      }}
                      placeholder="e.g. 42 in"
                      className="w-full rounded-lg border border-zinc-700 bg-[#121316] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Shoulder</label>
                    <input
                      type="number"
                      step="0.5"
                      value={measurements.shoulder || ''}
                      onChange={(e) => setMeasurements({ ...measurements, shoulder: parseFloat(e.target.value) || 0 })}
                      placeholder="e.g. 15 in"
                      className="w-full rounded-lg border border-zinc-700 bg-[#121316] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Sleeve Length</label>
                    <input
                      type="number"
                      step="0.5"
                      value={measurements.sleeveLength || ''}
                      onChange={(e) =>
                        setMeasurements({ ...measurements, sleeveLength: parseFloat(e.target.value) || 0 })
                      }
                      placeholder="e.g. 21 in"
                      className="w-full rounded-lg border border-zinc-700 bg-[#121316] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Flare / Gher</label>
                    <input
                      type="number"
                      step="0.5"
                      value={measurements.flare || ''}
                      onChange={(e) => setMeasurements({ ...measurements, flare: parseFloat(e.target.value) || 0 })}
                      placeholder="e.g. 120 in"
                      className="w-full rounded-lg border border-zinc-700 bg-[#121316] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-zinc-400 mb-1">Custom Notes</label>
                    <input
                      type="text"
                      value={measurements.notes || ''}
                      onChange={(e) =>
                        setMeasurements({ ...measurements, notes: e.target.value })
                      }
                      placeholder="Add bra pads, hooks"
                      className="w-full rounded-lg border border-zinc-700 bg-[#121316] px-2.5 py-1.5 text-xs text-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Alteration Checkbox & Delivery mode */}
            <div className="space-y-3 pt-2">
              <label className="flex items-center gap-2.5 text-xs font-semibold text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={needsAlterations}
                  onChange={(e) => setNeedsAlterations(e.target.checked)}
                  className="rounded border-zinc-700 text-[#C5A85C] focus:ring-[#C5A85C]"
                />
                <span>
                  {language === 'ur'
                    ? 'کیا اس لباس میں ماسٹر درزی سے الٹریشنز درکار ہیں؟'
                    : 'Requires Tailor Alterations & Fitting Adjustments'}
                </span>
              </label>

              {needsAlterations && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pl-6 border-l-2 border-[#C5A85C]/40">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-medium text-zinc-400 mb-1">
                      {language === 'ur'
                        ? 'درزی کے لیے تفصیلی ہدایات'
                        : 'Workshop Tailor Alteration Instructions'}
                    </label>
                    <input
                      type="text"
                      value={alterationNotes}
                      onChange={(e) => setAlterationNotes(e.target.value)}
                      placeholder="e.g. Take in waist 1.5 inches, shorten lehenga flare by 1 inch, adjust blouse neckline"
                      className="w-full rounded-xl border border-zinc-800 bg-[#17181D] px-3 py-2 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1">
                      {language === 'ur' ? 'الٹریشن فیس (PKR)' : 'Alteration Charges (PKR)'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={alterationCharges}
                      onChange={(e) => setAlterationCharges(Number(e.target.value))}
                      className="w-full rounded-xl border border-zinc-800 bg-[#17181D] px-3 py-2 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-400 mb-1">
                      {language === 'ur' ? 'ترسیل کی تاریخ' : 'Scheduled Delivery / Pickup Date'}
                    </label>
                    <input
                      type="date"
                      value={scheduledDeliveryDate}
                      onChange={(e) => {
                        setScheduledDeliveryDate(e.target.value);
                        setDeliveryMode('in_alterations');
                      }}
                      className="w-full rounded-xl border border-zinc-800 bg-[#17181D] px-3 py-2 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* STEP 4: Category Matching Accessories & Add-Ons (Complimentary / No Charge) */}
          <div className="rounded-2xl border border-zinc-800/90 bg-[#111216] p-5">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80 mb-4">
              <div className="flex items-center gap-2">
                <span className="flex items-center justify-center w-6 h-6 rounded-full bg-[#C5A85C] text-black text-xs font-bold font-mono">
                  4
                </span>
                <h3 className="text-sm font-bold uppercase tracking-wider text-white font-cinzel">
                  {language === 'ur' ? 'کیٹیگری لوازمات و اضافی اشیاء' : 'Category Accessories & Outfit Components'}
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold uppercase">
                {language === 'ur' ? 'مفت / کوئی چارج نہیں' : 'Complimentary (No Charge)'}
              </span>
            </div>

            <p className="text-xs text-zinc-400 mb-3">
              {language === 'ur'
                ? 'اس لباس کے ساتھ شامل میچنگ اشیاء کو نشان زد کریں (لوازامات پر کوئی اضافی چارج نہیں)۔'
                : 'Check off matching accessories included with this outfit (Dupattas, Can-Can, Khussa, Belt, Turban). Accessories carry zero extra charges.'}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
              {activeAccessories.map((acc, idx) => (
                <label
                  key={acc.id}
                  className={`flex items-center justify-between rounded-xl border p-2.5 transition cursor-pointer ${
                    acc.isIncluded
                      ? 'border-[#C5A85C]/60 bg-[#C5A85C]/10 text-white'
                      : 'border-zinc-800 bg-[#17181D] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs min-w-0">
                    <input
                      type="checkbox"
                      checked={acc.isIncluded}
                      onChange={() => handleAccessoryToggle(idx)}
                      className="rounded border-zinc-700 text-[#C5A85C] focus:ring-[#C5A85C]"
                    />
                    <div className="min-w-0">
                      <span className={`block truncate ${acc.isIncluded ? 'font-semibold text-white' : ''}`}>
                        {acc.name}
                      </span>
                      {acc.printName && acc.printName !== acc.name && (
                        <span className="text-[10px] text-zinc-400 block truncate">Print: {acc.printName}</span>
                      )}
                    </div>
                  </div>

                  {acc.isIncluded && (
                    <span className="text-[10px] font-mono font-bold text-emerald-400 shrink-0">
                      Included (Rs. 0)
                    </span>
                  )}
                </label>
              ))}
            </div>

            {/* Inline Quick Add Custom Accessory */}
            <div className="p-3 rounded-xl border border-zinc-800 bg-[#17181D] space-y-2 text-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel">
                + Add Custom Accessory / Invoice Item
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <input
                  type="text"
                  value={customAccName}
                  onChange={(e) => setCustomAccName(e.target.value)}
                  placeholder="e.g. Double Dupatta, Face Veil"
                  className="sm:col-span-5 rounded-lg border border-zinc-700 bg-[#121316] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
                />
                <input
                  type="text"
                  value={customAccPrintName}
                  onChange={(e) => setCustomAccPrintName(e.target.value)}
                  placeholder="Name for print (optional)"
                  className="sm:col-span-4 rounded-lg border border-zinc-700 bg-[#121316] px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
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
                <span>Also save to List of Values (Invoice items)</span>
              </label>
            </div>
          </div>
        </div>

        {/* Right Column: Live Sale Summary, Pricing Engine & Counter Checkout (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          <div className="sticky top-20 rounded-2xl border border-[#C5A85C]/40 bg-[#111216] p-6 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-zinc-800 mb-5">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-[#C5A85C]" />
                <h3 className="text-sm font-bold uppercase tracking-wider text-white font-cinzel">
                  {language === 'ur' ? 'کاؤنٹر بل و انوائس سمری' : 'Counter Sale Summary'}
                </h3>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-[10px] font-bold uppercase">
                Active POS
              </span>
            </div>

            {/* Selected Garment Mini Card + Quantity Stepper */}
            {selectedProduct ? (
              <div className="space-y-3 mb-5">
                <div className="flex items-center gap-3.5 rounded-xl border border-zinc-800 bg-[#17181D] p-3">
                  <div className="w-14 h-18 rounded-lg overflow-hidden bg-zinc-900 shrink-0">
                    {selectedProduct.images?.[0] ? (
                      <img
                        src={selectedProduct.images[0]}
                        alt={selectedProduct.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-600">
                        <Shirt className="w-5 h-5" />
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <span className="text-[10px] text-[#C5A85C] font-mono uppercase">
                      {selectedProduct.id}
                    </span>
                    <h4 className="text-xs font-bold text-white truncate font-cinzel">
                      {selectedProduct.name}
                    </h4>
                    <div className="flex items-center gap-2 text-[11px] text-zinc-400 mt-0.5">
                      <span>{selectedProduct.category}</span>
                      <span>•</span>
                      <span>{selectedSize}</span>
                    </div>
                    <div className="text-[11px] text-emerald-400 mt-1 font-mono">
                      Stock: {selectedProduct.availableQuantity} available
                    </div>
                  </div>
                </div>

                {/* Product Quantity Stepper */}
                <div className="flex items-center justify-between rounded-xl border border-zinc-800 bg-[#17181D] px-3.5 py-2.5 text-xs">
                  <span className="font-bold text-white font-cinzel uppercase text-[11px]">
                    {language === 'ur' ? 'مقدار (Quantity)' : 'Product Quantity'}
                  </span>
                  <div className="inline-flex items-center rounded-xl border border-zinc-700 bg-[#121316] overflow-hidden">
                    <button
                      type="button"
                      onClick={() => handleSaleQuantityChange(saleQuantity - 1)}
                      disabled={saleQuantity <= 1}
                      className="p-1.5 text-zinc-300 hover:text-white hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={Math.max(1, selectedProduct.availableQuantity || 1)}
                      value={saleQuantity}
                      onChange={(e) => handleSaleQuantityChange(parseInt(e.target.value, 10) || 1)}
                      className="w-10 bg-transparent text-center font-mono font-bold text-sm text-[#DFCA95] focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => handleSaleQuantityChange(saleQuantity + 1)}
                      disabled={saleQuantity >= Math.max(1, selectedProduct.availableQuantity || 1)}
                      className="p-1.5 text-zinc-300 hover:text-white hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-zinc-700 p-4 text-center text-xs text-zinc-500 mb-5">
                No dress selected. Please pick an outfit from the catalog.
              </div>
            )}

            {/* Price Negotiation Engine */}
            <div className="space-y-3.5 text-xs mb-5">
              <div className="flex items-center justify-between text-zinc-400">
                <span>{language === 'ur' ? 'کیٹلاگ ریٹیل قیمت' : `Catalog Retail Price (×${saleQuantity})`}</span>
                <span className="font-mono text-zinc-300">
                  {formatPKR((selectedProduct?.defaultSellingPrice || 0) * saleQuantity)}
                </span>
              </div>

              {/* Negotiated Selling Price Input */}
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">
                  {language === 'ur' ? 'طے شدہ فروخت کی قیمت *' : 'Agreed Selling Price *'}
                </span>
                <div className="relative w-36">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] text-zinc-500 font-mono">
                    Rs.
                  </span>
                  <input
                    type="number"
                    min={0}
                    required
                    value={negotiatedPrice}
                    onChange={(e) => setNegotiatedPrice(Number(e.target.value))}
                    className="w-full rounded-lg border border-zinc-700 bg-[#17181D] pl-8 pr-2.5 py-1.5 text-right font-mono font-bold text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
              </div>

              {/* Alterations Charges */}
              {alterationCharges > 0 && (
                <div className="flex items-center justify-between text-zinc-300">
                  <span>{language === 'ur' ? 'الٹریشن فیس' : 'Tailor Alteration Fee'}</span>
                  <span className="font-mono text-[#DFCA95]">+{formatPKR(alterationCharges)}</span>
                </div>
              )}

              {/* Complimentary Accessories Notice */}
              {activeAccessories.some((a) => a.isIncluded) && (
                <div className="flex items-center justify-between text-zinc-400">
                  <span>{language === 'ur' ? 'شامل لوازمات' : 'Included Accessories'}</span>
                  <span className="font-mono text-emerald-400">No Charge (PKR 0)</span>
                </div>
              )}

              {/* Special Discount */}
              <div className="flex items-center justify-between">
                <span className="text-zinc-400">
                  {language === 'ur' ? 'خصوصی رعایت / ڈسکاؤنٹ' : 'Boutique Discount'}
                </span>
                <div className="relative w-36">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] text-zinc-500 font-mono">
                    Rs.
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={discount}
                    onChange={(e) => setDiscount(Number(e.target.value))}
                    className="w-full rounded-lg border border-zinc-700 bg-[#17181D] pl-8 pr-2.5 py-1.5 text-right font-mono text-rose-300 focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
              </div>

              {/* Net Payable Divider */}
              <div className="pt-3 border-t border-zinc-800 flex items-center justify-between text-sm">
                <span className="font-bold text-white font-cinzel">
                  {language === 'ur' ? 'کل قابلِ ادائیگی رقم' : 'Net Final Amount'}
                </span>
                <span className="text-lg font-black text-[#DFCA95] font-cinzel">
                  {formatPKR(netFinalAmount)}
                </span>
              </div>
            </div>

            {/* Counter Payment Intake */}
            <div className="rounded-xl border border-zinc-800 bg-[#17181D] p-4 mb-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white font-cinzel uppercase">
                  {language === 'ur' ? 'وصول شدہ رقم' : 'Counter Payment Received'}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setPaymentPercentage(100)}
                    className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#C5A85C] text-black hover:brightness-110 cursor-pointer"
                  >
                    100% Full
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentPercentage(50)}
                    className="px-2 py-0.5 rounded text-[10px] font-semibold bg-zinc-800 text-zinc-300 hover:text-white cursor-pointer"
                  >
                    50% Adv
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentPercentage(30)}
                    className="px-2 py-0.5 rounded text-[10px] font-semibold bg-zinc-800 text-zinc-300 hover:text-white cursor-pointer"
                  >
                    30% Adv
                  </button>
                </div>
              </div>

              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-zinc-500 font-mono">
                  PKR
                </span>
                <input
                  type="number"
                  min={0}
                  max={netFinalAmount}
                  required
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(Number(e.target.value))}
                  className="w-full rounded-xl border border-zinc-700 bg-[#121316] pl-12 pr-3 py-2.5 text-base font-bold font-mono text-emerald-400 focus:border-[#C5A85C] focus:outline-none"
                />
              </div>

              {/* Remaining Balance Indicator */}
              <div className="flex items-center justify-between text-xs pt-1 border-t border-zinc-800/80">
                <span className="text-zinc-400">
                  {language === 'ur' ? 'بقیہ واجب الادا رقم' : 'Remaining Balance'}
                </span>
                <span
                  className={`font-mono font-bold ${
                    remainingBalance > 0 ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                >
                  {formatPKR(remainingBalance)}
                </span>
              </div>

              {remainingBalance > 0 && (
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">
                    {language === 'ur' ? 'بقیہ رقم کی آخری تاریخ' : 'Balance Clearance Due Date'}
                  </label>
                  <input
                    type="date"
                    value={balanceDueDate}
                    onChange={(e) => setBalanceDueDate(e.target.value)}
                    className="w-full rounded-lg border border-zinc-700 bg-[#121316] px-3 py-1.5 text-xs text-white"
                  />
                </div>
              )}

              {/* Payment Method Selector */}
              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  {language === 'ur' ? 'طریقہ ادائیگی' : 'Payment Method'}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'cash', label: 'Cash at Counter' },
                      { id: 'bank_transfer', label: 'Bank / Raast' },
                      { id: 'credit_card', label: 'Credit / Debit Card' },
                      { id: 'easypaisa', label: 'JazzCash / EasyPaisa' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMethod(m.id)}
                      className={`px-2.5 py-1.5 text-[11px] rounded-lg border text-left transition cursor-pointer ${
                        paymentMethod === m.id
                          ? 'border-[#C5A85C] bg-[#C5A85C]/15 text-[#DFCA95] font-semibold'
                          : 'border-zinc-800 bg-[#121316] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Transaction Ref */}
              {paymentMethod !== 'cash' && (
                <div>
                  <label className="block text-[11px] text-zinc-400 mb-1">
                    Transaction / Approval Reference #
                  </label>
                  <input
                    type="text"
                    value={transactionRef}
                    onChange={(e) => setTransactionRef(e.target.value)}
                    placeholder="e.g. Raast Ref # 9382019"
                    className="w-full rounded-lg border border-zinc-700 bg-[#121316] px-3 py-1.5 text-xs text-white"
                  />
                </div>
              )}
            </div>

            {saleError && (
              <div className="mb-3 p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{saleError}</span>
              </div>
            )}

            {/* Submit Button */}
          <SchemeWorkerField value={schemeWorker} onChange={setSchemeWorker} />
            <button
              type="submit"
              disabled={isSubmitting || !selectedProduct}
              className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-[#C5A85C] via-[#D4AF37] to-[#9E823E] text-black font-extrabold text-sm uppercase tracking-wider font-cinzel hover:brightness-110 active:scale-[0.99] transition shadow-lg disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
            >
              <ShoppingBag className="w-4 h-4 stroke-[2.5]" />
              <span>
                {isSubmitting
                  ? 'Processing...'
                  : language === 'ur'
                  ? 'فروخت مکمل کریں اور انوائس پرنٹ کریں'
                  : 'Complete Sale & Print Tax Invoice'}
              </span>
            </button>
          </div>
        </div>
      </form>

      {/* Official Tax Invoice Modal on Sale Completion */}
      {completedSale && (
        <InvoiceModal
          isOpen={showInvoiceModal}
          onClose={() => setShowInvoiceModal(false)}
          docType="sales_invoice"
          sale={completedSale}
        />
      )}
    </div>
  );
};
