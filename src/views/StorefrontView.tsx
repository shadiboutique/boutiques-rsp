import React, { useState, useEffect, useMemo } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, DEFAULT_SHOP_ID } from '../lib/firebase';
import { useBoutique } from '../context/BoutiqueContext';
import { Category, Product, Showcase3DConfig } from '../types';
import { DRESS_QUICK_FILTERS, matchesDressFilter } from '../lib/imageUtils';
import { CloudImage } from '../components/CloudImage';
import { CoutureAtelierCanvas } from '../components/CoutureAtelierCanvas';
import { Couture3DModal } from '../components/Couture3DModal';
import {
  Crown,
  Search,
  MessageCircle,
  Phone,
  MapPin,
  ArrowLeft,
  X,
  CheckCircle2,
  Sparkles,
  Tag,
  Instagram,
  Facebook,
  Box,
} from 'lucide-react';

interface StorefrontViewProps {
  shopIdParam?: string;
  onExitPreview?: () => void;
  isPublicStandalone?: boolean;
}

interface PublicCatalogData {
  shopId: string;
  enabled: boolean;
  businessName: string;
  ownerName?: string;
  tagline?: string;
  logoUrl?: string;
  phone?: string;
  whatsapp?: string;
  address?: string;
  currency?: string;
  rentalTerms?: string;
  socialLinks?: {
    instagram?: string;
    facebook?: string;
    googleMaps?: string;
  };
  websiteConfig?: {
    enabled?: boolean;
    headline?: string;
    subheadline?: string;
    heroBannerUrl?: string;
    announcement?: string;
    showPrices?: boolean;
    showAvailabilityBadge?: boolean;
    whatsappOrderPrefix?: string;
    lastPublishedAt?: string;
  };
  showcase3D?: Showcase3DConfig;
  categories?: Category[];
  products: Product[];
  updatedAt?: string;
}

export const StorefrontView: React.FC<StorefrontViewProps> = ({
  shopIdParam,
  onExitPreview,
  isPublicStandalone = false,
}) => {
  const { products: localProducts, categories: localCategories, settings, generateWhatsAppLink, formatPKR, shopId } = useBoutique();
  const targetShopId = shopIdParam || shopId || DEFAULT_SHOP_ID;

  const [catalog, setCatalog] = useState<PublicCatalogData | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [dressFilter, setDressFilter] = useState('ALL');
  const [modeFilter, setModeFilter] = useState<'all' | 'rental' | 'sale'>('all');
  const [selectedDress, setSelectedDress] = useState<Product | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [show3DShowcase, setShow3DShowcase] = useState(false);
  const [heroCycleIdx, setHeroCycleIdx] = useState(0);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, `public_catalog/${targetShopId}`),
      (snap) => {
        if (snap.exists()) {
          setCatalog(snap.data() as PublicCatalogData);
        } else {
          setCatalog(null);
        }
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return () => unsub();
  }, [targetShopId]);

  const effectiveCatalog: PublicCatalogData = useMemo(() => {
    if (catalog) return catalog;
    return {
      shopId: targetShopId,
      enabled: settings.websiteConfig?.enabled ?? true,
      businessName: settings.businessName || 'BOUTIQUE RSP',
      ownerName: settings.ownerName || 'RANA ASIM',
      tagline: settings.tagline || 'Royal Pakistani Bridal Couture',
      logoUrl: settings.logoUrl,
      phone: settings.phone,
      whatsapp: settings.whatsapp,
      address: settings.address,
      currency: settings.currency || 'PKR',
      rentalTerms: settings.rentalTerms,
      socialLinks: settings.socialLinks,
      websiteConfig: settings.websiteConfig,
      showcase3D: settings.showcase3D,
      categories: localCategories,
      products: localProducts,
    };
  }, [catalog, targetShopId, settings, localCategories, localProducts]);

  // Dynamically sync website browser tab title & OG metadata with store/shop name
  useEffect(() => {
    const shopTitle = (effectiveCatalog.businessName || '').trim() || 'BOUTIQUE RSP';
    const fullTitle = `${shopTitle} – ${effectiveCatalog.tagline || 'Online Bridal Couture Showroom'}`;
    document.title = fullTitle;
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', fullTitle);
  }, [effectiveCatalog.businessName, effectiveCatalog.tagline]);

  const effectiveCategories = useMemo(
    () => (effectiveCatalog.categories && effectiveCatalog.categories.length > 0 ? effectiveCatalog.categories : localCategories),
    [effectiveCatalog.categories, localCategories]
  );

  const effectiveShowcase3D = effectiveCatalog.showcase3D || settings.showcase3D;
  const is3DEnabled = effectiveShowcase3D?.enabled !== false;

  const connected3DDresses = useMemo(() => {
    const prods = effectiveCatalog.products || [];
    if (!effectiveShowcase3D || effectiveShowcase3D.connectAllCategories !== false) {
      return prods;
    }
    const allowed = new Set((effectiveShowcase3D.connectedCategories || []).map((c) => c.toLowerCase()));
    const filtered = prods.filter((p) => allowed.has((p.category || '').toLowerCase()));
    return filtered.length > 0 ? filtered : prods;
  }, [effectiveCatalog.products, effectiveShowcase3D]);

  useEffect(() => {
    if (!is3DEnabled || effectiveShowcase3D?.autoCycleDresses === false || connected3DDresses.length <= 1) return;
    const ms = Math.max(4000, (effectiveShowcase3D?.cycleIntervalSeconds || 6) * 1000);
    const id = window.setInterval(() => {
      setHeroCycleIdx((i) => (i + 1) % connected3DDresses.length);
    }, ms);
    return () => window.clearInterval(id);
  }, [is3DEnabled, effectiveShowcase3D?.autoCycleDresses, effectiveShowcase3D?.cycleIntervalSeconds, connected3DDresses.length]);

  const featuredHeroDress =
    connected3DDresses[heroCycleIdx % Math.max(1, connected3DDresses.length)] || null;

  const wc = effectiveCatalog.websiteConfig || {};
  const showPrices = wc.showPrices !== false;
  const showAvailability = wc.showAvailabilityBadge !== false;

  const filteredDresses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (effectiveCatalog.products || []).filter((p) => {
      if (p.status === 'sold' && modeFilter === 'rental') return false;
      if (!matchesDressFilter(p, dressFilter)) return false;
      if (modeFilter === 'rental' && p.availableFor === 'sale_only') return false;
      if (modeFilter === 'sale' && p.availableFor === 'rental_only') return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.color || '').toLowerCase().includes(q) ||
        (p.fabric || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
      );
    });
  }, [effectiveCatalog.products, dressFilter, modeFilter, search]);

  const buildWhatsappInquiry = (dress: Product) => {
    const prefix =
      wc.whatsappOrderPrefix ||
      `Assalam-o-Alaikum ${effectiveCatalog.businessName}! I am interested in booking/purchasing:`;
    const pricePart = showPrices
      ? ` (Rent: PKR ${(dress.defaultRentalPrice || 0).toLocaleString('en-PK')}${
          dress.defaultSellingPrice ? ` / Purchase: PKR ${dress.defaultSellingPrice.toLocaleString('en-PK')}` : ''
        })`
      : '';
    const msg = `${prefix}\n\n*${dress.name}*\nCode: ${dress.sku || dress.id}\nCategory: ${dress.category} • Size: ${dress.size}${pricePart}`;
    return generateWhatsAppLink(effectiveCatalog.whatsapp || effectiveCatalog.phone || '923001234567', msg);
  };

  if (isPublicStandalone && !loading && effectiveCatalog.enabled === false) {
    return (
      <div className="min-h-screen bg-[#070709] text-white flex items-center justify-center p-6 text-center">
        <div className="max-w-md space-y-3 rounded-2xl border border-[#C5A85C]/30 bg-[#111216] p-8">
          <Crown className="w-10 h-10 text-[#C5A85C] mx-auto" />
          <h1 className="text-xl font-bold font-cinzel text-[#DFCA95]">
            {effectiveCatalog.businessName}
          </h1>
          <p className="text-xs text-zinc-400">
            Our online showroom showcase is currently being updated. Please contact us directly on WhatsApp or visit our boutique.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#070709] text-[#EDE8DF] flex flex-col overflow-x-hidden">
      {/* Announcement Ribbon */}
      {wc.announcement && (
        <div className="bg-gradient-to-r from-[#9E823E] via-[#C5A85C] to-[#9E823E] text-black text-[11px] font-bold text-center py-1.5 px-4 tracking-wide">
          {wc.announcement}
        </div>
      )}

      {/* Top Storefront Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#C5A85C]/25 bg-[#0C0D10]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#C5A85C]/40 bg-[#C5A85C]/10 text-[#DFCA95] hover:bg-[#C5A85C]/20 text-xs font-bold cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Admin Portal</span>
              </button>
            )}
            <div className="flex items-center gap-2.5 min-w-0">
              {effectiveCatalog.logoUrl ? (
                <img
                  src={effectiveCatalog.logoUrl}
                  alt={effectiveCatalog.businessName}
                  className="w-9 h-9 rounded-full object-cover border border-[#C5A85C] shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full border border-[#C5A85C] bg-black flex items-center justify-center shrink-0">
                  <Crown className="w-4 h-4 text-[#C5A85C]" />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="text-sm sm:text-base font-black font-cinzel text-gold-gradient truncate">
                  {effectiveCatalog.businessName}
                </h1>
                <p className="text-[10px] text-zinc-400 truncate">
                  {effectiveCatalog.tagline || 'Luxury Bridal Couture & Designer Rentals'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {effectiveCatalog.whatsapp && (
              <a
                href={generateWhatsAppLink(
                  effectiveCatalog.whatsapp,
                  `Assalam-o-Alaikum ${effectiveCatalog.businessName}, I would like to book an appointment.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition shadow"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Book via WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section with 3D Bridal Couture Showcase */}
      <section className="relative border-b border-zinc-800/80 overflow-hidden bg-gradient-to-b from-[#131419] via-[#0D0E12] to-[#070709]">
        {wc.heroBannerUrl && (
          <img
            src={wc.heroBannerUrl}
            alt="Couture Showcase"
            className="absolute inset-0 w-full h-full object-cover opacity-15"
          />
        )}
        {is3DEnabled && (
          <div className="hidden md:block absolute inset-y-0 right-0 w-1/2 pointer-events-none opacity-85">
            <CoutureAtelierCanvas
              variant="showroom"
              fabricPalette="crimson"
              dressCategory={featuredHeroDress?.category || effectiveShowcase3D?.defaultCategory}
              dressColor={featuredHeroDress?.color}
            />
          </div>
        )}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 text-center space-y-4">
          <span className="inline-flex items-center gap-1.5 text-[#DFCA95] text-[10px] font-bold uppercase tracking-widest">
            <Sparkles className="w-3 h-3" />
            <span>Curated Bridal Collection</span>
          </span>
          <h2 className="text-2xl sm:text-4xl font-black font-cinzel text-white max-w-3xl mx-auto leading-tight">
            {wc.headline || 'Royal Pakistani Bridal & Groom Couture'}
          </h2>
          <p className="text-xs sm:text-sm text-zinc-300 max-w-2xl mx-auto leading-relaxed">
            {wc.subheadline ||
              'Explore our luxury handcrafted Lehengas, Signature Maxis, Ghararas, and Groom Sherwanis available for wedding rentals & purchase.'}
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShow3DShowcase(true)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[#C5A85C]/50 bg-[#14151B]/95 hover:bg-[#C5A85C]/15 text-xs font-bold text-[#DFCA95] transition cursor-pointer"
            >
              <Box className="w-4 h-4 text-[#C5A85C]" />
              <span>Explore 360° 3D Couture Studio</span>
            </button>
          </div>
        </div>
      </section>

      {/* Filters & Search Toolbar */}
      <section className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-4 flex-1">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dress name, color, fabric, or code..."
              className="w-full rounded-xl border border-zinc-800 bg-[#121318] pl-10 pr-4 py-2.5 text-xs text-white placeholder-zinc-500 focus:border-[#C5A85C] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-[#121318] p-1 rounded-xl border border-zinc-800 text-xs self-start sm:self-auto">
            {(['all', 'rental', 'sale'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`px-3 py-1.5 rounded-lg font-bold capitalize transition cursor-pointer ${
                  modeFilter === m ? 'bg-[#C5A85C] text-black' : 'text-zinc-400 hover:text-white'
                }`}
              >
                {m === 'all' ? 'All Couture' : m === 'rental' ? 'For Rent' : 'For Sale'}
              </button>
            ))}
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5">
          {DRESS_QUICK_FILTERS.map((flt) => (
            <button
              key={flt.id}
              type="button"
              onClick={() => setDressFilter(flt.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                dressFilter === flt.id
                  ? 'bg-[#C5A85C] text-black font-bold'
                  : 'bg-[#121318] border border-zinc-800 text-zinc-300 hover:border-zinc-700'
              }`}
            >
              {flt.label}
            </button>
          ))}
        </div>

        {/* Catalog Grid */}
        {loading ? (
          <div className="py-16 text-center text-xs text-zinc-400">
            Loading {effectiveCatalog.businessName} catalog...
          </div>
        ) : filteredDresses.length === 0 ? (
          <div className="py-16 text-center text-xs text-zinc-500 rounded-2xl border border-zinc-800/80 bg-[#101115]">
            No couture dresses matched your search filter.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5 pt-2">
            {filteredDresses.map((dress) => (
              <div
                key={dress.id}
                onClick={() => {
                  setSelectedDress(dress);
                  setActivePhotoIdx(0);
                }}
                className="couture-card-3d group rounded-2xl border border-zinc-800/90 bg-[#121317] overflow-hidden hover:border-[#C5A85C]/60 cursor-pointer flex flex-col justify-between shadow-lg"
              >
                <div>
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-zinc-950">
                    <CloudImage
                      src={dress.images?.[0]}
                      alt={dress.name}
                      fallbackText={dress.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                    />
                    {showAvailability && (
                      <span
                        className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          dress.status === 'available'
                            ? 'bg-emerald-600/90 text-white'
                            : dress.status === 'rented'
                            ? 'bg-amber-600/90 text-white'
                            : 'bg-zinc-800/90 text-zinc-200'
                        }`}
                      >
                        {dress.status === 'available' ? 'Available' : dress.status}
                      </span>
                    )}
                    {dress.sku && (
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-black/75 border border-zinc-700 text-[10px] font-mono text-[#DFCA95]">
                        {dress.sku}
                      </span>
                    )}
                  </div>

                  <div className="p-4 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#C5A85C] font-cinzel">
                      {dress.category} • {dress.subcategory}
                    </p>
                    <h3 className="text-sm font-bold text-white line-clamp-1 font-cinzel">{dress.name}</h3>
                    <p className="text-[11px] text-zinc-400 line-clamp-1">
                      {dress.color} • {dress.fabric} • Size {dress.size}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-2 border-t border-zinc-800/70 flex items-center justify-between gap-2">
                  {showPrices ? (
                    <div className="text-xs">
                      {dress.availableFor !== 'sale_only' && (
                        <p className="text-[#DFCA95] font-bold">
                          Rent: {formatPKR(dress.defaultRentalPrice)}
                        </p>
                      )}
                      {dress.availableFor !== 'rental_only' && dress.defaultSellingPrice > 0 && (
                        <p className="text-[10px] text-zinc-400">
                          Buy: {formatPKR(dress.defaultSellingPrice)}
                        </p>
                      )}
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#DFCA95] font-semibold">Price on Inquiry</span>
                  )}

                  <a
                    href={buildWhatsappInquiry(dress)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30 text-[11px] font-bold"
                  >
                    <MessageCircle className="w-3 h-3" />
                    <span>Inquire</span>
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Footer Contact Info */}
      <footer className="border-t border-zinc-800/80 bg-[#0B0C0F] py-8 px-4 sm:px-6 text-xs text-zinc-400">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="space-y-1">
            <h4 className="font-cinzel font-bold text-[#DFCA95] text-sm">
              {effectiveCatalog.businessName}
            </h4>
            {effectiveCatalog.address && (
              <p className="flex items-center gap-1.5 text-[11px]">
                <MapPin className="w-3.5 h-3.5 text-[#C5A85C] shrink-0" />
                <span>{effectiveCatalog.address}</span>
              </p>
            )}
            {effectiveCatalog.phone && (
              <p className="flex items-center gap-1.5 text-[11px]">
                <Phone className="w-3.5 h-3.5 text-[#C5A85C] shrink-0" />
                <span>{effectiveCatalog.phone}</span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {effectiveCatalog.socialLinks?.instagram && (
              <a
                href={effectiveCatalog.socialLinks.instagram}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-800 hover:border-[#C5A85C] text-zinc-300"
              >
                <Instagram className="w-3.5 h-3.5 text-[#C5A85C]" />
                <span>Instagram</span>
              </a>
            )}
            {effectiveCatalog.socialLinks?.facebook && (
              <a
                href={effectiveCatalog.socialLinks.facebook}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-zinc-800 hover:border-[#C5A85C] text-zinc-300"
              >
                <Facebook className="w-3.5 h-3.5 text-[#C5A85C]" />
                <span>Facebook</span>
              </a>
            )}
          </div>
        </div>
      </footer>

      {/* Dress Detail Modal */}
      {selectedDress && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-4">
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#C5A85C]/50 bg-[#111216] p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-zinc-800">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#C5A85C] font-bold">
                  {selectedDress.category} • {selectedDress.subcategory}
                </p>
                <h3 className="text-lg font-bold font-cinzel text-white">{selectedDress.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDress(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="aspect-[3/4] rounded-xl overflow-hidden border border-zinc-800 bg-black">
                  <CloudImage
                    src={selectedDress.images?.[activePhotoIdx] || selectedDress.images?.[0]}
                    alt={selectedDress.name}
                    className="w-full h-full object-cover"
                  />
                </div>
                {(selectedDress.images?.length || 0) > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {selectedDress.images.map((img, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setActivePhotoIdx(idx)}
                        className={`w-14 h-16 rounded-lg overflow-hidden border shrink-0 cursor-pointer ${
                          activePhotoIdx === idx ? 'border-[#C5A85C]' : 'border-zinc-800 opacity-70'
                        }`}
                      >
                        <CloudImage src={img} alt={`${selectedDress.name} ${idx + 1}`} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800">
                    <span className="text-[10px] text-zinc-400 block">Color</span>
                    <strong className="text-white">{selectedDress.color || 'Signature'}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800">
                    <span className="text-[10px] text-zinc-400 block">Size</span>
                    <strong className="text-white">{selectedDress.size}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800">
                    <span className="text-[10px] text-zinc-400 block">Fabric</span>
                    <strong className="text-white">{selectedDress.fabric || 'Designer Couture'}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-zinc-900/90 border border-zinc-800">
                    <span className="text-[10px] text-zinc-400 block">Code / Serial</span>
                    <strong className="text-[#DFCA95] font-mono">{selectedDress.sku || selectedDress.id}</strong>
                  </div>
                </div>

                {selectedDress.description && (
                  <p className="text-zinc-300 leading-relaxed">{selectedDress.description}</p>
                )}

                {showPrices && (
                  <div className="p-3 rounded-xl border border-[#C5A85C]/30 bg-[#C5A85C]/10 space-y-1">
                    {selectedDress.availableFor !== 'sale_only' && (
                      <div className="flex justify-between">
                        <span className="text-zinc-300">Rental Fee:</span>
                        <strong className="text-[#DFCA95]">{formatPKR(selectedDress.defaultRentalPrice)}</strong>
                      </div>
                    )}
                    {selectedDress.availableFor !== 'rental_only' && selectedDress.defaultSellingPrice > 0 && (
                      <div className="flex justify-between">
                        <span className="text-zinc-300">Purchase Price:</span>
                        <strong className="text-white">{formatPKR(selectedDress.defaultSellingPrice)}</strong>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1.5 text-[11px] text-emerald-400">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Custom fitting &amp; matching accessories included at showroom</span>
                </div>

                <a
                  href={buildWhatsappInquiry(selectedDress)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-600 to-emerald-500 text-white font-bold flex items-center justify-center gap-2 hover:brightness-110 transition shadow-lg"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Book / Inquire on WhatsApp</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
      <Couture3DModal
        isOpen={show3DShowcase}
        onClose={() => setShow3DShowcase(false)}
        businessName={effectiveCatalog.businessName}
        categories={effectiveCategories}
        products={effectiveCatalog.products || []}
        showcase3D={effectiveShowcase3D}
        formatPKR={formatPKR}
      />
    </div>
  );
};
