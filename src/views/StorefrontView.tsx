import React, { useState, useEffect, useMemo } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, DEFAULT_SHOP_ID } from '../lib/firebase';
import { useBoutique } from '../context/BoutiqueContext';
import { Category, Product, Showcase3DConfig } from '../types';
import { DRESS_QUICK_FILTERS, matchesDressFilter } from '../lib/imageUtils';
import { CloudImage } from '../components/CloudImage';
import { CoutureAtelierCanvas } from '../components/CoutureAtelierCanvas';
import { Couture3DModal } from '../components/Couture3DModal';
import { uploadImageFileToCloudStorage } from '../lib/storageUtils';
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
  Scissors,
  ImagePlus,
  Loader2,
  ChevronRight,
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
  const [customOpen, setCustomOpen] = useState(false);
  const [customRef, setCustomRef] = useState<Product | null>(null);
  const [customForm, setCustomForm] = useState({
    name: '', phone: '', mode: 'rent' as 'rent' | 'buy', occasion: '', eventDate: '',
    dressType: '', colorFabric: '', size: '', budget: '', notes: '',
  });
  const [customPhotos, setCustomPhotos] = useState<string[]>([]);
  const [customUploading, setCustomUploading] = useState(false);
  const [customError, setCustomError] = useState<string | null>(null);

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

  // Dresses shown in the auto-scrolling banner (repeated so the strip always fills the screen)
  const marqueeLoop = useMemo(() => {
    const withImg = (effectiveCatalog.products || [])
      .filter((p) => p.images?.[0] && p.status !== 'sold')
      .slice(0, 30);
    if (withImg.length === 0) return [] as Product[];
    let loop = withImg;
    while (loop.length < 10) loop = [...loop, ...withImg];
    return loop;
  }, [effectiveCatalog.products]);

  const buildWhatsappInquiry = (dress: Product, intent?: 'rent' | 'buy') => {
    const intentLine =
      intent === 'rent' ? 'I would like to RENT this dress:' : intent === 'buy' ? 'I would like to BUY this dress:' : null;
    const prefix = intentLine
      ? `Assalam-o-Alaikum ${effectiveCatalog.businessName}! ${intentLine}`
      : wc.whatsappOrderPrefix ||
        `Assalam-o-Alaikum ${effectiveCatalog.businessName}! I am interested in booking/purchasing:`;
    const pricePart = showPrices
      ? ` (Rent: PKR ${(dress.defaultRentalPrice || 0).toLocaleString('en-PK')}${
          dress.defaultSellingPrice ? ` / Purchase: PKR ${dress.defaultSellingPrice.toLocaleString('en-PK')}` : ''
        })`
      : '';
    const msg = `${prefix}\n\n*${dress.name}*\nCode: ${dress.sku || dress.id}\nCategory: ${dress.category} • Size: ${dress.size}${pricePart}`;
    return generateWhatsAppLink(effectiveCatalog.whatsapp || effectiveCatalog.phone || '923001234567', msg);
  };

  const shopWhatsApp = effectiveCatalog.whatsapp || effectiveCatalog.phone || '923001234567';

  const scrollToId = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  const openCustomOrder = (ref: Product | null = null) => {
    setCustomRef(ref);
    setCustomError(null);
    setSelectedDress(null);
    setCustomOpen(true);
  };

  const handleCustomPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, Math.max(0, 3 - customPhotos.length));
    e.target.value = '';
    if (files.length === 0) return;
    setCustomUploading(true);
    setCustomError(null);
    try {
      const urls: string[] = [];
      for (const f of files) {
        urls.push(await uploadImageFileToCloudStorage(targetShopId, 'custom_orders', f));
      }
      setCustomPhotos((prev) => [...prev, ...urls]);
    } catch {
      setCustomError('Photo upload failed. You can send your pictures directly on WhatsApp after your request.');
    } finally {
      setCustomUploading(false);
    }
  };

  const submitCustomOrder = () => {
    const f = customForm;
    if (!f.name.trim() || !f.phone.trim() || !f.notes.trim()) {
      setCustomError('Please enter your name, phone number and describe your dream dress.');
      return;
    }
    const lines = [
      `Assalam-o-Alaikum ${effectiveCatalog.businessName}! I would like to request a CUSTOM DREAM DRESS.`,
      '',
      `*Name:* ${f.name.trim()}`,
      `*Phone:* ${f.phone.trim()}`,
      `*I want to:* ${f.mode === 'rent' ? 'RENT' : 'BUY'}`,
      f.occasion.trim() && `*Occasion:* ${f.occasion.trim()}`,
      f.eventDate && `*Event date:* ${f.eventDate}`,
      f.dressType.trim() && `*Dress type:* ${f.dressType.trim()}`,
      f.colorFabric.trim() && `*Color / Fabric:* ${f.colorFabric.trim()}`,
      f.size.trim() && `*Size / Measurements:* ${f.size.trim()}`,
      f.budget.trim() && `*Budget:* ${f.budget.trim()}`,
      `*My idea:* ${f.notes.trim()}`,
      customRef && `*Inspired by:* ${customRef.name} (${customRef.sku || customRef.id})`,
      customPhotos.length > 0 && `*Reference photos:*\n${customPhotos.join('\n')}`,
    ].filter(Boolean) as string[];
    window.open(generateWhatsAppLink(shopWhatsApp, lines.join('\n')), '_blank', 'noopener,noreferrer');
    setCustomOpen(false);
    setCustomRef(null);
    setCustomPhotos([]);
    setCustomForm({ name: '', phone: '', mode: 'rent', occasion: '', eventDate: '', dressType: '', colorFabric: '', size: '', budget: '', notes: '' });
  };

  const inputCls =
    'w-full rounded-xl border border-[#5A2536] bg-[#1F0B13] px-3 py-2.5 text-xs text-white placeholder-[#9C8481] focus:border-[#C5A85C] focus:outline-none';

  if (isPublicStandalone && !loading && effectiveCatalog.enabled === false) {
    return (
      <div className="min-h-screen bg-[#16080D] text-white flex items-center justify-center p-6 text-center">
        <div className="max-w-md space-y-3 rounded-2xl border border-[#C5A85C]/30 bg-[#22101A] p-8">
          <Crown className="w-10 h-10 text-[#C5A85C] mx-auto" />
          <h1 className="text-xl font-bold font-cinzel text-[#DFCA95]">
            {effectiveCatalog.businessName}
          </h1>
          <p className="text-xs text-[#C2AAA6]">
            Our online showroom showcase is currently being updated. Please contact us directly on WhatsApp or visit our boutique.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#16080D] text-[#EDE8DF] flex flex-col overflow-x-hidden">
      {/* Announcement Ribbon */}
      {wc.announcement && (
        <div className="bg-gradient-to-r from-[#9E823E] via-[#C5A85C] to-[#9E823E] text-black text-[11px] font-bold text-center py-1.5 px-4 tracking-wide">
          {wc.announcement}
        </div>
      )}

      {/* Top Storefront Navbar */}
      <header className="sticky top-0 z-30 border-b border-[#C5A85C]/25 bg-[#1F0B13]/95 backdrop-blur-md">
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
                <p className="text-[10px] text-[#C2AAA6] truncate">
                  {effectiveCatalog.tagline || 'Luxury Bridal Couture & Designer Rentals'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollToId('rsp-collection')}
              className="hidden md:inline-flex px-3 py-2 rounded-xl text-xs font-bold text-[#E4D3CE] hover:text-[#DFCA95] transition cursor-pointer"
            >
              Collection
            </button>
            <button
              type="button"
              onClick={() => openCustomOrder(null)}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#C5A85C]/50 text-[#DFCA95] hover:bg-[#C5A85C]/15 text-xs font-bold transition cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Custom Order</span>
            </button>
            {effectiveCatalog.whatsapp && (
              <a
                href={generateWhatsAppLink(
                  effectiveCatalog.whatsapp,
                  `Assalam-o-Alaikum ${effectiveCatalog.businessName}, I would like to book an appointment.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#9E823E] via-[#C5A85C] to-[#DFCA95] text-[#2A0E18] text-xs font-black transition shadow hover:brightness-110"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Book via WhatsApp</span>
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section with 3D Bridal Couture Showcase */}
      <section className="relative border-b border-[#5A2536] overflow-hidden bg-gradient-to-b from-[#4A1226] via-[#2A0E18] to-[#16080D]">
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
          <p className="text-xs sm:text-sm text-[#E4D3CE] max-w-2xl mx-auto leading-relaxed">
            {wc.subheadline ||
              'Explore our luxury handcrafted Lehengas, Signature Maxis, Ghararas, and Groom Sherwanis available for wedding rentals & purchase.'}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={() => scrollToId('rsp-collection')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#9E823E] via-[#C5A85C] to-[#DFCA95] text-[#2A0E18] text-xs font-black shadow-lg hover:brightness-110 transition cursor-pointer"
            >
              <span>Explore Collection</span>
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => openCustomOrder(null)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#C5A85C]/60 bg-[#5E0F27]/70 hover:bg-[#7B1E3A] text-xs font-bold text-[#DFCA95] transition cursor-pointer"
            >
              <Scissors className="w-4 h-4" />
              <span>Design Your Dream Dress</span>
            </button>
            <button
              type="button"
              onClick={() => setShow3DShowcase(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#5A2536] bg-[#2A1220]/90 hover:bg-[#C5A85C]/15 text-xs font-bold text-[#E4D3CE] transition cursor-pointer"
            >
              <Box className="w-4 h-4 text-[#C5A85C]" />
              <span>360° 3D Studio</span>
            </button>
          </div>
        </div>
      </section>

      {/* Auto-scrolling dress banner: tap any dress to see details / book */}
      {marqueeLoop.length > 0 && (
        <section aria-label="Featured collection" className="relative border-b border-[#5A2536]/70 bg-[#1F0B13] py-5">
          <style>{`
            .rsp-marquee{overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}
            .rsp-marquee-track{display:flex;width:max-content;animation:rsp-scroll linear infinite}
            .rsp-marquee:hover .rsp-marquee-track,.rsp-marquee:active .rsp-marquee-track,.rsp-marquee:focus-within .rsp-marquee-track{animation-play-state:paused}
            @keyframes rsp-scroll{from{transform:translateX(0)}to{transform:translateX(-50%)}}
            @media (prefers-reduced-motion:reduce){.rsp-marquee-track{animation:none}.rsp-marquee{overflow-x:auto}}
          `}</style>
          <p className="text-center text-[10px] font-bold uppercase tracking-[0.3em] text-[#C5A85C] mb-3 font-cinzel">
            Tap a dress to view &amp; book
          </p>
          <div className="rsp-marquee">
            <div className="rsp-marquee-track" style={{ animationDuration: `${Math.max(30, marqueeLoop.length * 4)}s` }}>
              {[...marqueeLoop, ...marqueeLoop].map((d, i) => (
                <button
                  key={`${d.id}-${i}`}
                  type="button"
                  aria-hidden={i >= marqueeLoop.length}
                  tabIndex={i >= marqueeLoop.length ? -1 : 0}
                  onClick={() => {
                    setSelectedDress(d);
                    setActivePhotoIdx(0);
                  }}
                  className="group relative shrink-0 w-40 sm:w-48 aspect-[3/4] mr-3.5 rounded-xl overflow-hidden border border-[#C5A85C]/30 hover:border-[#C5A85C] shadow-lg cursor-pointer"
                >
                  <CloudImage
                    src={d.images?.[0]}
                    alt={d.name}
                    fallbackText={d.name}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-2.5 text-left bg-gradient-to-t from-[#16080D] via-[#16080D]/80 to-transparent">
                    <p className="text-[11px] font-bold text-white font-cinzel line-clamp-1">{d.name}</p>
                    <p className="text-[10px] text-[#DFCA95]">View details &amp; book</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Custom dream-dress banner */}
      <section className="border-b border-[#5A2536]/70 bg-gradient-to-r from-[#3A0F1F] via-[#5E0F27] to-[#3A0F1F]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-col md:flex-row items-center justify-between gap-5 text-center md:text-left">
          <div className="space-y-1.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-[#DFCA95] text-[10px] font-bold uppercase tracking-widest">
              <Scissors className="w-3 h-3" />
              <span>Made just for you</span>
            </span>
            <h3 className="text-xl sm:text-2xl font-black font-cinzel text-white">Imagine it. We will create it.</h3>
            <p className="text-xs sm:text-sm text-[#E4D3CE] leading-relaxed">
              Tell us your dream dress &mdash; colour, fabric, style, even a picture you love &mdash; and our designers will craft it for you.
              Choose to rent it for your event or own it forever.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openCustomOrder(null)}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-[#9E823E] via-[#C5A85C] to-[#DFCA95] text-[#2A0E18] text-sm font-black shadow-lg hover:brightness-110 transition cursor-pointer shrink-0"
          >
            <Scissors className="w-4 h-4" />
            <span>Request a Custom Dress</span>
          </button>
        </div>
      </section>

      {/* Filters & Search Toolbar */}
      <section id="rsp-collection" className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-4 flex-1">
        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9C8481]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dress name, color, fabric, or code..."
              className="w-full rounded-xl border border-[#5A2536] bg-[#26101A] pl-10 pr-4 py-2.5 text-xs text-white placeholder-[#9C8481] focus:border-[#C5A85C] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 bg-[#26101A] p-1 rounded-xl border border-[#5A2536] text-xs self-start sm:self-auto">
            {(['all', 'rental', 'sale'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`px-3 py-1.5 rounded-lg font-bold capitalize transition cursor-pointer ${
                  modeFilter === m ? 'bg-[#C5A85C] text-black' : 'text-[#C2AAA6] hover:text-white'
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
                  : 'bg-[#26101A] border border-[#5A2536] text-[#E4D3CE] hover:border-[#5A2536]'
              }`}
            >
              {flt.label}
            </button>
          ))}
        </div>

        {/* Catalog Grid */}
        {loading ? (
          <div className="py-16 text-center text-xs text-[#C2AAA6]">
            Loading {effectiveCatalog.businessName} catalog...
          </div>
        ) : filteredDresses.length === 0 ? (
          <div className="py-16 text-center text-xs text-[#9C8481] rounded-2xl border border-[#5A2536] bg-[#22101A]">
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
                className="couture-card-3d group rounded-2xl border border-[#5A2536] bg-[#26101A] overflow-hidden hover:border-[#C5A85C]/60 cursor-pointer flex flex-col justify-between shadow-lg"
              >
                <div>
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#1A0A10]">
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
                      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-[#16080D]/80 border border-[#5A2536] text-[10px] font-mono text-[#DFCA95]">
                        {dress.sku}
                      </span>
                    )}
                  </div>

                  <div className="p-4 space-y-1.5">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#C5A85C] font-cinzel">
                      {dress.category} • {dress.subcategory}
                    </p>
                    <h3 className="text-sm font-bold text-white line-clamp-1 font-cinzel">{dress.name}</h3>
                    <p className="text-[11px] text-[#C2AAA6] line-clamp-1">
                      {dress.color} • {dress.fabric} • Size {dress.size}
                    </p>
                  </div>
                </div>

                <div className="px-4 pb-4 pt-2 border-t border-[#5A2536] flex items-center justify-between gap-2">
                  {showPrices ? (
                    <div className="text-xs">
                      {dress.availableFor !== 'sale_only' && (
                        <p className="text-[#DFCA95] font-bold">
                          Rent: {formatPKR(dress.defaultRentalPrice)}
                        </p>
                      )}
                      {dress.availableFor !== 'rental_only' && dress.defaultSellingPrice > 0 && (
                        <p className="text-[10px] text-[#C2AAA6]">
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
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#C5A85C]/15 border border-[#C5A85C]/50 text-[#DFCA95] hover:bg-[#C5A85C]/25 text-[11px] font-bold"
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
      <footer className="border-t border-[#5A2536] bg-[#1F0B13] py-8 px-4 sm:px-6 text-xs text-[#C2AAA6]">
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
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#5A2536] hover:border-[#C5A85C] text-[#E4D3CE]"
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
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#5A2536] hover:border-[#C5A85C] text-[#E4D3CE]"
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
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[#C5A85C]/50 bg-[#22101A] p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#5A2536]">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#C5A85C] font-bold">
                  {selectedDress.category} • {selectedDress.subcategory}
                </p>
                <h3 className="text-lg font-bold font-cinzel text-white">{selectedDress.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDress(null)}
                className="p-1.5 rounded-lg text-[#C2AAA6] hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="aspect-[3/4] rounded-xl overflow-hidden border border-[#5A2536] bg-black">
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
                          activePhotoIdx === idx ? 'border-[#C5A85C]' : 'border-[#5A2536] opacity-70'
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
                  <div className="p-2.5 rounded-xl bg-[#2E1420] border border-[#5A2536]">
                    <span className="text-[10px] text-[#C2AAA6] block">Color</span>
                    <strong className="text-white">{selectedDress.color || 'Signature'}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#2E1420] border border-[#5A2536]">
                    <span className="text-[10px] text-[#C2AAA6] block">Size</span>
                    <strong className="text-white">{selectedDress.size}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#2E1420] border border-[#5A2536]">
                    <span className="text-[10px] text-[#C2AAA6] block">Fabric</span>
                    <strong className="text-white">{selectedDress.fabric || 'Designer Couture'}</strong>
                  </div>
                  <div className="p-2.5 rounded-xl bg-[#2E1420] border border-[#5A2536]">
                    <span className="text-[10px] text-[#C2AAA6] block">Code / Serial</span>
                    <strong className="text-[#DFCA95] font-mono">{selectedDress.sku || selectedDress.id}</strong>
                  </div>
                </div>

                {selectedDress.description && (
                  <p className="text-[#E4D3CE] leading-relaxed">{selectedDress.description}</p>
                )}

                {showPrices && (
                  <div className="p-3 rounded-xl border border-[#C5A85C]/30 bg-[#C5A85C]/10 space-y-1">
                    {selectedDress.availableFor !== 'sale_only' && (
                      <div className="flex justify-between">
                        <span className="text-[#E4D3CE]">Rental Fee:</span>
                        <strong className="text-[#DFCA95]">{formatPKR(selectedDress.defaultRentalPrice)}</strong>
                      </div>
                    )}
                    {selectedDress.availableFor !== 'rental_only' && selectedDress.defaultSellingPrice > 0 && (
                      <div className="flex justify-between">
                        <span className="text-[#E4D3CE]">Purchase Price:</span>
                        <strong className="text-white">{formatPKR(selectedDress.defaultSellingPrice)}</strong>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1.5 text-[11px] text-[#DFCA95]">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>Custom fitting &amp; matching accessories included at showroom</span>
                </div>

                <div className="grid grid-cols-1 gap-2 pt-1">
                  {selectedDress.availableFor !== 'sale_only' && (
                    <a
                      href={buildWhatsappInquiry(selectedDress, 'rent')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-[#9E823E] via-[#C5A85C] to-[#DFCA95] text-[#2A0E18] font-black flex items-center justify-center gap-2 hover:brightness-110 transition shadow-lg"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Book / Rent this Dress</span>
                    </a>
                  )}
                  {selectedDress.availableFor !== 'rental_only' && (
                    <a
                      href={buildWhatsappInquiry(selectedDress, 'buy')}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full py-3 rounded-xl bg-[#7B1E3A] hover:bg-[#8F2745] text-white font-bold flex items-center justify-center gap-2 transition shadow-lg border border-[#C5A85C]/30"
                    >
                      <Tag className="w-4 h-4" />
                      <span>Buy this Dress</span>
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => openCustomOrder(selectedDress)}
                    className="w-full py-2.5 rounded-xl border border-[#C5A85C]/50 text-[#DFCA95] hover:bg-[#C5A85C]/15 font-bold flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Scissors className="w-4 h-4" />
                    <span>Want it customised? Request a similar design</span>
                  </button>
                  {effectiveCatalog.phone && (
                    <a
                      href={`tel:${effectiveCatalog.phone.replace(/[^0-9+]/g, '')}`}
                      className="w-full py-2 rounded-xl text-[#C2AAA6] hover:text-white text-center text-[11px] font-semibold flex items-center justify-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Call us: {effectiveCatalog.phone}</span>
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Custom Dream Dress request form */}
      {customOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-4">
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-[#C5A85C]/50 bg-[#22101A] p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#5A2536]">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-[#C5A85C] font-bold">Custom Order</p>
                <h3 className="text-lg font-bold font-cinzel text-white">Design Your Dream Dress</h3>
                {customRef && (
                  <p className="text-[11px] text-[#C2AAA6] mt-0.5">Inspired by: {customRef.name}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setCustomOpen(false)}
                className="p-1.5 rounded-lg text-[#C2AAA6] hover:text-white cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 bg-[#1F0B13] p-1 rounded-xl border border-[#5A2536] text-xs">
              {(['rent', 'buy'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setCustomForm((f) => ({ ...f, mode: m }))}
                  className={`py-2 rounded-lg font-bold transition cursor-pointer ${
                    customForm.mode === m ? 'bg-[#C5A85C] text-[#2A0E18]' : 'text-[#C2AAA6] hover:text-white'
                  }`}
                >
                  {m === 'rent' ? 'I want to Rent it' : 'I want to Buy it'}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input className={inputCls} placeholder="Your name *" value={customForm.name} onChange={(e) => setCustomForm((f) => ({ ...f, name: e.target.value }))} />
              <input className={inputCls} placeholder="Phone / WhatsApp *" inputMode="tel" value={customForm.phone} onChange={(e) => setCustomForm((f) => ({ ...f, phone: e.target.value }))} />
              <input className={inputCls} placeholder="Occasion (Bridal, Walima, Mehndi...)" value={customForm.occasion} onChange={(e) => setCustomForm((f) => ({ ...f, occasion: e.target.value }))} />
              <input className={inputCls} type="date" aria-label="Event date" value={customForm.eventDate} onChange={(e) => setCustomForm((f) => ({ ...f, eventDate: e.target.value }))} />
              <input className={inputCls} placeholder="Dress type (Lehenga, Maxi, Gharara...)" value={customForm.dressType} onChange={(e) => setCustomForm((f) => ({ ...f, dressType: e.target.value }))} />
              <input className={inputCls} placeholder="Colour & fabric" value={customForm.colorFabric} onChange={(e) => setCustomForm((f) => ({ ...f, colorFabric: e.target.value }))} />
              <input className={inputCls} placeholder="Size / measurements" value={customForm.size} onChange={(e) => setCustomForm((f) => ({ ...f, size: e.target.value }))} />
              <input className={inputCls} placeholder="Budget (optional)" value={customForm.budget} onChange={(e) => setCustomForm((f) => ({ ...f, budget: e.target.value }))} />
            </div>
            <textarea
              className={`${inputCls} min-h-[96px]`}
              placeholder="Describe your dream dress: style, embroidery, sleeves, dupatta, anything you imagine... *"
              value={customForm.notes}
              onChange={(e) => setCustomForm((f) => ({ ...f, notes: e.target.value }))}
            />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#E4D3CE]">Reference pictures (up to 3)</span>
                {customPhotos.length < 3 && (
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#C5A85C]/50 text-[#DFCA95] hover:bg-[#C5A85C]/15 text-[11px] font-bold cursor-pointer">
                    {customUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                    <span>{customUploading ? 'Uploading...' : 'Add picture'}</span>
                    <input type="file" accept="image/*" multiple className="hidden" disabled={customUploading} onChange={handleCustomPhotos} />
                  </label>
                )}
              </div>
              {customPhotos.length > 0 && (
                <div className="flex gap-2">
                  {customPhotos.map((u, i) => (
                    <div key={u} className="relative w-16 h-20 rounded-lg overflow-hidden border border-[#5A2536]">
                      <img src={u} alt={`Reference ${i + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setCustomPhotos((p) => p.filter((x) => x !== u))}
                        className="absolute top-0.5 right-0.5 p-0.5 rounded bg-black/70 text-white cursor-pointer"
                        aria-label="Remove picture"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {customError && <p className="text-[11px] text-rose-300">{customError}</p>}

            <button
              type="button"
              onClick={submitCustomOrder}
              disabled={customUploading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-[#9E823E] via-[#C5A85C] to-[#DFCA95] text-[#2A0E18] font-black flex items-center justify-center gap-2 hover:brightness-110 transition shadow-lg cursor-pointer disabled:opacity-60"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Send my request on WhatsApp</span>
            </button>
            <p className="text-[10px] text-center text-[#9C8481]">
              Your request opens in WhatsApp so we can confirm the design, price and timeline with you directly.
            </p>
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
