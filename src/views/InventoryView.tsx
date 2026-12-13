import React, { useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { Product, ProductStatus, AvailableFor, DressMeasurements, OutfitAccessory } from '../types';
import { compressImageFile, DRESS_QUICK_FILTERS, matchesDressFilter } from '../lib/imageUtils';
import { uploadImageFileToCloudStorage } from '../lib/storageUtils';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { QRCodeImage } from '../components/QRCodeImage';
import { CloudImage } from '../components/CloudImage';
import { downloadInventoryListPdf } from '../lib/pdfExportUtils';
import { downloadCsvFile, getKarachiDateString, addDaysToDateStr } from '../lib/dateUtils';
import { parseInventoryCsv, type InventoryImportResult } from '../lib/inventoryCsvImport';
import {
  Plus,
  Search,
  Shirt,
  Edit,
  Trash2,
  X,
  Ruler,
  ShoppingBag,
  Upload,
  Tag,
  Printer,
  Check,
  FileText,
  Download,
  Calendar,
} from 'lucide-react';

interface InventoryViewProps {
  onSellClick?: (productId: string) => void;
}

type LabelPresetId = 'qr_only' | 'qr_name' | 'qr_sku' | 'qr_name_sku' | 'full_tag';

interface LabelPrintOptions {
  preset: LabelPresetId;
  showHeader: boolean;
  showItemName: boolean;
  showSerial: boolean;
  showSizeColor: boolean;
  showPrices: boolean;
  showQR: boolean;
  copies: 1 | 2 | 4 | 6;
}

const DEFAULT_LABEL_OPTIONS: LabelPrintOptions = {
  preset: 'full_tag',
  showHeader: true,
  showItemName: true,
  showSerial: true,
  showSizeColor: true,
  showPrices: true,
  showQR: true,
  copies: 1,
};

export const InventoryView: React.FC<InventoryViewProps> = ({ onSellClick }) => {
  const {
    products,
    categories,
    listValues,
    addProduct,
    updateProduct,
    deleteProduct,
    importProducts,
    getCategoryAccessories,
    getAvailableQuantityForDates,
    hasPermission,
    formatPKR,
    currentUser,
    settings,
    language,
    shopId,
    firebaseUser,
    accountStatus,
  } = useBoutique();

  const todayPkt = getKarachiDateString();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [quickFilter, setQuickFilter] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('All');
  const [checkDatesEnabled, setCheckDatesEnabled] = useState(false);
  const [checkStartDate, setCheckStartDate] = useState(todayPkt);
  const [checkReturnDate, setCheckReturnDate] = useState(() => addDaysToDateStr(todayPkt, 3));
  const [onlyAvailableForDates, setOnlyAvailableForDates] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isUploadingImages, setIsUploadingImages] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [viewingMeasurementsProduct, setViewingMeasurementsProduct] = useState<Product | null>(null);
  const [hangTagProduct, setHangTagProduct] = useState<Product | null>(null);
  const [labelOpts, setLabelOpts] = useState<LabelPrintOptions>(DEFAULT_LABEL_OPTIONS);
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);

  // Form state
  const [formData, setFormData] = useState({
    name: '',
    sku: '',
    section: 'BRIDAL',
    category: 'LEHENGA',
    subcategory: 'Velvet Lehenga',
    brand: `${settings.businessName || 'Boutique RSP'} Signature`,
    fabric: '',
    color: '',
    size: 'M',
    designDetails: '',
    description: '',
    purchasePrice: 50000,
    defaultRentalPrice: 18000,
    defaultSellingPrice: 75000,
    availableQuantity: 1,
    condition: 'Pristine / New',
    status: 'available' as ProductStatus,
    availableFor: 'both' as AvailableFor,
    images: [
      'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80',
    ],
    imageUrlInput: '',
    notes: '',
  });

  const [formMeasurements, setFormMeasurements] = useState<DressMeasurements>({
    unit: 'inches',
    chest: 38,
    bust: 38,
    waist: 30,
    shoulder: 14.5,
    sleeveLength: 20,
    lehengaLength: 43,
    waistCircumference: 32,
    hip: 40,
    flare: 180,
    blouseLength: 15,
  });

  const [formAccessories, setFormAccessories] = useState<OutfitAccessory[]>(() =>
    getCategoryAccessories('LEHENGA')
  );

  const isOwner = currentUser.role === 'owner';
  const canSeeFinancials = isOwner || hasPermission('canViewFinancials');
  const isCloudSession = Boolean(firebaseUser && accountStatus === 'active' && shopId);

  const effectiveReturnDate = checkReturnDate >= checkStartDate ? checkReturnDate : checkStartDate;

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      p.name.toLowerCase().includes(q) ||
      (p.sku || '').toLowerCase().includes(q) ||
      p.color.toLowerCase().includes(q) ||
      p.fabric.toLowerCase().includes(q) ||
      p.subcategory.toLowerCase().includes(q);

    const matchesCategory = selectedCategory === 'All' || p.category === selectedCategory;
    const matchesQuick = matchesDressFilter(p, quickFilter);
    const matchesStatus = selectedStatus === 'All' || p.status === selectedStatus;
    const matchesDates =
      !checkDatesEnabled ||
      !onlyAvailableForDates ||
      getAvailableQuantityForDates(p.id, checkStartDate, effectiveReturnDate) > 0;

    return matchesSearch && matchesCategory && matchesQuick && matchesStatus && matchesDates;
  });

  const activeFilterSummary = [
    selectedCategory !== 'All' ? `Category: ${selectedCategory}` : null,
    selectedStatus !== 'All' ? `Status: ${selectedStatus}` : null,
    quickFilter !== 'ALL' ? `Type: ${quickFilter}` : null,
    checkDatesEnabled ? `Available ${checkStartDate} to ${effectiveReturnDate}` : null,
    search.trim() ? `Search: "${search.trim()}"` : null,
  ]
    .filter(Boolean)
    .join(' | ') || 'All Catalog Items';

  const handleExportInventoryPdf = () => {
    downloadInventoryListPdf({
      products: filteredProducts,
      settings,
      filterSummary: activeFilterSummary,
      includeFinancials: canSeeFinancials,
    });
  };

  const [importPreview, setImportPreview] = useState<(InventoryImportResult & { fileName: string; dupCount: number }) | null>(null);
  const [importing, setImporting] = useState(false);
  const [importMsg, setImportMsg] = useState<string | null>(null);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportMsg(null);
    try {
      const result = parseInventoryCsv(await file.text());
      const existing = new Set(products.map((p) => (p.sku || '').trim().toLowerCase()));
      const dupCount = result.items.filter((i) => existing.has((i.sku || '').trim().toLowerCase())).length;
      setImportPreview({ ...result, fileName: file.name, dupCount });
    } catch {
      setImportMsg('Could not read that file. Please choose a .csv inventory file.');
    }
  };

  const confirmImport = async () => {
    if (!importPreview) return;
    setImporting(true);
    try {
      const { added, skipped } = await importProducts(importPreview.items);
      setImportMsg(`Imported ${added} dresses${skipped ? ` (${skipped} already existed and were skipped)` : ''}.`);
      setImportPreview(null);
    } catch {
      setImportMsg('Import failed. Nothing more was added; please try again.');
    } finally {
      setImporting(false);
    }
  };

  const handleExportInventoryCsv = () => {
    const headers = canSeeFinancials
      ? ['SKU', 'Name', 'Category', 'Subcategory', 'Size', 'Color', 'Fabric', 'Qty', 'Purchase Cost', 'Rental Rate', 'Sale Rate', 'Status']
      : ['SKU', 'Name', 'Category', 'Subcategory', 'Size', 'Color', 'Fabric', 'Qty', 'Rental Rate', 'Sale Rate', 'Status'];

    const rows: unknown[][] = [
      [`${settings.businessName || 'BOUTIQUE RSP'} - INVENTORY CATALOG`],
      ['Filter', activeFilterSummary],
      ['Generated Date (PKT)', todayPkt],
      [],
      headers,
      ...filteredProducts.map((p) =>
        canSeeFinancials
          ? [
              getProductSerial(p),
              p.name,
              p.category,
              p.subcategory,
              p.size,
              p.color,
              p.fabric,
              p.availableQuantity,
              p.purchasePrice,
              p.defaultRentalPrice,
              p.defaultSellingPrice,
              p.status,
            ]
          : [
              getProductSerial(p),
              p.name,
              p.category,
              p.subcategory,
              p.size,
              p.color,
              p.fabric,
              p.availableQuantity,
              p.defaultRentalPrice,
              p.defaultSellingPrice,
              p.status,
            ]
      ),
    ];
    const brandSlug = (settings.businessName || 'boutique-rsp').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    downloadCsvFile(`${brandSlug || 'boutique-rsp'}-inventory-${todayPkt}.csv`, rows);
  };

  const handleProductImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setIsUploadingImages(true);
    setImageUploadError(null);
    try {
      const uploaded: string[] = [];
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (isCloudSession && navigator.onLine) {
          try {
            const url = await uploadImageFileToCloudStorage(shopId, 'products', file);
            uploaded.push(url);
            continue;
          } catch {
            // Fall back cleanly to compressed data URL if Storage bucket is offline or not provisioned yet
          }
        }
        const dataUrl = await compressImageFile(file);
        uploaded.push(dataUrl);
      }
      setFormData((prev) => ({
        ...prev,
        images: [...uploaded, ...prev.images],
      }));
    } catch {
      setImageUploadError('Failed to process selected image(s). Please try another photo.');
    } finally {
      setIsUploadingImages(false);
      e.target.value = '';
    }
  };

  const handleOpenAdd = () => {
    setEditingProduct(null);
    setFormData({
      name: '',
      sku: `SB-${Math.floor(1000 + Math.random() * 9000)}`,
      section: 'BRIDAL',
      category: 'LEHENGA',
      subcategory: 'Velvet Lehenga',
      brand: `${settings.businessName || 'Boutique RSP'} Signature`,
      fabric: '',
      color: '',
      size: 'M',
      designDetails: '',
      description: '',
      purchasePrice: 50000,
      defaultRentalPrice: 18000,
      defaultSellingPrice: 75000,
      availableQuantity: 1,
      condition: 'Pristine / New',
      status: 'available',
      availableFor: 'both',
      images: [
        'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=800&q=80',
      ],
      imageUrlInput: '',
      notes: '',
    });
    setFormMeasurements({
      unit: 'inches',
      chest: 38,
      bust: 38,
      waist: 30,
      shoulder: 14.5,
      sleeveLength: 20,
      lehengaLength: 43,
      waistCircumference: 32,
      hip: 40,
      flare: 180,
      blouseLength: 15,
    });
    setFormAccessories(getCategoryAccessories('LEHENGA'));
    setIsModalOpen(true);
  };

  const handleOpenEdit = (p: Product) => {
    setEditingProduct(p);
    setFormData({
      name: p.name,
      sku: p.sku || p.id.toUpperCase(),
      section: p.section || '',
      category: p.category,
      subcategory: p.subcategory,
      brand: p.brand || '',
      fabric: p.fabric,
      color: p.color,
      size: p.size,
      designDetails: p.designDetails || '',
      description: p.description,
      purchasePrice: p.purchasePrice,
      defaultRentalPrice: p.defaultRentalPrice,
      defaultSellingPrice: p.defaultSellingPrice,
      availableQuantity: p.availableQuantity,
      condition: p.condition,
      status: p.status,
      availableFor: p.availableFor,
      images: p.images || [],
      imageUrlInput: '',
      notes: p.notes || '',
    });
    setFormMeasurements(
      p.measurements || {
        unit: 'inches',
        chest: 38,
        waist: 30,
        shoulder: 14.5,
        sleeveLength: 20,
      }
    );
    const catAccs = getCategoryAccessories(p.category);
    const mergedAccs = [...(p.accessories || catAccs)];
    const seen = new Set(mergedAccs.map((a) => a.name.toLowerCase()));
    catAccs.forEach((ca) => {
      if (!seen.has(ca.name.toLowerCase())) mergedAccs.push(ca);
    });
    setFormAccessories(mergedAccs);
    setIsModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name) return;

    const payload = {
      name: formData.name,
      sku: formData.sku.trim() || undefined,
      section: formData.section,
      category: formData.category,
      subcategory: formData.subcategory,
      brand: formData.brand,
      fabric: formData.fabric,
      color: formData.color,
      size: formData.size,
      designDetails: formData.designDetails,
      description: formData.description,
      purchasePrice: Number(formData.purchasePrice),
      defaultRentalPrice: Number(formData.defaultRentalPrice),
      defaultSellingPrice: Number(formData.defaultSellingPrice),
      availableQuantity: Number(formData.availableQuantity),
      condition: formData.condition,
      status: formData.status,
      availableFor: formData.availableFor,
      images: formData.images,
      measurements: formMeasurements,
      accessories: formAccessories,
      notes: formData.notes,
    };

    if (editingProduct) {
      await updateProduct(editingProduct.id, payload);
    } else {
      await addProduct(payload);
    }
    setIsModalOpen(false);
  };

  const handleCategorySelectChange = (cat: string) => {
    setFormData({ ...formData, category: cat });
    setFormAccessories(getCategoryAccessories(cat));
  };

  const applyLabelPreset = (preset: LabelPresetId) => {
    if (preset === 'qr_only') {
      setLabelOpts((prev) => ({
        ...prev,
        preset,
        showHeader: false,
        showItemName: false,
        showSerial: false,
        showSizeColor: false,
        showPrices: false,
        showQR: true,
      }));
    } else if (preset === 'qr_name') {
      setLabelOpts((prev) => ({
        ...prev,
        preset,
        showHeader: false,
        showItemName: true,
        showSerial: false,
        showSizeColor: false,
        showPrices: false,
        showQR: true,
      }));
    } else if (preset === 'qr_sku') {
      setLabelOpts((prev) => ({
        ...prev,
        preset,
        showHeader: false,
        showItemName: false,
        showSerial: true,
        showSizeColor: false,
        showPrices: false,
        showQR: true,
      }));
    } else if (preset === 'qr_name_sku') {
      setLabelOpts((prev) => ({
        ...prev,
        preset,
        showHeader: true,
        showItemName: true,
        showSerial: true,
        showSizeColor: false,
        showPrices: false,
        showQR: true,
      }));
    } else {
      setLabelOpts((prev) => ({
        ...prev,
        preset: 'full_tag',
        showHeader: true,
        showItemName: true,
        showSerial: true,
        showSizeColor: true,
        showPrices: true,
        showQR: true,
      }));
    }
  };

  const currentCategoryObj = categories.find((c) => c.name === formData.category);
  const availableSubcategories = currentCategoryObj?.subcategories || [
    'Velvet Lehenga',
    'Silk Lehenga',
    'Pure Fabric Lehenga',
    'Other Lehenga',
  ];

  const getProductSerial = (p: Product) => (p.sku && p.sku.trim()) || p.id.toUpperCase();

  return (
    <div className="space-y-6">
      {importMsg && (
        <div className="rounded-xl border border-[#C5A85C]/50 bg-[#C5A85C]/10 px-4 py-2.5 text-xs text-[#DFCA95] flex justify-between gap-3">
          <span>{importMsg}</span>
          <button type="button" onClick={() => setImportMsg(null)} className="font-bold cursor-pointer">OK</button>
        </div>
      )}
      {importPreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#C5A85C]/50 bg-[#121317] p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold font-cinzel text-[#DFCA95]">Import preview</h3>
              <p className="text-[11px] text-zinc-400">{importPreview.fileName}</p>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-lg border border-zinc-800 p-2"><p className="text-lg font-bold text-white">{importPreview.items.length}</p><p className="text-zinc-400">dresses in file</p></div>
              <div className="rounded-lg border border-zinc-800 p-2"><p className="text-lg font-bold text-emerald-400">{importPreview.items.length - importPreview.dupCount}</p><p className="text-zinc-400">will be added</p></div>
              <div className="rounded-lg border border-zinc-800 p-2"><p className="text-lg font-bold text-amber-400">{importPreview.dupCount}</p><p className="text-zinc-400">already exist (skipped)</p></div>
            </div>
            {importPreview.lowRentalCount > 0 && (
              <p className="text-[11px] text-amber-300 border border-amber-500/30 bg-amber-500/10 rounded-lg p-2.5">
                {importPreview.lowRentalCount} dresses have a rental price of Rs 1 or less in the file. They will be imported exactly as written, so remember to set their real prices afterwards.
              </p>
            )}
            {importPreview.errors.length > 0 && (
              <ul className="text-[11px] text-red-300 list-disc pl-4">{importPreview.errors.slice(0, 5).map((er) => <li key={er}>{er}</li>)}</ul>
            )}
            <div className="max-h-48 overflow-y-auto rounded-lg border border-zinc-800 text-[11px]">
              {importPreview.items.slice(0, 8).map((i) => (
                <div key={i.sku} className="flex justify-between gap-2 px-3 py-1.5 border-b border-zinc-800/60 text-zinc-300">
                  <span className="truncate">{i.sku} · {i.name}</span>
                  <span className="shrink-0 text-zinc-500">{i.category} · qty {i.availableQuantity}</span>
                </div>
              ))}
              {importPreview.items.length > 8 && <p className="px-3 py-1.5 text-zinc-500">...and {importPreview.items.length - 8} more</p>}
            </div>
            <div className="flex gap-2 justify-end">
              <button type="button" onClick={() => setImportPreview(null)} disabled={importing} className="px-4 py-2 rounded-xl border border-zinc-700 text-xs text-zinc-300 cursor-pointer">Cancel</button>
              <button type="button" onClick={confirmImport} disabled={importing || importPreview.items.length === importPreview.dupCount} className="px-4 py-2 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-xs font-bold text-black cursor-pointer disabled:opacity-50">
                {importing ? 'Importing...' : `Import ${importPreview.items.length - importPreview.dupCount} dresses`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Top Bar with Add Button */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-zinc-800">
        <div>
          <h2 className="text-lg sm:text-xl font-bold font-cinzel text-[#DFCA95]">
            {language === 'ur' ? 'ملبوسات و انونٹری کیٹلاگ' : 'Bridal & Partywear Catalog'}
          </h2>
          <p className="text-xs text-zinc-400">
            Manage Pakistani designer Lehengas, Maxis, Shararas, and Sherwanis with serial SKUs &amp; custom hang-tags.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            onClick={handleExportInventoryCsv}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:text-white hover:border-[#C5A85C] transition cursor-pointer"
            title="Export filtered inventory catalog to Excel CSV"
          >
            <Download className="w-3.5 h-3.5 text-[#C5A85C]" />
            <span>CSV</span>
          </button>

          {isOwner && (
            <label
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:text-white hover:border-[#C5A85C] transition cursor-pointer"
              title="Import dresses from a CSV file"
            >
              <Upload className="w-3.5 h-3.5 text-[#C5A85C]" />
              <span>Import CSV</span>
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={handleImportFile} />
            </label>
          )}

          <button
            type="button"
            onClick={handleExportInventoryPdf}
            className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 rounded-xl border border-[#C5A85C]/50 bg-[#18191D] px-3.5 py-2 text-xs font-bold text-[#DFCA95] hover:bg-[#C5A85C]/15 transition cursor-pointer"
            title="Download filtered inventory catalog as PDF"
          >
            <FileText className="w-3.5 h-3.5 text-[#C5A85C]" />
            <span>Export PDF</span>
          </button>

          <button
            onClick={handleOpenAdd}
            className="w-full sm:w-auto flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] px-4 py-2 text-xs font-bold text-black hover:brightness-110 transition shadow-lg cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Dress</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, SKU #, color, fabric..."
              className="w-full rounded-xl border border-zinc-800 bg-[#16171B] pl-9 pr-3 py-2 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none transition"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="flex-1 sm:flex-none rounded-xl border border-zinc-800 bg-[#16171B] px-3 py-2 text-xs text-zinc-300 focus:border-[#C5A85C] focus:outline-none cursor-pointer"
            >
              <option value="All">All Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="flex-1 sm:flex-none rounded-xl border border-zinc-800 bg-[#16171B] px-3 py-2 text-xs text-zinc-300 focus:border-[#C5A85C] focus:outline-none cursor-pointer"
            >
              <option value="All">All Statuses</option>
              <option value="available">Available</option>
              <option value="rented">Currently Rented</option>
              <option value="maintenance">In Maintenance / Cleaning</option>
              <option value="sold">Sold</option>
            </select>
          </div>
        </div>

        {/* Smart Dress Type Quick Filter Chips + Date Availability Checker Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {DRESS_QUICK_FILTERS.map((flt) => (
              <button
                key={flt.id}
                type="button"
                onClick={() => setQuickFilter(flt.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-medium transition cursor-pointer ${
                  quickFilter === flt.id
                    ? 'bg-[#C5A85C] text-black font-bold shadow-sm'
                    : 'bg-[#16171B] border border-zinc-800 text-zinc-400 hover:text-white'
                }`}
              >
                {language === 'ur' ? flt.urLabel : flt.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCheckDatesEnabled(!checkDatesEnabled)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
              checkDatesEnabled
                ? 'bg-emerald-500/20 border border-emerald-500/50 text-emerald-300'
                : 'bg-[#16171B] border border-zinc-800 text-zinc-300 hover:border-[#C5A85C]/60'
            }`}
          >
            <Calendar className="w-3.5 h-3.5 text-[#C5A85C]" />
            <span>{checkDatesEnabled ? 'Date Check Active' : 'Check Dates Availability'}</span>
          </button>
        </div>

        {checkDatesEnabled && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/15 p-3 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-bold text-emerald-300 font-cinzel uppercase text-[11px]">
                Phone Inquiry Date Check:
              </span>
              <label className="flex items-center gap-1.5 text-zinc-300">
                <span className="text-[11px] text-zinc-400">From</span>
                <input
                  type="date"
                  value={checkStartDate}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCheckStartDate(next);
                    if (checkReturnDate < next) setCheckReturnDate(next);
                  }}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs text-white focus:border-emerald-400 focus:outline-none"
                />
              </label>
              <label className="flex items-center gap-1.5 text-zinc-300">
                <span className="text-[11px] text-zinc-400">Return</span>
                <input
                  type="date"
                  value={effectiveReturnDate}
                  min={checkStartDate}
                  onChange={(e) => setCheckReturnDate(e.target.value)}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs text-white focus:border-emerald-400 focus:outline-none"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-1.5 text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyAvailableForDates}
                  onChange={(e) => setOnlyAvailableForDates(e.target.checked)}
                  className="rounded border-zinc-600 bg-zinc-900 text-emerald-500"
                />
                <span>Hide booked dresses ({filteredProducts.length} shown)</span>
              </label>
              <button
                type="button"
                onClick={() => setCheckDatesEnabled(false)}
                className="text-[11px] text-zinc-400 hover:text-white underline cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Products Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredProducts.map((p) => {
          const profit =
            p.totalRentalRevenue + p.totalSalesRevenue - (p.purchasePrice + p.maintenanceCosts);
          return (
            <div
              key={p.id}
              className="rounded-2xl border border-zinc-800/90 bg-[#141518] overflow-hidden hover:border-[#C5A85C]/40 transition shadow-lg flex flex-col justify-between group"
            >
              <div>
                {/* Image & Status Tag */}
                <div className="relative aspect-[4/3] bg-zinc-950 overflow-hidden">
                  <CloudImage
                    src={p.images[0]}
                    alt={p.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                  />
                  <div className="absolute top-2 left-2 flex flex-wrap gap-1">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase backdrop-blur-md ${
                        p.status === 'available'
                          ? 'bg-emerald-600/90 text-white'
                          : p.status === 'rented'
                          ? 'bg-amber-600/90 text-white'
                          : p.status === 'maintenance'
                          ? 'bg-sky-600/90 text-white'
                          : 'bg-zinc-700 text-zinc-300'
                      }`}
                    >
                      {p.status}
                    </span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-black/70 text-[#DFCA95] border border-zinc-800">
                      {p.size}
                    </span>
                  </div>

                  <div className="absolute top-2 right-2">
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-black/70 text-zinc-300 border border-zinc-800">
                      Qty: {p.availableQuantity}
                    </span>
                  </div>

                  {p.sku && (
                    <div className="absolute bottom-2 left-2">
                      <span className="px-2 py-0.5 rounded bg-black/75 border border-zinc-700 text-[10px] font-mono text-[#DFCA95]">
                        {p.sku}
                      </span>
                    </div>
                  )}

                  {checkDatesEnabled && (() => {
                    const freeQty = getAvailableQuantityForDates(p.id, checkStartDate, effectiveReturnDate);
                    return (
                      <div className="absolute bottom-2 right-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold backdrop-blur-md ${
                            freeQty > 0
                              ? 'bg-emerald-600/90 text-white'
                              : 'bg-rose-600/90 text-white'
                          }`}
                        >
                          {freeQty > 0 ? `${freeQty} Free on Dates` : 'Booked on Dates'}
                        </span>
                      </div>
                    );
                  })()}
                </div>

                {/* Details */}
                <div className="p-4 space-y-3">
                  <div>
                    <span className="text-[10px] uppercase font-bold tracking-wider text-[#C5A85C] font-cinzel">
                      {p.category} • {p.subcategory}
                    </span>
                    <h3 className="text-sm font-bold text-[#F3EFE6] mt-0.5 line-clamp-1 group-hover:text-[#DFCA95] transition">
                      {p.name}
                    </h3>
                    <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2">{p.description}</p>
                  </div>

                  {/* Attributes badge row */}
                  <div className="flex flex-wrap gap-1.5 text-[10px] text-zinc-400">
                    <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800">
                      {p.fabric || 'Pure Fabric'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800">
                      {p.color}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-zinc-900 border border-zinc-800 uppercase">
                      {p.availableFor === 'both'
                        ? 'Rent / Buy'
                        : p.availableFor === 'rental_only'
                        ? 'Rental Only'
                        : 'Sale Only'}
                    </span>
                  </div>

                  {/* Pricing Box */}
                  <div className="p-2.5 rounded-xl bg-[#18191D] border border-zinc-800/80 grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] text-zinc-400 block">Default Rental:</span>
                      <span className="font-bold text-[#DFCA95] text-sm">
                        {formatPKR(p.defaultRentalPrice)}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-zinc-400 block">Selling Price:</span>
                      <span className="font-semibold text-zinc-200">
                        {formatPKR(p.defaultSellingPrice)}
                      </span>
                    </div>

                    {isOwner && (
                      <div className="col-span-2 pt-1.5 border-t border-zinc-800/80 flex flex-wrap justify-between items-center gap-1 text-[10px]">
                        <span className="text-zinc-500">
                          Cost: <strong className="text-zinc-400">{formatPKR(p.purchasePrice)}</strong>
                        </span>
                        <span
                          className={`font-semibold ${
                            profit >= 0 ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {profit >= 0
                            ? `Profit: +${formatPKR(profit)}`
                            : `Net: ${formatPKR(profit)}`}{' '}
                          ({p.rentalCount} rentals)
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Action Buttons & Measurements trigger */}
              <div className="px-4 pb-4 pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/60 text-xs">
                <button
                  onClick={() => setViewingMeasurementsProduct(p)}
                  className="flex items-center gap-1 text-[11px] font-medium text-[#C5A85C] hover:text-[#DFCA95] transition cursor-pointer"
                >
                  <Ruler className="w-3.5 h-3.5" />
                  <span>Size &amp; Specs</span>
                </button>

                <div className="flex items-center gap-1.5">
                  {onSellClick && p.availableFor !== 'rental_only' && (p.availableQuantity ?? 0) > 0 && (
                    <button
                      onClick={() => onSellClick(p.id)}
                      className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#C5A85C]/15 border border-[#C5A85C]/40 text-[#DFCA95] text-[11px] font-bold hover:bg-[#C5A85C]/25 transition cursor-pointer"
                      title="Sell this dress at counter"
                    >
                      <ShoppingBag className="w-3 h-3 text-[#C5A85C]" />
                      <span>Sell</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setLabelOpts(DEFAULT_LABEL_OPTIONS);
                      setHangTagProduct(p);
                    }}
                    className="p-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-[#DFCA95] hover:border-[#C5A85C] transition cursor-pointer"
                    title="Print Custom Item Label / QR Tag"
                  >
                    <Tag className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => handleOpenEdit(p)}
                    className="p-1.5 rounded-lg border border-zinc-700 bg-zinc-900 text-zinc-300 hover:text-white hover:border-[#C5A85C] transition cursor-pointer"
                    title="Edit dress specs"
                  >
                    <Edit className="w-3.5 h-3.5" />
                  </button>
                  {isOwner && (
                    <button
                      type="button"
                      onClick={() => setProductToDelete(p)}
                      className="p-1.5 rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-rose-400 hover:border-rose-500 transition cursor-pointer"
                      title="Remove product"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {filteredProducts.length === 0 && (
        <div className="rounded-2xl border border-zinc-800 bg-[#141518] p-12 text-center text-zinc-400">
          <Shirt className="w-10 h-10 mx-auto text-zinc-600 mb-2" />
          <p className="text-sm">No dress matching your search or filters.</p>
        </div>
      )}

      {/* View Measurements Modal */}
      {viewingMeasurementsProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[#C5A85C]/40 bg-[#121316] p-5 sm:p-6 shadow-2xl space-y-4 text-xs text-[#EDE8DF] max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-zinc-800 pb-3">
              <div>
                <span className="text-[10px] uppercase font-bold text-[#C5A85C] font-cinzel">
                  {viewingMeasurementsProduct.category} • {viewingMeasurementsProduct.size}
                </span>
                <h3 className="text-base font-bold font-cinzel text-white">
                  {viewingMeasurementsProduct.name}
                </h3>
              </div>
              <button
                onClick={() => setViewingMeasurementsProduct(null)}
                className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-3">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 font-cinzel">
                Tailored Measurements ({viewingMeasurementsProduct.measurements?.unit || 'inches'})
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                  <span className="text-[10px] text-zinc-500 block">Chest</span>
                  <span className="font-bold text-white">
                    {viewingMeasurementsProduct.measurements?.chest || 38}&quot;
                  </span>
                </div>
                <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                  <span className="text-[10px] text-zinc-500 block">Waist</span>
                  <span className="font-bold text-white">
                    {viewingMeasurementsProduct.measurements?.waist || 30}&quot;
                  </span>
                </div>
                <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                  <span className="text-[10px] text-zinc-500 block">Shoulder</span>
                  <span className="font-bold text-white">
                    {viewingMeasurementsProduct.measurements?.shoulder || 14.5}&quot;
                  </span>
                </div>
                <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                  <span className="text-[10px] text-zinc-500 block">Sleeve</span>
                  <span className="font-bold text-white">
                    {viewingMeasurementsProduct.measurements?.sleeveLength || 20}&quot;
                  </span>
                </div>
                {viewingMeasurementsProduct.measurements?.lehengaLength && (
                  <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                    <span className="text-[10px] text-zinc-500 block">Lehenga L.</span>
                    <span className="font-bold text-white">
                      {viewingMeasurementsProduct.measurements.lehengaLength}&quot;
                    </span>
                  </div>
                )}
                {viewingMeasurementsProduct.measurements?.blouseLength && (
                  <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                    <span className="text-[10px] text-zinc-500 block">Blouse L.</span>
                    <span className="font-bold text-white">
                      {viewingMeasurementsProduct.measurements.blouseLength}&quot;
                    </span>
                  </div>
                )}
                {viewingMeasurementsProduct.measurements?.maxiLength && (
                  <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                    <span className="text-[10px] text-zinc-500 block">Maxi L.</span>
                    <span className="font-bold text-white">
                      {viewingMeasurementsProduct.measurements.maxiLength}&quot;
                    </span>
                  </div>
                )}
                {viewingMeasurementsProduct.measurements?.flare && (
                  <div className="p-2 rounded bg-zinc-900 border border-zinc-800 text-center">
                    <span className="text-[10px] text-zinc-500 block">Flare</span>
                    <span className="font-bold text-white">
                      {viewingMeasurementsProduct.measurements.flare}&quot;
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 font-cinzel">
                Included Outfit Components &amp; Accessories
              </h4>
              <div className="flex flex-wrap gap-1.5">
                {(
                  viewingMeasurementsProduct.accessories ||
                  getCategoryAccessories(viewingMeasurementsProduct.category)
                ).map((acc) => (
                  <span
                    key={acc.id}
                    className="px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300"
                  >
                    ✓ {acc.name}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex justify-end pt-2 border-t border-zinc-800">
              <button
                onClick={() => setViewingMeasurementsProduct(null)}
                className="px-4 py-1.5 rounded-lg bg-zinc-800 text-white cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-2xl border border-[#C5A85C]/40 bg-[#121316] p-4 sm:p-6 shadow-2xl space-y-5 my-auto max-h-[90vh] overflow-y-auto text-[#EDE8DF]">
            <div className="flex items-center justify-between pb-3 border-b border-zinc-800">
              <h3 className="text-base font-bold font-cinzel text-white">
                {editingProduct ? 'Edit Dress Details' : 'Add New Designer Dress'}
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-zinc-400 mb-1 font-bold">Dress Title / Model Name *</label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Sultana Velvet Bridal Lehenga (Maroon & Gold)"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Serial Number / SKU Tag</label>
                  <input
                    type="text"
                    value={formData.sku}
                    onChange={(e) => setFormData({ ...formData, sku: e.target.value })}
                    placeholder="e.g. SB-LEH-1042"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-[#DFCA95] font-mono focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Section</label>
                  <input
                    type="text"
                    list="lv-sections"
                    value={formData.section}
                    onChange={(e) => setFormData({ ...formData, section: e.target.value })}
                    placeholder="e.g. BRIDAL, MEHNDI ARTICLES"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                  <datalist id="lv-sections">
                    {listValues
                      .filter((v) => v.listType === 'section')
                      .map((v) => (
                        <option key={v.id} value={v.value} />
                      ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Brand / Designer</label>
                  <input
                    type="text"
                    list="lv-brands"
                    value={formData.brand}
                    onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
                    placeholder="e.g. Boutique RSP Signature"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                  <datalist id="lv-brands">
                    {listValues
                      .filter((v) => v.listType === 'brand')
                      .map((v) => (
                        <option key={v.id} value={v.value} />
                      ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Main Category</label>
                  <select
                    value={formData.category}
                    onChange={(e) => handleCategorySelectChange(e.target.value)}
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Subcategory</label>
                  <input
                    type="text"
                    list="lv-subcategories"
                    value={formData.subcategory}
                    onChange={(e) => setFormData({ ...formData, subcategory: e.target.value })}
                    placeholder="Select or type subcategory"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                  <datalist id="lv-subcategories">
                    {Array.from(
                      new Set([
                        ...availableSubcategories,
                        ...listValues.filter((v) => v.listType === 'subcategory').map((v) => v.value),
                      ])
                    ).map((sub, idx) => (
                      <option key={idx} value={sub} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Fabric</label>
                  <input
                    type="text"
                    value={formData.fabric}
                    onChange={(e) => setFormData({ ...formData, fabric: e.target.value })}
                    placeholder="e.g. Micro Velvet 9000 & Organza"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Color</label>
                  <input
                    type="text"
                    list="lv-colors"
                    value={formData.color}
                    onChange={(e) => setFormData({ ...formData, color: e.target.value })}
                    placeholder="e.g. Deep Maroon & Antique Gold"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                  <datalist id="lv-colors">
                    {listValues
                      .filter((v) => v.listType === 'color')
                      .map((v) => (
                        <option key={v.id} value={v.value} />
                      ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Standard Size</label>
                  <input
                    type="text"
                    list="lv-sizes"
                    value={formData.size}
                    onChange={(e) => setFormData({ ...formData, size: e.target.value })}
                    placeholder="e.g. M (Adjustable 36-38)"
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                  <datalist id="lv-sizes">
                    {listValues
                      .filter((v) => v.listType === 'size')
                      .map((v) => (
                        <option key={v.id} value={v.value} />
                      ))}
                  </datalist>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Available Quantity</label>
                  <input
                    type="number"
                    min="1"
                    value={formData.availableQuantity}
                    onChange={(e) =>
                      setFormData({ ...formData, availableQuantity: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">
                    Default Rental Price (PKR) *
                  </label>
                  <input
                    type="number"
                    required
                    value={formData.defaultRentalPrice}
                    onChange={(e) =>
                      setFormData({ ...formData, defaultRentalPrice: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-amber-300 font-bold focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">
                    Default Selling Price (PKR)
                  </label>
                  <input
                    type="number"
                    value={formData.defaultSellingPrice}
                    onChange={(e) =>
                      setFormData({ ...formData, defaultSellingPrice: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">
                    Purchase / Manufacturing Cost (PKR)
                  </label>
                  <input
                    type="number"
                    value={formData.purchasePrice}
                    onChange={(e) =>
                      setFormData({ ...formData, purchasePrice: Number(e.target.value) })
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  />
                  <span className="text-[10px] text-zinc-500">
                    Internal only - never shown on client invoices
                  </span>
                </div>

                <div>
                  <label className="block text-zinc-400 mb-1 font-bold">Available For</label>
                  <select
                    value={formData.availableFor}
                    onChange={(e) =>
                      setFormData({ ...formData, availableFor: e.target.value as AvailableFor })
                    }
                    className="w-full rounded-xl border border-zinc-700 bg-zinc-900 p-2.5 text-white focus:border-[#C5A85C] focus:outline-none"
                  >
                    <option value="both">Both Rental and Sale</option>
                    <option value="rental_only">Rental Only</option>
                    <option value="sale_only">Sale Only</option>
                  </select>
                </div>
              </div>

              {/* Measurements */}
              <div className="p-3.5 rounded-xl bg-black/40 border border-zinc-800 space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel">
                  Exact Tailoring Measurements (Inches)
                </label>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <div>
                    <span className="text-[10px] text-zinc-400 block">Chest</span>
                    <input
                      type="number"
                      value={formMeasurements.chest || ''}
                      onChange={(e) =>
                        setFormMeasurements({
                          ...formMeasurements,
                          chest: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1.5 text-xs text-white"
                      placeholder="e.g. 38"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-400 block">Waist</span>
                    <input
                      type="number"
                      value={formMeasurements.waist || ''}
                      onChange={(e) =>
                        setFormMeasurements({
                          ...formMeasurements,
                          waist: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1.5 text-xs text-white"
                      placeholder="e.g. 30"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-400 block">Shoulder</span>
                    <input
                      type="number"
                      value={formMeasurements.shoulder || ''}
                      onChange={(e) =>
                        setFormMeasurements({
                          ...formMeasurements,
                          shoulder: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1.5 text-xs text-white"
                      placeholder="e.g. 14.5"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-400 block">Sleeve Length</span>
                    <input
                      type="number"
                      value={formMeasurements.sleeveLength || ''}
                      onChange={(e) =>
                        setFormMeasurements({
                          ...formMeasurements,
                          sleeveLength: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1.5 text-xs text-white"
                      placeholder="e.g. 20"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-400 block">Length (Lehenga/Maxi)</span>
                    <input
                      type="number"
                      value={formMeasurements.lehengaLength || formMeasurements.maxiLength || ''}
                      onChange={(e) =>
                        setFormMeasurements({
                          ...formMeasurements,
                          lehengaLength: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1.5 text-xs text-white"
                      placeholder="e.g. 43"
                    />
                  </div>
                  <div>
                    <span className="text-[10px] text-zinc-400 block">Flare (Circumference)</span>
                    <input
                      type="number"
                      value={formMeasurements.flare || ''}
                      onChange={(e) =>
                        setFormMeasurements({
                          ...formMeasurements,
                          flare: parseFloat(e.target.value) || 0,
                        })
                      }
                      className="w-full rounded bg-zinc-900 border border-zinc-800 px-2 py-1.5 text-xs text-white"
                      placeholder="e.g. 180"
                    />
                  </div>
                </div>
              </div>

              {/* Accessories Checklist */}
              <div className="p-3.5 rounded-xl bg-black/40 border border-zinc-800 space-y-2">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-zinc-400 font-cinzel">
                  Included Accessories &amp; Components for {formData.category}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {formAccessories.map((acc) => (
                    <label
                      key={acc.id}
                      className="flex items-center gap-2 p-1.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-200 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={acc.isIncluded}
                        onChange={() => {
                          setFormAccessories(
                            formAccessories.map((a) =>
                              a.id === acc.id ? { ...a, isIncluded: !a.isIncluded } : a
                            )
                          );
                        }}
                        className="rounded border-zinc-700 text-[#C5A85C] focus:ring-[#C5A85C]"
                      />
                      <span className="truncate">{acc.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Product Images */}
              <div className="p-3.5 rounded-xl bg-black/40 border border-zinc-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#DFCA95] font-cinzel">
                    Product Photos (Cloud Storage Upload / URL)
                  </label>
                  <label className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold text-xs cursor-pointer hover:brightness-110 transition">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{isUploadingImages ? 'Uploading...' : 'Upload from Phone / PC'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      onChange={handleProductImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {imageUploadError && (
                  <p className="text-[11px] text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
                    {imageUploadError}
                  </p>
                )}

                <div className="flex gap-2">
                  <input
                    type="url"
                    value={formData.imageUrlInput}
                    onChange={(e) => setFormData({ ...formData, imageUrlInput: e.target.value })}
                    placeholder="Or paste image URL (https://...)"
                    className="flex-1 rounded-xl border border-zinc-700 bg-zinc-900 p-2 text-white focus:border-[#C5A85C] focus:outline-none min-w-0"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (formData.imageUrlInput.trim()) {
                        setFormData({
                          ...formData,
                          images: [formData.imageUrlInput.trim(), ...formData.images],
                          imageUrlInput: '',
                        });
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-zinc-800 text-zinc-200 hover:bg-zinc-700 cursor-pointer shrink-0"
                  >
                    Add URL
                  </button>
                </div>

                {formData.images.length > 0 && (
                  <div className="flex flex-wrap gap-2.5 pt-1">
                    {formData.images.map((imgUrl, idx) => (
                      <div
                        key={idx}
                        className="relative w-20 h-24 rounded-xl overflow-hidden border border-zinc-700 bg-zinc-900 group"
                      >
                        <CloudImage
                          src={imgUrl}
                          alt={`Dress ${idx + 1}`}
                          className="w-full h-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-[#C5A85C] text-black text-[9px] font-bold uppercase">
                            Main
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setFormData({
                              ...formData,
                              images: formData.images.filter((_, i) => i !== idx),
                            })
                          }
                          className="absolute top-1 right-1 p-0.5 rounded-full bg-black/80 text-rose-400 hover:text-rose-300 cursor-pointer"
                          title="Remove photo"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-zinc-700 bg-zinc-800 text-zinc-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black font-bold hover:brightness-110 cursor-pointer"
                >
                  {editingProduct ? 'Save Changes' : 'Create Dress'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Customizable Printable Garment Hang-Tag & Item Label Modal */}
      {hangTagProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-4 overflow-y-auto invoice-print-portal">
          <div className="w-full max-w-2xl rounded-2xl border-2 border-[#C5A85C] bg-[#0B0B0D] p-4 sm:p-6 shadow-2xl space-y-5 my-auto max-h-[92vh] overflow-y-auto printable-document print:border-none print:max-h-none print:overflow-visible print:bg-white print:text-black">
            {/* Print Options Controls (Hidden during actual print) */}
            <div className="space-y-3 border-b border-zinc-800 pb-4 no-print">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm sm:text-base font-bold font-cinzel text-[#DFCA95]">
                    Custom Item Label &amp; QR Hang-Tag Studio
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Choose a label preset or toggle exact fields before printing.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHangTagProduct(null)}
                  className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Quick Format Presets */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'qr_only', label: 'QR Only' },
                    { id: 'qr_name', label: 'QR + Item Name' },
                    { id: 'qr_sku', label: 'QR + Serial #' },
                    { id: 'qr_name_sku', label: 'QR + Name + Serial #' },
                    { id: 'full_tag', label: 'Full Hang-Tag' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyLabelPreset(preset.id)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                      labelOpts.preset === preset.id
                        ? 'bg-[#C5A85C] text-black'
                        : 'bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Field Toggles + Copy Count */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                {[
                  { key: 'showHeader', label: 'Boutique Header' },
                  { key: 'showItemName', label: 'Item Name' },
                  { key: 'showSerial', label: 'Serial Number / SKU' },
                  { key: 'showSizeColor', label: 'Size & Color' },
                  { key: 'showPrices', label: 'Rental & Sale Price' },
                  { key: 'showQR', label: 'Scannable QR Code' },
                ].map((opt) => {
                  const k = opt.key as keyof Pick<
                    LabelPrintOptions,
                    'showHeader' | 'showItemName' | 'showSerial' | 'showSizeColor' | 'showPrices' | 'showQR'
                  >;
                  const active = labelOpts[k];
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setLabelOpts((prev) => ({ ...prev, [k]: !prev[k] }))}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] text-left cursor-pointer ${
                        active
                          ? 'border-[#C5A85C]/60 bg-[#C5A85C]/10 text-[#DFCA95]'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-400'
                      }`}
                    >
                      <Check className={`w-3 h-3 shrink-0 ${active ? 'opacity-100' : 'opacity-20'}`} />
                      <span className="truncate">{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1.5 text-xs">
                  <span className="text-zinc-400">Labels per sheet:</span>
                  {([1, 2, 4, 6] as const).map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() => setLabelOpts((prev) => ({ ...prev, copies: cnt }))}
                      className={`px-2.5 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                        labelOpts.copies === cnt
                          ? 'border-[#C5A85C] bg-[#C5A85C] text-black'
                          : 'border-zinc-800 bg-zinc-900 text-zinc-300'
                      }`}
                    >
                      {cnt}×
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#C5A85C] to-[#9E823E] text-black text-xs font-bold cursor-pointer hover:brightness-110"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print {labelOpts.copies} Label{labelOpts.copies > 1 ? 's' : ''}</span>
                </button>
              </div>
            </div>

            {/* Live Printable Label Grid */}
            <div
              className={`grid gap-3 ${
                labelOpts.copies === 1
                  ? 'grid-cols-1 max-w-xs mx-auto'
                  : 'grid-cols-1 sm:grid-cols-2 print:grid-cols-2'
              }`}
            >
              {Array.from({ length: labelOpts.copies }).map((_, copyIdx) => (
                <div
                  key={copyIdx}
                  className="border border-[#C5A85C]/50 print:border-black rounded-xl p-4 space-y-2.5 text-center bg-[#121317] print:bg-white break-inside-avoid"
                >
                  <div className="w-2.5 h-2.5 rounded-full border border-[#C5A85C] print:border-black mx-auto" />

                  {labelOpts.showHeader && (
                    <div>
                      <h3 className="text-sm font-black font-cinzel tracking-widest text-[#DFCA95] print:text-black">
                        {settings.businessName || 'BOUTIQUE RSP'}
                      </h3>
                      <p className="text-[9px] uppercase tracking-widest text-zinc-400 print:text-zinc-600 font-cinzel">
                        Couture Tag • {settings.ownerName || 'RANA ASIM'}
                      </p>
                    </div>
                  )}

                  {(labelOpts.showItemName || labelOpts.showSizeColor) && (
                    <div className="border-t border-b border-zinc-800 print:border-zinc-300 py-2 space-y-1">
                      {labelOpts.showItemName && (
                        <>
                          <p className="text-[9px] uppercase font-bold text-[#C5A85C] print:text-zinc-700 font-cinzel">
                            {hangTagProduct.category} • {hangTagProduct.subcategory}
                          </p>
                          <p className="text-xs font-bold text-white print:text-black font-cinzel">
                            {hangTagProduct.name}
                          </p>
                        </>
                      )}
                      {labelOpts.showSizeColor && (
                        <p className="text-[11px] text-zinc-400 print:text-zinc-700">
                          Size: <strong>{hangTagProduct.size}</strong> • Color:{' '}
                          <strong>{hangTagProduct.color || 'Signature'}</strong>
                        </p>
                      )}
                    </div>
                  )}

                  {labelOpts.showPrices && (
                    <div className="grid grid-cols-2 gap-1.5 text-xs">
                      {hangTagProduct.availableFor !== 'sale_only' && (
                        <div className="p-1.5 rounded-lg bg-[#16171B] print:bg-zinc-100">
                          <span className="text-[9px] uppercase text-zinc-400 print:text-zinc-600 block">
                            Rental
                          </span>
                          <span className="font-bold text-[#DFCA95] print:text-black">
                            {formatPKR(hangTagProduct.defaultRentalPrice)}
                          </span>
                        </div>
                      )}
                      {hangTagProduct.availableFor !== 'rental_only' && (
                        <div className="p-1.5 rounded-lg bg-[#16171B] print:bg-zinc-100">
                          <span className="text-[9px] uppercase text-zinc-400 print:text-zinc-600 block">
                            Purchase
                          </span>
                          <span className="font-bold text-white print:text-black">
                            {formatPKR(hangTagProduct.defaultSellingPrice)}
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {(labelOpts.showQR || labelOpts.showSerial) && (
                    <div className="flex flex-col items-center pt-1">
                      {labelOpts.showQR && (
                        <QRCodeImage
                          value={`${settings.businessName || 'BOUTIQUE RSP'} | ${getProductSerial(hangTagProduct)} | ${hangTagProduct.name} | Rent: ${hangTagProduct.defaultRentalPrice}`}
                          size={labelOpts.preset === 'qr_only' ? 110 : 80}
                        />
                      )}
                      {labelOpts.showSerial && (
                        <span className="text-[11px] font-mono font-bold text-zinc-300 print:text-black mt-1">
                          S/N: {getProductSerial(hangTagProduct)}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(productToDelete)}
        title="Remove Dress from Catalog"
        itemName={productToDelete?.name}
        message="Are you sure you want to permanently remove this dress from your boutique inventory?"
        confirmLabel="Remove Dress"
        onCancel={() => setProductToDelete(null)}
        onConfirm={async () => {
          if (productToDelete) {
            await deleteProduct(productToDelete.id);
            setProductToDelete(null);
          }
        }}
      />
    </div>
  );
};
