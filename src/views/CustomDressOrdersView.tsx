import { SchemeWorkerField } from '../components/Scheme';
import { AddCustomItem } from '../components/AddCustomItem';
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useBoutique } from '../context/BoutiqueContext';
import {
  CustomDressOrder,
  CustomOrderType,
  CustomOrderProductionStatus,
  DressMeasurements,
  OutfitAccessory,
  Payment,
} from '../types';
import { compressImageFile } from '../lib/imageUtils';
import { uploadImageFileToCloudStorage } from '../lib/storageUtils';
import { CloudImage } from '../components/CloudImage';
import { addDaysToDateStr, getKarachiDateString } from '../lib/dateUtils';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  Scissors,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Calendar,
  AlertTriangle,
  User,
  Phone,
  DollarSign,
  ShieldCheck,
  ChevronRight,
  Eye,
  Edit,
  Trash2,
  Printer,
  MessageCircle,
  Sparkles,
  Layers,
  ArrowRight,
  X,
  Camera,
  Ruler,
  Check,
  Upload,
  Banknote,
} from 'lucide-react';

export const STAGE_CONFIG: {
  key: CustomOrderProductionStatus;
  step: number;
  label: string;
  urdu: string;
  color: string;
}[] = [
  { key: 'inquiry', step: 1, label: '1. New Inquiry', urdu: 'نئی پوچھ گچھ', color: 'bg-zinc-500' },
  { key: 'design_approved', step: 2, label: '2. Design Approved', urdu: 'ڈیزائن منظور', color: 'bg-blue-500' },
  { key: 'advance_received', step: 3, label: '3. Advance Received', urdu: 'پیشگی رقم وصول', color: 'bg-amber-500' },
  { key: 'fabric_arranged', step: 4, label: '4. Fabric Arranged', urdu: 'کپڑا فراہم', color: 'bg-indigo-500' },
  { key: 'cutting_started', step: 5, label: '5. Cutting Started', urdu: 'کٹائی شروع', color: 'bg-purple-500' },
  { key: 'stitching_in_progress', step: 6, label: '6. Stitching in Progress', urdu: 'سلائی جاری', color: 'bg-cyan-500' },
  { key: 'embroidery_in_progress', step: 7, label: '7. Embroidery in Progress', urdu: 'کڑھائی / زردوزی', color: 'bg-pink-500' },
  { key: 'finishing', step: 8, label: '8. Finishing', urdu: 'فنشنگ و استری', color: 'bg-teal-500' },
  { key: 'quality_check', step: 9, label: '9. Quality Check', urdu: 'کوالٹی معائنہ', color: 'bg-emerald-500' },
  { key: 'ready_for_delivery', step: 10, label: '10. Ready for Delivery', urdu: 'تیار برائے ترسیل', color: 'bg-lime-500' },
  { key: 'delivered', step: 11, label: '11. Delivered', urdu: 'ترسیل مکمل', color: 'bg-sky-500' },
  { key: 'completed', step: 12, label: '12. Completed', urdu: 'آرڈر مکمل', color: 'bg-green-600' },
  { key: 'cancelled', step: 13, label: '13. Cancelled', urdu: 'منسوخ شدہ', color: 'bg-red-600' },
];

export const CustomDressOrdersView: React.FC = () => {
  const {
    language,
    customOrders,
    customers,
    createCustomOrder,
    addListValue,
    updateCustomOrderStatus,
    updateCustomOrder,
    deleteCustomOrder,
    collectPayment,
    saveCustomerMeasurements,
    getCategoryAccessories,
    formatPKR,
    generateWhatsAppLink,
    shopId,
    settings,
  } = useBoutique();

  const [schemeWorker, setSchemeWorker] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'rent' | 'sale' | 'in_production' | 'ready' | 'completed'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<CustomDressOrder | null>(null);
  const [isNewOrderModalOpen, setIsNewOrderModalOpen] = useState(false);
  const [statusChangeNote, setStatusChangeNote] = useState('');
  const [showJobCardPrint, setShowJobCardPrint] = useState(false);
  const [orderToDelete, setOrderToDelete] = useState<CustomDressOrder | null>(null);
  const [orderFormError, setOrderFormError] = useState<string | null>(null);
  const [collectOrderTarget, setCollectOrderTarget] = useState<CustomDressOrder | null>(null);
  const [collectOrderAmount, setCollectOrderAmount] = useState<number>(0);
  const [collectOrderMethod, setCollectOrderMethod] = useState<Payment['method']>('cash');
  const [collectOrderRef, setCollectOrderRef] = useState('');

  // New Order Form State
  const [formOrderType, setFormOrderType] = useState<CustomOrderType>('rent');
  const [formCustomerId, setFormCustomerId] = useState('');
  const [formCustomerName, setFormCustomerName] = useState('');
  const [formCustomerPhone, setFormCustomerPhone] = useState('');
  const [formCustomerWhatsapp, setFormCustomerWhatsapp] = useState('');
  const [formCustomerAddress, setFormCustomerAddress] = useState('');
  const [formDressName, setFormDressName] = useState('');
  const [formCategory, setFormCategory] = useState('LEHENGA');
  const [formReferenceImages, setFormReferenceImages] = useState<string[]>([
    'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80',
  ]);
  const [imageInputUrl, setImageInputUrl] = useState('');
  const [formFabric, setFormFabric] = useState('');
  const [formColor, setFormColor] = useState('');
  const [formEmbroidery, setFormEmbroidery] = useState('');
  const [formArtisan, setFormArtisan] = useState('Master Farooq (Workshop)');
  const [formTargetDelivery, setFormTargetDelivery] = useState(() =>
    addDaysToDateStr(getKarachiDateString(), 14)
  );
  const [formEventDate, setFormEventDate] = useState(() =>
    addDaysToDateStr(getKarachiDateString(), 16)
  );
  const [formEstimatedCost, setFormEstimatedCost] = useState(65000);
  const [formAgreedPrice, setFormAgreedPrice] = useState(120000);
  const [formAdvancePaid, setFormAdvancePaid] = useState(60000);
  const [formSecurityDeposit, setFormSecurityDeposit] = useState(25000);
  const [formSecurityType, setFormSecurityType] = useState<'id_card' | 'cash_deposit'>('cash_deposit');
  const [formNotes, setFormNotes] = useState('');

  // Measurements Form
  const [measurements, setMeasurements] = useState<DressMeasurements>({
    unit: 'inches',
    blouseLength: 15,
    chest: 38,
    bust: 38,
    waist: 30,
    shoulder: 14.5,
    sleeveLength: 20,
    lehengaLength: 43,
    waistCircumference: 32,
    hip: 40,
    flare: 180,
    notes: '2-inch margin inside.',
  });

  // Accessories Checklist
  const [accessories, setAccessories] = useState<OutfitAccessory[]>(() =>
    getCategoryAccessories('LEHENGA')
  );

  // Handle Customer Selection
  const handleSelectCustomer = (custId: string) => {
    setFormCustomerId(custId);
    const targetCust = customers.find((c) => c.id === custId);
    if (targetCust) {
      setFormCustomerName(targetCust.name);
      setFormCustomerPhone(targetCust.phone);
      setFormCustomerWhatsapp(targetCust.whatsapp || targetCust.phone);
      setFormCustomerAddress(targetCust.address || '');

      // Auto-load saved measurements if available
      if (targetCust.savedMeasurements && targetCust.savedMeasurements[formCategory]) {
        setMeasurements(targetCust.savedMeasurements[formCategory]);
      }
    }
  };

  // Handle Category Change
  const handleCategoryChange = (cat: string) => {
    setFormCategory(cat);
    setAccessories((prev) => [
      ...getCategoryAccessories(cat),
      ...prev.filter((a) => a.id.startsWith('acc-custom-')),
    ]);

    // Check if customer already has measurements for this category
    if (formCustomerId) {
      const cust = customers.find((c) => c.id === formCustomerId);
      if (cust?.savedMeasurements && cust.savedMeasurements[cat]) {
        setMeasurements(cust.savedMeasurements[cat]);
      }
    }
  };

  // Add Reference Image via URL
  const handleAddImage = () => {
    if (imageInputUrl.trim()) {
      setFormReferenceImages([...formReferenceImages, imageInputUrl.trim()]);
      setImageInputUrl('');
    }
  };

  // Upload Reference Image from System or Phone Gallery (Cloud Storage + compressed fallback)
  const handleReferenceFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setOrderFormError(null);
    try {
      const uploaded: string[] = [];
      for (let i = 0; i < files.length; i++) {
        try {
          const url = await uploadImageFileToCloudStorage(shopId, 'custom_orders', files[i]);
          uploaded.push(url);
        } catch (err) {
          const reason = err instanceof Error ? err.message : 'Unknown error';
          setOrderFormError(`Picture cloud par upload nahi hui (${reason}). Abhi sirf is phone mein save hai.`);
          const compressed = await compressImageFile(files[i]);
          uploaded.push(compressed);
        }
      }
      setFormReferenceImages((prev) => [...uploaded, ...prev]);
    } catch {
      setOrderFormError('Failed to upload selected reference photo.');
    } finally {
      e.target.value = '';
    }
  };

  // Remove Reference Image
  const handleRemoveImage = (index: number) => {
    setFormReferenceImages(formReferenceImages.filter((_, i) => i !== index));
  };

  const handleAddCustomItem = async (name: string, printName: string, saveToList: boolean) => {
    const same = (a: OutfitAccessory) => a.name.toLowerCase() === name.toLowerCase();
    setAccessories((prev) =>
      prev.some(same)
        ? prev.map((a) => (same(a) ? { ...a, isIncluded: true, printName: printName || name } : a))
        : [
            ...prev,
            {
              id: 'acc-custom-' + Date.now(),
              name,
              printName: printName || name,
              category: 'Custom',
              isMandatory: false,
              price: 0,
              isIncluded: true,
            },
          ]
    );
    if (saveToList) {
      await addListValue({ listType: 'invoice_item', value: name, printName: printName || undefined });
    }
  };

  // Toggle Accessory
  const handleToggleAccessory = (id: string) => {
    setAccessories(
      accessories.map((acc) => (acc.id === id ? { ...acc, isIncluded: !acc.isIncluded } : acc))
    );
  };

  // Submit New Order
  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setOrderFormError(null);
    if (!formCustomerName || !formCustomerPhone || !formDressName) {
      setOrderFormError('Please provide customer name, phone number, and dress title.');
      return;
    }

    const res = await createCustomOrder({
      schemeWorker,
      orderType: formOrderType,
      customerId: formCustomerId,
      customerName: formCustomerName,
      customerPhone: formCustomerPhone,
      customerWhatsapp: formCustomerWhatsapp || formCustomerPhone,
      customerAddress: formCustomerAddress,
      dressName: formDressName,
      category: formCategory,
      referenceImages: formReferenceImages,
      fabricDetails: formFabric,
      colorPreferences: formColor,
      embroideryDetails: formEmbroidery,
      assignedArtisan: formArtisan,
      targetDeliveryDate: formTargetDelivery,
      eventDate: formEventDate,
      estimatedProductionCost: formEstimatedCost,
      agreedPrice: formAgreedPrice,
      advancePaid: formAdvancePaid,
      securityDepositAmount: formOrderType === 'rent' ? formSecurityDeposit : 0,
      securityType: formSecurityType,
      rentalStartDate: formTargetDelivery,
      expectedReturnDate: formEventDate,
      measurements,
      accessories,
      notes: formNotes,
    });

    if (res.success && res.customOrder) {
      setIsNewOrderModalOpen(false);
      setSelectedOrder(res.customOrder);
    }
  };

  // Filter Orders
  const filteredOrders = customOrders.filter((order) => {
    const matchesSearch =
      order.orderNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      order.customerName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      order.dressName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (order.assignedArtisan || '').toLowerCase().includes(searchQuery.toLowerCase());

    if (!matchesSearch) return false;

    if (activeFilter === 'rent') return order.orderType === 'rent';
    if (activeFilter === 'sale') return order.orderType === 'sale';
    if (activeFilter === 'in_production') {
      return !['inquiry', 'ready_for_delivery', 'delivered', 'completed', 'cancelled'].includes(order.productionStatus);
    }
    if (activeFilter === 'ready') return order.productionStatus === 'ready_for_delivery';
    if (activeFilter === 'completed') return order.productionStatus === 'completed' || order.productionStatus === 'delivered';

    return true;
  });

  const getStageInfo = (status: CustomOrderProductionStatus) => {
    return STAGE_CONFIG.find((s) => s.key === status) || STAGE_CONFIG[0];
  };

  const getProgressPercent = (status: CustomOrderProductionStatus) => {
    if (status === 'cancelled') return 0;
    const stage = getStageInfo(status);
    return Math.min(100, Math.round((stage.step / 12) * 100));
  };

  // WhatsApp Progress Update Message
  const getWhatsAppMessage = (order: CustomDressOrder) => {
    const stage = getStageInfo(order.productionStatus);
    const balance = order.remainingBalance;

    const storeName = settings.businessName || 'BOUTIQUE RSP';
    return `*${storeName} – Bespoke Bridal Update* 🌸
Dear ${order.customerName},
Your custom dress order *${order.dressName}* (Order #${order.orderNumber}) has reached:
📍 *Stage ${stage.step}/12: ${stage.label}*
Target Delivery: ${order.targetDeliveryDate}
Remaining Balance: PKR ${balance.toLocaleString('en-PK')}

For inquiries, contact us at ${settings.phone || '+92 42 35748899'}. Thank you for trusting ${storeName}!`;
  };

  return (
    <div className="space-y-6">
      {/* Top Header Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-6 rounded-2xl bg-[#121316] border border-zinc-800/80 shadow-xl">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-[#C5A85C]/15 text-[#DFCA95] border border-[#C5A85C]/30">
              Bespoke Couture &amp; 13-Stage Workflow
            </span>
            <span className="text-xs text-zinc-400">• Total: {customOrders.length} Orders</span>
          </div>
          <h1 className="text-2xl font-black font-cinzel text-[#DFCA95] tracking-wide mt-1">
            Custom Dress Orders
          </h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Manage made-to-order bridal Lehengas, Maxis, and Sherwanis for both rental and direct purchase.
          </p>
        </div>

        <button
          onClick={() => setIsNewOrderModalOpen(true)}
          className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold text-xs uppercase tracking-wider shadow-lg hover:brightness-110 active:scale-95 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Custom Order</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-xl bg-[#141518] border border-zinc-800">
          <p className="text-[11px] text-zinc-400 font-medium">In Workshop Production</p>
          <p className="text-2xl font-bold font-cinzel text-[#DFCA95] mt-1">
            {customOrders.filter((o) => !['delivered', 'completed', 'cancelled'].includes(o.productionStatus)).length}
          </p>
          <span className="text-[10px] text-zinc-500">Active artisan work</span>
        </div>

        <div className="p-4 rounded-xl bg-[#141518] border border-zinc-800">
          <p className="text-[11px] text-zinc-400 font-medium">Ready for Fitting / Delivery</p>
          <p className="text-2xl font-bold font-cinzel text-emerald-400 mt-1">
            {customOrders.filter((o) => o.productionStatus === 'ready_for_delivery').length}
          </p>
          <span className="text-[10px] text-emerald-500/80">Quality checked</span>
        </div>

        <div className="p-4 rounded-xl bg-[#141518] border border-zinc-800">
          <p className="text-[11px] text-zinc-400 font-medium">Custom for Rent vs Sale</p>
          <div className="flex items-center gap-3 mt-1">
            <span className="text-sm font-bold text-amber-300">
              Rent: {customOrders.filter((o) => o.orderType === 'rent').length}
            </span>
            <span className="text-zinc-600">|</span>
            <span className="text-sm font-bold text-blue-300">
              Sale: {customOrders.filter((o) => o.orderType === 'sale').length}
            </span>
          </div>
          <span className="text-[10px] text-zinc-500">Dual revenue channels</span>
        </div>

        <div className="p-4 rounded-xl bg-[#141518] border border-zinc-800">
          <p className="text-[11px] text-zinc-400 font-medium">Pending Client Balance</p>
          <p className="text-xl font-bold font-mono text-rose-300 mt-1">
            {formatPKR(customOrders.reduce((sum, o) => sum + (o.remainingBalance || 0), 0))}
          </p>
          <span className="text-[10px] text-zinc-500">Payable at handover</span>
        </div>
      </div>

      {/* Search & Status Filters */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-xl bg-[#121316] border border-zinc-800">
        <div className="flex items-center gap-1.5 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0 text-xs">
          {[
            { id: 'all', label: 'All Orders' },
            { id: 'in_production', label: 'In Production' },
            { id: 'ready', label: 'Ready for Delivery' },
            { id: 'rent', label: 'Rent Only' },
            { id: 'sale', label: 'Sale Only' },
            { id: 'completed', label: 'Completed' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg whitespace-nowrap transition cursor-pointer ${
                activeFilter === tab.id
                  ? 'bg-[#C5A85C] text-black font-bold shadow-sm'
                  : 'text-zinc-400 hover:text-white hover:bg-zinc-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search order #, dress, artisan..."
            className="w-full rounded-lg border border-zinc-800 bg-[#16171B] pl-9 pr-3 py-1.5 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none transition"
          />
        </div>
      </div>

      {/* Orders Grid / Table */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredOrders.length === 0 ? (
          <div className="col-span-full py-16 text-center text-zinc-500 bg-[#131417] rounded-2xl border border-zinc-800/80">
            <Scissors className="w-10 h-10 mx-auto text-zinc-600 mb-2" />
            <p className="text-sm font-medium">No custom orders found matching this filter.</p>
          </div>
        ) : (
          filteredOrders.map((order) => {
            const stage = getStageInfo(order.productionStatus);
            const progress = getProgressPercent(order.productionStatus);
            const isRent = order.orderType === 'rent';

            return (
              <div
                key={order.id}
                onClick={() => setSelectedOrder(order)}
                className="group relative rounded-2xl bg-[#141518] border border-zinc-800/90 hover:border-[#C5A85C]/50 transition-all p-5 shadow-lg flex flex-col justify-between cursor-pointer"
              >
                <div>
                  {/* Top Header */}
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] font-bold text-[#C5A85C]">
                        {order.orderNumber}
                      </span>
                      <h3 className="font-bold text-sm text-[#F3EFE6] line-clamp-1 mt-0.5 group-hover:text-[#DFCA95] transition">
                        {order.dressName}
                      </h3>
                      <p className="text-[11px] text-zinc-400">
                        Client: <span className="text-zinc-200 font-medium">{order.customerName}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold uppercase rounded-md border ${
                          isRent
                            ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                            : 'bg-blue-500/10 text-blue-300 border-blue-500/30'
                        }`}
                      >
                        {isRent ? 'For Rent' : 'For Sale'}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOrderToDelete(order);
                        }}
                        className="p-1 rounded-md border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-rose-400 hover:border-rose-500/40 transition cursor-pointer"
                        title="Remove custom order"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Thumbnail / Reference Image */}
                  <div className="mt-3 relative h-36 rounded-xl overflow-hidden bg-black border border-zinc-800">
                    {order.referenceImages && order.referenceImages.length > 0 ? (
                      <CloudImage
                        src={order.referenceImages[0]}
                        alt={order.dressName}
                        className="w-full h-full object-cover object-top group-hover:scale-105 transition duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-600">
                        <Camera className="w-8 h-8" />
                      </div>
                    )}

                    {order.referenceImages && order.referenceImages.length > 1 && (
                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 text-[9px] font-bold rounded bg-black/80 text-white border border-zinc-700">
                        +{order.referenceImages.length - 1} photos
                      </span>
                    )}

                    <div className="absolute top-2 left-2 px-2 py-0.5 text-[10px] font-semibold rounded bg-black/80 text-zinc-300 border border-zinc-700/80">
                      {order.category}
                    </div>
                  </div>

                  {/* 13-Stage Progress Indicator */}
                  <div className="mt-3.5 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-zinc-300 flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${stage.color}`} />
                        {stage.label}
                      </span>
                      <span className="font-mono text-zinc-400 font-bold">{progress}%</span>
                    </div>

                    <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#C5A85C] to-[#DFCA95] rounded-full transition-all duration-300"
                        style={{ width: `${progress}%` }}
                      />
                    </div>
                  </div>

                  {/* Artisan & Dates */}
                  <div className="mt-3 pt-3 border-t border-zinc-800/80 grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-zinc-500 block text-[10px]">Assigned Artisan</span>
                      <span className="text-zinc-300 font-medium truncate block">
                        {order.assignedArtisan || 'Master Tailor'}
                      </span>
                    </div>
                    <div>
                      <span className="text-zinc-500 block text-[10px]">Target Delivery</span>
                      <span className="text-zinc-300 font-medium block">
                        {order.targetDeliveryDate}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Financial Summary Footer */}
                <div className="mt-4 pt-3 border-t border-zinc-800/80 flex items-center justify-between text-xs">
                  <div>
                    <span className="text-[10px] text-zinc-500 block">Agreed Quote</span>
                    <span className="font-mono font-bold text-[#DFCA95]">
                      {formatPKR(order.agreedPrice)}
                    </span>
                  </div>

                  <div className="text-right">
                    <span className="text-[10px] text-zinc-500 block">Remaining Due</span>
                    <span
                      className={`font-mono font-bold ${
                        order.remainingBalance > 0 ? 'text-amber-400' : 'text-emerald-400'
                      }`}
                    >
                      {formatPKR(order.remainingBalance)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Detail / Stepper Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-4xl rounded-2xl bg-[#121316] border border-[#C5A85C]/40 shadow-2xl p-6 sm:p-8 my-8 text-[#EDE8DF] space-y-6 max-h-[92vh] overflow-y-auto">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-zinc-800 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 text-xs font-mono font-bold rounded bg-[#C5A85C]/20 text-[#DFCA95] border border-[#C5A85C]/30">
                    {selectedOrder.orderNumber}
                  </span>
                  <span
                    className={`px-2 py-0.5 text-xs font-bold uppercase rounded ${
                      selectedOrder.orderType === 'rent'
                        ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                    }`}
                  >
                    Custom {selectedOrder.orderType === 'rent' ? 'Rental Booking' : 'Direct Sale'}
                  </span>
                </div>
                <h2 className="text-xl font-bold font-cinzel text-white mt-1">
                  {selectedOrder.dressName}
                </h2>
                <p className="text-xs text-zinc-400">
                  Client: {selectedOrder.customerName} ({selectedOrder.customerPhone})
                </p>
              </div>

              <div className="flex items-center gap-2">
                {/* WhatsApp Update Button */}
                <a
                  href={generateWhatsAppLink(
                    selectedOrder.customerPhone,
                    getWhatsAppMessage(selectedOrder)
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 text-xs font-semibold hover:bg-emerald-600/30 transition"
                  title="Send WhatsApp Production Stage Update"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">WhatsApp Update</span>
                </a>

                {/* Print Job Card */}
                <button
                  onClick={() => setShowJobCardPrint(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-700 bg-zinc-800 text-zinc-200 text-xs font-medium hover:border-amber-400/50 hover:text-white transition cursor-pointer"
                  title="Print Workshop Job Card"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Job Card</span>
                </button>

                <button
                  onClick={() => setSelectedOrder(null)}
                  className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* 13-Stage Visual Stepper */}
            <div className="p-4 rounded-xl bg-[#16171B] border border-zinc-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase font-bold tracking-wider text-zinc-400 font-cinzel">
                  13-Stage Production Workflow
                </span>
                <span className="text-xs font-mono font-bold text-[#DFCA95]">
                  Current: {getStageInfo(selectedOrder.productionStatus).label}
                </span>
              </div>

              {/* Stepper Dots & Horizontal Track */}
              <div className="overflow-x-auto pb-2">
                <div className="flex items-center gap-2 min-w-[700px]">
                  {STAGE_CONFIG.slice(0, 12).map((st) => {
                    const currentStep = getStageInfo(selectedOrder.productionStatus).step;
                    const isPassed = st.step <= currentStep;
                    const isCurrent = st.step === currentStep;

                    return (
                      <div key={st.key} className="flex-1 flex flex-col items-center text-center">
                        <button
                          onClick={() => {
                            updateCustomOrderStatus(
                              selectedOrder.id,
                              st.key,
                              statusChangeNote || undefined
                            );
                            setSelectedOrder({
                              ...selectedOrder,
                              productionStatus: st.key,
                            });
                            setStatusChangeNote('');
                          }}
                          className={`w-7 h-7 rounded-full flex items-center justify-center text-[10px] font-bold transition cursor-pointer ${
                            isCurrent
                              ? 'bg-[#C5A85C] text-black ring-4 ring-[#C5A85C]/20 scale-110'
                              : isPassed
                              ? 'bg-emerald-600 text-white'
                              : 'bg-zinc-800 text-zinc-500 hover:bg-zinc-700 hover:text-zinc-200'
                          }`}
                          title={`Click to set stage to: ${st.label}`}
                        >
                          {isPassed && !isCurrent ? <Check className="w-3.5 h-3.5" /> : st.step}
                        </button>
                        <span
                          className={`text-[9px] mt-1 line-clamp-1 leading-tight ${
                            isCurrent
                              ? 'text-[#DFCA95] font-bold'
                              : isPassed
                              ? 'text-zinc-300'
                              : 'text-zinc-600'
                          }`}
                        >
                          {st.label.replace(/^\d+\.\s*/, '')}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Status Advance Controls */}
              <div className="pt-2 border-t border-zinc-800/80 flex flex-col sm:flex-row items-center gap-2">
                <input
                  type="text"
                  value={statusChangeNote}
                  onChange={(e) => setStatusChangeNote(e.target.value)}
                  placeholder="Optional milestone note (e.g. Master Farooq completed kali cutting)..."
                  className="flex-1 rounded-lg border border-zinc-800 bg-[#121316] px-3 py-1.5 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
                />

                <div className="flex items-center gap-2">
                  {STAGE_CONFIG.map((st) => {
                    const currentStep = getStageInfo(selectedOrder.productionStatus).step;
                    if (st.step === currentStep + 1 && st.step <= 12) {
                      return (
                        <button
                          key={st.key}
                          onClick={() => {
                            updateCustomOrderStatus(
                              selectedOrder.id,
                              st.key,
                              statusChangeNote || undefined
                            );
                            setSelectedOrder({
                              ...selectedOrder,
                              productionStatus: st.key,
                            });
                            setStatusChangeNote('');
                          }}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C5A85C] text-black font-bold text-xs hover:brightness-110 transition cursor-pointer"
                        >
                          <span>Advance to: {st.label}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      );
                    }
                    return null;
                  })}
                </div>
              </div>
            </div>

            {/* Reference Photographs Gallery */}
            <div className="space-y-2">
              <h3 className="text-xs uppercase font-bold tracking-wider text-zinc-400 font-cinzel">
                Customer Reference Photographs ({selectedOrder.referenceImages?.length || 0})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {selectedOrder.referenceImages?.map((img, idx) => (
                  <a
                    key={idx}
                    href={img}
                    target="_blank"
                    rel="noreferrer"
                    className="group relative h-40 rounded-xl overflow-hidden border border-zinc-800 bg-black block"
                  >
                    <CloudImage
                      src={img}
                      alt={`Reference ${idx + 1}`}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition">
                      <Eye className="w-5 h-5 text-white" />
                    </div>
                  </a>
                ))}
              </div>
            </div>

            {/* Two-Column Specification & Measurements */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Left Column: Design & Workshop Details */}
              <div className="p-4 rounded-xl bg-[#16171B] border border-zinc-800 space-y-3">
                <h3 className="text-xs uppercase font-bold tracking-wider text-[#DFCA95] font-cinzel">
                  Design &amp; Workshop Specs
                </h3>

                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-zinc-500">Fabric &amp; Lining:</span>
                    <p className="text-zinc-200 font-medium">
                      {selectedOrder.fabricDetails || 'Pure Handloom Silk & Net'}
                    </p>
                  </div>
                  <div>
                    <span className="text-zinc-500">Color Palette:</span>
                    <p className="text-zinc-200 font-medium">
                      {selectedOrder.colorPreferences || 'Custom shade'}
                    </p>
                  </div>
                  <div>
                    <span className="text-zinc-500">Embroidery &amp; Handwork:</span>
                    <p className="text-zinc-200 font-medium">
                      {selectedOrder.embroideryDetails || 'Zardozi, Dabka, Naqshi & Resham'}
                    </p>
                  </div>
                  <div>
                    <span className="text-zinc-500">Assigned Master Artisan:</span>
                    <p className="text-zinc-200 font-bold text-[#DFCA95]">
                      {selectedOrder.assignedArtisan || 'Workshop Master Tailor'}
                    </p>
                  </div>
                  <div>
                    <span className="text-zinc-500">Target Delivery Date:</span>
                    <p className="text-zinc-200 font-medium">
                      {selectedOrder.targetDeliveryDate} (Event: {selectedOrder.eventDate || 'N/A'})
                    </p>
                  </div>
                </div>
              </div>

              {/* Right Column: Tailored Measurements */}
              <div className="p-4 rounded-xl bg-[#16171B] border border-zinc-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs uppercase font-bold tracking-wider text-[#DFCA95] font-cinzel">
                    Custom Measurements ({selectedOrder.measurements?.unit || 'inches'})
                  </h3>
                  <span className="text-[10px] text-zinc-400">Category: {selectedOrder.category}</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  {selectedOrder.measurements?.chest !== undefined && (
                    <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                      <span className="text-[10px] text-zinc-500 block">Chest</span>
                      <span className="font-bold text-white">{selectedOrder.measurements.chest}"</span>
                    </div>
                  )}
                  {selectedOrder.measurements?.bust !== undefined && (
                    <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                      <span className="text-[10px] text-zinc-500 block">Bust</span>
                      <span className="font-bold text-white">{selectedOrder.measurements.bust}"</span>
                    </div>
                  )}
                  {selectedOrder.measurements?.waist !== undefined && (
                    <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                      <span className="text-[10px] text-zinc-500 block">Waist</span>
                      <span className="font-bold text-white">{selectedOrder.measurements.waist}"</span>
                    </div>
                  )}
                  {selectedOrder.measurements?.hip !== undefined && (
                    <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                      <span className="text-[10px] text-zinc-500 block">Hip</span>
                      <span className="font-bold text-white">{selectedOrder.measurements.hip}"</span>
                    </div>
                  )}
                  {selectedOrder.measurements?.shoulder !== undefined && (
                    <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                      <span className="text-[10px] text-zinc-500 block">Shoulder</span>
                      <span className="font-bold text-white">{selectedOrder.measurements.shoulder}"</span>
                    </div>
                  )}
                  {selectedOrder.measurements?.sleeveLength !== undefined && (
                    <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                      <span className="text-[10px] text-zinc-500 block">Sleeve</span>
                      <span className="font-bold text-white">{selectedOrder.measurements.sleeveLength}"</span>
                    </div>
                  )}
                  {selectedOrder.measurements?.blouseLength !== undefined && (
                    <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                      <span className="text-[10px] text-zinc-500 block">Blouse L.</span>
                      <span className="font-bold text-white">{selectedOrder.measurements.blouseLength}"</span>
                    </div>
                  )}
                  {selectedOrder.measurements?.lehengaLength !== undefined && (
                    <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                      <span className="text-[10px] text-zinc-500 block">Lehenga L.</span>
                      <span className="font-bold text-white">{selectedOrder.measurements.lehengaLength}"</span>
                    </div>
                  )}
                  {selectedOrder.measurements?.maxiLength !== undefined && (
                    <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                      <span className="text-[10px] text-zinc-500 block">Maxi L.</span>
                      <span className="font-bold text-white">{selectedOrder.measurements.maxiLength}"</span>
                    </div>
                  )}
                  {selectedOrder.measurements?.flare !== undefined && (
                    <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                      <span className="text-[10px] text-zinc-500 block">Flare</span>
                      <span className="font-bold text-white">{selectedOrder.measurements.flare}"</span>
                    </div>
                  )}
                  {selectedOrder.measurements?.sherwaniLength !== undefined && (
                    <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                      <span className="text-[10px] text-zinc-500 block">Sherwani L.</span>
                      <span className="font-bold text-white">{selectedOrder.measurements.sherwaniLength}"</span>
                    </div>
                  )}
                  {selectedOrder.measurements?.trouserLength !== undefined && (
                    <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                      <span className="text-[10px] text-zinc-500 block">Trouser L.</span>
                      <span className="font-bold text-white">{selectedOrder.measurements.trouserLength}"</span>
                    </div>
                  )}
                </div>

                {selectedOrder.measurements?.notes && (
                  <p className="text-[11px] text-zinc-400 italic">
                    Note: {selectedOrder.measurements.notes}
                  </p>
                )}
              </div>
            </div>

            {/* Accessories Checklist */}
            <div className="p-4 rounded-xl bg-[#16171B] border border-zinc-800 space-y-2">
              <h3 className="text-xs uppercase font-bold tracking-wider text-zinc-400 font-cinzel">
                Included Outfit Components &amp; Accessories
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {selectedOrder.accessories?.map((acc) => (
                  <div
                    key={acc.id}
                    className={`flex items-center gap-2 p-2 rounded-lg border ${
                      acc.isIncluded
                        ? 'bg-zinc-900 border-[#C5A85C]/40 text-[#DFCA95]'
                        : 'bg-zinc-950 border-zinc-800 text-zinc-500 line-through'
                    }`}
                  >
                    <CheckCircle2
                      className={`w-3.5 h-3.5 ${
                        acc.isIncluded ? 'text-[#C5A85C]' : 'text-zinc-600'
                      }`}
                    />
                    <span className="truncate">{acc.name}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Financial Ledger & Balance */}
            <div className="p-4 rounded-xl bg-[#141518] border border-zinc-800 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-6 text-xs">
                <div>
                  <span className="text-[10px] text-zinc-500 block">Estimated Cost</span>
                  <span className="font-mono text-zinc-300">
                    {formatPKR(selectedOrder.estimatedProductionCost)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-500 block">Agreed Price</span>
                  <span className="font-mono font-bold text-[#DFCA95] text-sm">
                    {formatPKR(selectedOrder.agreedPrice)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-500 block">Advance Paid</span>
                  <span className="font-mono text-emerald-400">
                    {formatPKR(selectedOrder.advancePaid)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] text-zinc-500 block">Remaining Due</span>
                  <span className="font-mono font-bold text-amber-400 text-sm">
                    {formatPKR(selectedOrder.remainingBalance)}
                  </span>
                </div>
                {selectedOrder.orderType === 'rent' && (
                  <div>
                    <span className="text-[10px] text-zinc-500 block">Security Deposit</span>
                    <span className="font-mono text-zinc-200">
                      {formatPKR(selectedOrder.securityDepositAmount || 0)} ({selectedOrder.securityType})
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                {selectedOrder.remainingBalance > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCollectOrderTarget(selectedOrder);
                      setCollectOrderAmount(selectedOrder.remainingBalance);
                      setCollectOrderMethod('cash');
                      setCollectOrderRef('');
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white transition cursor-pointer text-xs font-bold"
                  >
                    <Banknote className="w-4 h-4" />
                    <span>Collect Balance</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOrderToDelete(selectedOrder)}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg border border-red-500/30 text-red-400 hover:bg-red-500/10 transition cursor-pointer text-xs font-semibold"
                  title="Delete Custom Order"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Order</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Custom Order Modal */}
      {isNewOrderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm overflow-y-auto">
          <div className="relative w-full max-w-3xl rounded-2xl bg-[#121316] border border-[#C5A85C]/50 shadow-2xl p-6 sm:p-8 my-8 text-[#EDE8DF] space-y-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h2 className="text-lg font-bold font-cinzel text-[#DFCA95]">
                  Create New Bespoke Bridal Order
                </h2>
                <p className="text-xs text-zinc-400">
                  Custom-made dress tailored to client reference photos for Rental or Direct Purchase.
                </p>
              </div>
              <button
                onClick={() => setIsNewOrderModalOpen(false)}
                className="p-1.5 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateOrder} className="space-y-5 text-xs">
              {orderFormError && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-semibold">
                  {orderFormError}
                </div>
              )}
              {/* Order Channel: Rent vs Sale */}
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 font-cinzel mb-1.5">
                  Order Type / Channel
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setFormOrderType('rent')}
                    className={`py-2.5 rounded-xl border text-center font-bold text-xs transition cursor-pointer ${
                      formOrderType === 'rent'
                        ? 'bg-[#C5A85C] text-black border-[#C5A85C]'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    Custom Dress for RENT (Includes Security Deposit)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormOrderType('sale')}
                    className={`py-2.5 rounded-xl border text-center font-bold text-xs transition cursor-pointer ${
                      formOrderType === 'sale'
                        ? 'bg-[#C5A85C] text-black border-[#C5A85C]'
                        : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-white'
                    }`}
                  >
                    Custom Dress for SALE (Made for Outright Purchase)
                  </button>
                </div>
              </div>

              {/* Customer Profile Picker or Direct Intake */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">
                    Select Existing Client (or enter below)
                  </label>
                  <select
                    value={formCustomerId}
                    onChange={(e) => handleSelectCustomer(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-2 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                  >
                    <option value="">-- Choose Existing Client from CRM --</option>
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.phone})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-zinc-400 font-medium mb-1">
                    Client Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={formCustomerName}
                    onChange={(e) => setFormCustomerName(e.target.value)}
                    placeholder="e.g. Mahnoor Tariq"
                    className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-2 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 font-medium mb-1">
                    Phone / Mobile *
                  </label>
                  <input
                    type="tel"
                    required
                    value={formCustomerPhone}
                    onChange={(e) => setFormCustomerPhone(e.target.value)}
                    placeholder="03001234567"
                    className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-2 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 font-medium mb-1">
                    WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    value={formCustomerWhatsapp}
                    onChange={(e) => setFormCustomerWhatsapp(e.target.value)}
                    placeholder="923001234567"
                    className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-2 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
              </div>

              {/* Dress Title & Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">
                    Custom Dress Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={formDressName}
                    onChange={(e) => setFormDressName(e.target.value)}
                    placeholder="e.g. Zardozi Rose Gold Bridal Lehenga"
                    className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-2 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 font-medium mb-1">Category *</label>
                  <select
                    value={formCategory}
                    onChange={(e) => handleCategoryChange(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-2 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                  >
                    <option value="LEHENGA">LEHENGA (Bridal / Velvet / Silk)</option>
                    <option value="MAXI">MAXI (Reception / Trail / Silk)</option>
                    <option value="SHERWANI">SHERWANI (Groom / Royal Jamawar)</option>
                    <option value="PARTY WEAR">PARTY WEAR (Formal Gowns &amp; Suits)</option>
                    <option value="SHARARA & GHARARA">SHARARA &amp; GHARARA</option>
                  </select>
                </div>
              </div>

              {/* Reference Photographs Uploader / URL */}
              <div className="p-3.5 rounded-xl bg-black/40 border border-zinc-800 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 font-cinzel">
                    Customer Reference Photographs (Phone Gallery / PC or URL)
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C5A85C] text-black font-bold text-[11px] cursor-pointer hover:brightness-110 transition">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload from Phone / PC</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleReferenceFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={imageInputUrl}
                    onChange={(e) => setImageInputUrl(e.target.value)}
                    placeholder="Or paste reference photo URL (https://...)..."
                    className="flex-1 rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-1.5 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleAddImage}
                    className="px-3 py-1.5 rounded-lg bg-zinc-800 text-zinc-200 hover:text-white border border-zinc-700 cursor-pointer"
                  >
                    Add Photo
                  </button>
                </div>

                {/* Previews */}
                <div className="flex gap-2 overflow-x-auto pt-2">
                  {formReferenceImages.map((img, i) => (
                    <div key={i} className="relative w-16 h-16 rounded-lg overflow-hidden border border-zinc-700 shrink-0">
                      <img src={img} alt="Thumb" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(i)}
                        className="absolute top-0 right-0 p-0.5 bg-black/80 text-red-400 hover:text-red-300"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Design Details */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">Fabric &amp; Material</label>
                  <input
                    type="text"
                    value={formFabric}
                    onChange={(e) => setFormFabric(e.target.value)}
                    placeholder="e.g. Pure 80g Raw Silk & French Net"
                    className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-1.5 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">Color Palette</label>
                  <input
                    type="text"
                    value={formColor}
                    onChange={(e) => setFormColor(e.target.value)}
                    placeholder="e.g. Deep Maroon #28 & Champagne"
                    className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-1.5 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">Assigned Artisan</label>
                  <input
                    type="text"
                    value={formArtisan}
                    onChange={(e) => setFormArtisan(e.target.value)}
                    placeholder="e.g. Master Farooq"
                    className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-1.5 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
              </div>

              {/* Category-Specific Measurements Form */}
              <div className="p-3.5 rounded-xl bg-black/40 border border-zinc-800 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel">
                    Custom Measurements ({formCategory})
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-zinc-400">Unit:</span>
                    <button
                      type="button"
                      onClick={() => setMeasurements({ ...measurements, unit: 'inches' })}
                      className={`px-2 py-0.5 rounded text-[10px] ${
                        measurements.unit === 'inches' ? 'bg-[#C5A85C] text-black font-bold' : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      Inches
                    </button>
                    <button
                      type="button"
                      onClick={() => setMeasurements({ ...measurements, unit: 'cm' })}
                      className={`px-2 py-0.5 rounded text-[10px] ${
                        measurements.unit === 'cm' ? 'bg-[#C5A85C] text-black font-bold' : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      CM
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <span className="text-[10px] text-zinc-400 block">Chest</span>
                    <input
                      type="number"
                      value={measurements.chest || ''}
                      onChange={(e) => setMeasurements({ ...measurements, chest: parseFloat(e.target.value) || 0 })}
                      className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-white"
                      placeholder="e.g. 38"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-400 block">Bust</span>
                    <input
                      type="number"
                      value={measurements.bust || ''}
                      onChange={(e) => setMeasurements({ ...measurements, bust: parseFloat(e.target.value) || 0 })}
                      className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-white"
                      placeholder="e.g. 38"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-400 block">Waist</span>
                    <input
                      type="number"
                      value={measurements.waist || ''}
                      onChange={(e) => setMeasurements({ ...measurements, waist: parseFloat(e.target.value) || 0 })}
                      className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-white"
                      placeholder="e.g. 30"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-400 block">Hip</span>
                    <input
                      type="number"
                      value={measurements.hip || ''}
                      onChange={(e) => setMeasurements({ ...measurements, hip: parseFloat(e.target.value) || 0 })}
                      className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-white"
                      placeholder="e.g. 40"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-400 block">Shoulder</span>
                    <input
                      type="number"
                      value={measurements.shoulder || ''}
                      onChange={(e) => setMeasurements({ ...measurements, shoulder: parseFloat(e.target.value) || 0 })}
                      className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-white"
                      placeholder="e.g. 15"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-400 block">Sleeve Length</span>
                    <input
                      type="number"
                      value={measurements.sleeveLength || ''}
                      onChange={(e) => setMeasurements({ ...measurements, sleeveLength: parseFloat(e.target.value) || 0 })}
                      className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-white"
                      placeholder="e.g. 21"
                    />
                  </div>

                  {formCategory === 'LEHENGA' && (
                    <>
                      <div>
                        <span className="text-[10px] text-zinc-400 block">Blouse Length</span>
                        <input
                          type="number"
                          value={measurements.blouseLength || ''}
                          onChange={(e) => setMeasurements({ ...measurements, blouseLength: parseFloat(e.target.value) || 0 })}
                          className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-white"
                          placeholder="e.g. 15"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-zinc-400 block">Lehenga Length</span>
                        <input
                          type="number"
                          value={measurements.lehengaLength || ''}
                          onChange={(e) => setMeasurements({ ...measurements, lehengaLength: parseFloat(e.target.value) || 0 })}
                          className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-white"
                          placeholder="e.g. 43"
                        />
                      </div>
                    </>
                  )}

                  {formCategory === 'MAXI' && (
                    <div>
                      <span className="text-[10px] text-zinc-400 block">Maxi Length</span>
                      <input
                        type="number"
                        value={measurements.maxiLength || ''}
                        onChange={(e) => setMeasurements({ ...measurements, maxiLength: parseFloat(e.target.value) || 0 })}
                        className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-white"
                        placeholder="e.g. 60"
                      />
                    </div>
                  )}

                  {formCategory === 'SHERWANI' && (
                    <>
                      <div>
                        <span className="text-[10px] text-zinc-400 block">Sherwani Length</span>
                        <input
                          type="number"
                          value={measurements.sherwaniLength || ''}
                          onChange={(e) => setMeasurements({ ...measurements, sherwaniLength: parseFloat(e.target.value) || 0 })}
                          className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-white"
                          placeholder="e.g. 44"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-zinc-400 block">Neck / Collar</span>
                        <input
                          type="number"
                          value={measurements.neck || ''}
                          onChange={(e) => setMeasurements({ ...measurements, neck: parseFloat(e.target.value) || 0 })}
                          className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-white"
                          placeholder="e.g. 16.5"
                        />
                      </div>
                      <div>
                        <span className="text-[10px] text-zinc-400 block">Trouser Length</span>
                        <input
                          type="number"
                          value={measurements.trouserLength || ''}
                          onChange={(e) => setMeasurements({ ...measurements, trouserLength: parseFloat(e.target.value) || 0 })}
                          className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1 text-xs text-white"
                          placeholder="e.g. 41"
                        />
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Dynamic Accessories Checklist */}
              <div className="p-3.5 rounded-xl bg-black/40 border border-zinc-800 space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 font-cinzel">
                  Outfit Components &amp; Accessories Checklist
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {accessories.map((acc) => (
                    <label
                      key={acc.id}
                      className="flex items-center gap-2 p-2 rounded bg-zinc-900 border border-zinc-800 text-xs text-zinc-200 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={acc.isIncluded}
                        onChange={() => handleToggleAccessory(acc.id)}
                        className="rounded border-zinc-700 text-[#C5A85C] focus:ring-[#C5A85C]"
                      />
                      <span className="truncate">{acc.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              <AddCustomItem onAdd={handleAddCustomItem} />
              <SchemeWorkerField value={schemeWorker} onChange={setSchemeWorker} />

              {/* Financials & Quotes */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">
                    Est. Workshop Cost (PKR)
                  </label>
                  <input
                    type="number"
                    value={formEstimatedCost}
                    onChange={(e) => setFormEstimatedCost(parseFloat(e.target.value) || 0)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-1.5 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 font-medium mb-1">
                    Agreed Quote Price *
                  </label>
                  <input
                    type="number"
                    required
                    value={formAgreedPrice}
                    onChange={(e) => setFormAgreedPrice(parseFloat(e.target.value) || 0)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-1.5 text-xs text-[#DFCA95] font-bold focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 font-medium mb-1">
                    Advance Paid (PKR)
                  </label>
                  <input
                    type="number"
                    value={formAdvancePaid}
                    onChange={(e) => setFormAdvancePaid(parseFloat(e.target.value) || 0)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-1.5 text-xs text-emerald-400 font-bold focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                {formOrderType === 'rent' && (
                  <div>
                    <label className="block text-zinc-400 font-medium mb-1">
                      Security Deposit (PKR)
                    </label>
                    <input
                      type="number"
                      value={formSecurityDeposit}
                      onChange={(e) => setFormSecurityDeposit(parseFloat(e.target.value) || 0)}
                      className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-1.5 text-xs text-amber-300 focus:border-[#C5A85C] focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {/* Target Delivery & Event Dates */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 font-medium mb-1">
                    Target Delivery Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={formTargetDelivery}
                    onChange={(e) => setFormTargetDelivery(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-1.5 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 font-medium mb-1">
                    Event Date (Wedding / Barat / Reception)
                  </label>
                  <input
                    type="date"
                    value={formEventDate}
                    onChange={(e) => setFormEventDate(e.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-[#17181C] px-3 py-1.5 text-xs text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>
              </div>

              {/* Submit Buttons */}
              <div className="flex justify-end gap-3 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsNewOrderModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold uppercase tracking-wider hover:brightness-110 shadow-lg cursor-pointer"
                >
                  Initialize Bespoke Order
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Printable Job Card Modal for Workshop */}
      {showJobCardPrint && selectedOrder && (
        <JobCardPrintPortal
          selectedOrder={selectedOrder}
          onClose={() => setShowJobCardPrint(false)}
        />
      )}
      {/* Collect Custom Order Balance Modal */}
      {collectOrderTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-[#C5A85C]/40 bg-[#121316] p-6 space-y-4 text-xs text-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h3 className="text-sm font-bold font-cinzel text-[#DFCA95]">
                  Collect Custom Order Balance
                </h3>
                <p className="text-[11px] text-zinc-400">
                  {collectOrderTarget.orderNumber} • {collectOrderTarget.customerName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCollectOrderTarget(null)}
                className="p-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#16171B] border border-zinc-800 flex justify-between items-center">
              <span className="text-zinc-400">Remaining Balance Due:</span>
              <span className="font-mono font-bold text-amber-300 text-sm">
                {formatPKR(collectOrderTarget.remainingBalance)}
              </span>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await collectPayment({
                  targetType: 'custom_order',
                  targetId: collectOrderTarget.id,
                  amount: collectOrderAmount,
                  method: collectOrderMethod,
                  transactionRef: collectOrderRef,
                });
                if (res.success && res.payment) {
                  if (selectedOrder?.id === collectOrderTarget.id) {
                    setSelectedOrder({
                      ...selectedOrder,
                      advancePaid: selectedOrder.advancePaid + res.payment.amount,
                      remainingBalance: Math.max(0, selectedOrder.remainingBalance - res.payment.amount),
                    });
                  }
                  setCollectOrderTarget(null);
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
                  max={collectOrderTarget.remainingBalance}
                  value={collectOrderAmount}
                  onChange={(e) => setCollectOrderAmount(Number(e.target.value))}
                  className="w-full rounded-xl border border-zinc-700 bg-[#17181C] p-2.5 text-emerald-300 font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-400 mb-1">Method</label>
                  <select
                    value={collectOrderMethod}
                    onChange={(e) => setCollectOrderMethod(e.target.value as Payment['method'])}
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181C] p-2.5 text-white"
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
                    value={collectOrderRef}
                    onChange={(e) => setCollectOrderRef(e.target.value)}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-zinc-700 bg-[#17181C] p-2.5 text-white"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCollectOrderTarget(null)}
                  className="px-4 py-2 rounded-xl border border-zinc-700 text-zinc-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold cursor-pointer"
                >
                  Record Balance Payment
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(orderToDelete)}
        title="Delete Custom Dress Order"
        itemName={orderToDelete ? `${orderToDelete.orderNumber} — ${orderToDelete.dressName}` : ''}
        message="Are you sure you want to permanently remove this custom dress order?"
        confirmLabel="Delete Order"
        onCancel={() => setOrderToDelete(null)}
        onConfirm={async () => {
          if (orderToDelete) {
            await deleteCustomOrder(orderToDelete.id);
            if (selectedOrder?.id === orderToDelete.id) {
              setSelectedOrder(null);
            }
            setOrderToDelete(null);
          }
        }}
      />
    </div>
  );
};

interface JobCardPrintPortalProps {
  selectedOrder: CustomDressOrder;
  onClose: () => void;
}

const JobCardPrintPortal: React.FC<JobCardPrintPortalProps> = ({ selectedOrder, onClose }) => {
  const { settings } = useBoutique();
  useEffect(() => {
    document.body.classList.add('invoice-modal-open');
    return () => {
      document.body.classList.remove('invoice-modal-open');
    };
  }, []);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="invoice-print-portal fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md">
      <div className="printable-document relative w-full max-w-2xl bg-white text-black p-8 rounded-xl shadow-2xl font-serif space-y-4">
        <div className="flex justify-between items-start border-b-2 border-black pb-3">
          <div>
            <h1 className="text-xl font-black tracking-wider">{settings.businessName || 'BOUTIQUE RSP'}</h1>
            <p className="text-xs uppercase tracking-widest text-zinc-600">
              Bespoke Bridal Workshop Job Card • Prop: {settings.ownerName || 'RANA ASIM'}
            </p>
          </div>
          <div className="text-right">
            <p className="font-mono font-bold text-sm">{selectedOrder.orderNumber}</p>
            <p className="text-xs text-zinc-600">Delivery: {selectedOrder.targetDeliveryDate}</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 text-xs">
          <div>
            <p><strong>Client:</strong> {selectedOrder.customerName} ({selectedOrder.customerPhone})</p>
            <p><strong>Dress:</strong> {selectedOrder.dressName}</p>
            <p><strong>Category:</strong> {selectedOrder.category}</p>
            <p><strong>Assigned Artisan:</strong> {selectedOrder.assignedArtisan}</p>
          </div>
          <div>
            <p><strong>Fabric:</strong> {selectedOrder.fabricDetails || 'N/A'}</p>
            <p><strong>Color:</strong> {selectedOrder.colorPreferences || 'N/A'}</p>
            <p><strong>Embroidery:</strong> {selectedOrder.embroideryDetails || 'N/A'}</p>
          </div>
        </div>

        <div className="border border-black p-3 rounded">
          <h4 className="font-bold text-xs uppercase mb-2">Tailoring Measurements ({selectedOrder.measurements?.unit || 'inches'})</h4>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {Object.entries(selectedOrder.measurements || {}).map(([k, v]) => {
              if (typeof v === 'number' && v > 0) {
                return (
                  <div key={k} className="border-b border-zinc-200 py-0.5">
                    <span className="capitalize text-zinc-600">{k}:</span> <strong>{v}"</strong>
                  </div>
                );
              }
              return null;
            })}
          </div>
        </div>

        <div className="text-xs">
          <h4 className="font-bold uppercase mb-1">Required Outfit Accessories</h4>
          <p className="text-zinc-700">
            {selectedOrder.accessories?.filter((a) => a.isIncluded).map((a) => a.name).join(', ') || 'Standard accessories'}
          </p>
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-zinc-300 no-print">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 border border-zinc-400 rounded text-xs font-sans cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-1.5 bg-black text-white rounded text-xs font-sans font-bold cursor-pointer"
          >
            Print Job Card
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

