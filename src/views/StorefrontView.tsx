import { applyLook, getLook } from '../lib/theme';
import { dressKind } from '../lib/catalogRules';
import React, { useState, useEffect, useMemo } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { db, DEFAULT_SHOP_ID } from '../lib/firebase';
import { useBoutique } from '../context/BoutiqueContext';
import { Category, Product, Showcase3DConfig } from '../types';
import { DRESS_QUICK_FILTERS, matchesDressFilter } from '../lib/imageUtils';
import { CloudImage } from '../components/CloudImage';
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

  // The public website keeps its own colours; the staff app's theme must not repaint it
  useEffect(() => {
    const root = document.documentElement;
    delete root.dataset.palette;
    root.dataset.theme = 'site';
    return () => applyLook(getLook());
  }, []);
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

  // Banner: lehenga photos that change one after another
  const bannerImages = useMemo(
    () =>
      (effectiveCatalog.products || [])
        .filter((p) => p.images?.[0] && p.status !== 'sold' && dressKind(p) === 'LEHENGA')
        .map((p) => p.images[0])
        .slice(0, 8),
    [effectiveCatalog.products]
  );
  const [bannerIdx, setBannerIdx] = useState(0);
  useEffect(() => {
    if (bannerImages.length < 2) return;
    const id = window.setInterval(() => setBannerIdx((i) => i + 1), 4000);
    return () => window.clearInterval(id);
  }, [bannerImages.length]);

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

  // "Shop by Occasion" tiles: one tile per dress type that has at least one photographed dress
  const occasionTiles = useMemo(() => {
    const prods = (effectiveCatalog.products || []).filter((p) => p.images?.[0] && p.status !== 'sold');
    return DRESS_QUICK_FILTERS.filter((f) => f.id !== 'ALL')
      .map((f) => ({ flt: f, img: prods.find((p) => matchesDressFilter(p, f.id))?.images[0] }))
      .filter((t) => Boolean(t.img)) as { flt: (typeof DRESS_QUICK_FILTERS)[number]; img: string }[];
  }, [effectiveCatalog.products]);

  const newArrivals = useMemo(
    () =>
      [...(effectiveCatalog.products || [])]
        .filter((p) => p.images?.[0] && p.status !== 'sold')
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
        .slice(0, 6),
    [effectiveCatalog.products]
  );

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
    'w-full rounded-lg border border-[#E3C9BC] bg-white px-3 py-2.5 text-xs text-[#3B0F1E] placeholder-[#9C7F7B] focus:border-[#B58A4A] focus:outline-none';
  const goldBtn =
    'inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-gradient-to-r from-[#B58A4A] via-[#D9B97A] to-[#E9D2A3] text-[#3B0F1E] text-[11px] font-bold uppercase tracking-[0.15em] shadow hover:brightness-105 transition cursor-pointer';
  const ghostBtn =
    'inline-flex items-center justify-center gap-2 px-5 py-2.5 border border-[#D9B97A]/70 text-[#E9D2A3] hover:bg-[#D9B97A]/15 text-[11px] font-bold uppercase tracking-[0.15em] transition cursor-pointer';
  const darkOutlineBtn =
    'inline-flex items-center justify-center gap-2 px-4 py-2 border border-[#3B0F1E]/50 text-[#3B0F1E] hover:bg-[#3B0F1E] hover:text-[#E9D2A3] text-[10px] font-bold uppercase tracking-[0.15em] transition cursor-pointer';

  if (isPublicStandalone && !loading && effectiveCatalog.enabled === false) {
    return (
      <div className="min-h-screen bg-[#3B0F1E] text-white flex items-center justify-center p-6 text-center">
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

  const openDress = (d: Product) => {
    setSelectedDress(d);
    setActivePhotoIdx(0);
  };
  const pickFilter = (id: string) => {
    setDressFilter(id);
    setModeFilter('all');
    scrollToId('rsp-collection');
  };
  const heroImg = featuredHeroDress?.images?.[0] || wc.heroBannerUrl;
  const bridalTile = occasionTiles.find((t) => t.flt.id === 'BRIDAL') || occasionTiles[0];
  const partyTile = occasionTiles.find((t) => t.flt.id === 'SUITS') || occasionTiles.find((t) => t.flt.id === 'MAXI');

  const splitBanner = (label: string, title: string, text: string, cta: string, tile?: { flt: { id: string }; img: string }) =>
    tile ? (
      <div className="relative flex bg-[#3B0F1E] overflow-hidden min-h-[220px]">
        <div className="relative z-10 w-1/2 p-6 sm:p-9 flex flex-col justify-center gap-2">
          <p className="font-cormorant text-[#D9B97A] text-lg">{label}</p>
          <h3 className="font-cormorant text-white text-3xl sm:text-4xl leading-tight">{title}</h3>
          <p className="text-[11px] text-[#E4D3CE]/80 leading-relaxed max-w-[200px]">{text}</p>
          <div className="pt-2">
            <button type="button" onClick={() => pickFilter(tile.flt.id)} className={goldBtn}>
              {cta}
            </button>
          </div>
        </div>
        <div className="absolute inset-y-0 right-0 w-3/5">
          <img src={tile.img} alt={title} loading="lazy" className="w-full h-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#3B0F1E] via-[#3B0F1E]/30 to-transparent" />
        </div>
      </div>
    ) : null;

  return (
    <div className="min-h-screen bg-[#FBF1EC] text-[#3B0F1E] flex flex-col overflow-x-hidden">
      {wc.announcement && (
        <div className="bg-[#3B0F1E] text-[#E9D2A3] text-[11px] font-semibold text-center py-1.5 px-4 tracking-[0.15em] uppercase">
          {wc.announcement}
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#EAD2C6] bg-[#FBF1EC]/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#3B0F1E]/40 text-[#3B0F1E] hover:bg-[#3B0F1E]/10 text-xs font-bold cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Admin Portal</span>
              </button>
            )}
            <div className="flex items-center gap-2.5 min-w-0">
              {effectiveCatalog.logoUrl ? (
                <img src={effectiveCatalog.logoUrl} alt={effectiveCatalog.businessName} className="w-10 h-10 rounded-full object-cover border border-[#B58A4A] shrink-0" />
              ) : (
                <div className="w-10 h-10 rounded-full border border-[#B58A4A] bg-[#3B0F1E] flex items-center justify-center shrink-0">
                  <Crown className="w-4 h-4 text-[#D9B97A]" />
                </div>
              )}
              <div className="min-w-0">
                <h1 className="font-cormorant text-xl sm:text-2xl font-semibold tracking-wide text-[#3B0F1E] truncate leading-none">
                  {effectiveCatalog.businessName}
                </h1>
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#8A5A63] truncate mt-0.5">
                  {effectiveCatalog.tagline || 'Luxury Bridal Couture & Designer Rentals'}
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            <button type="button" onClick={() => scrollToId('rsp-occasions')} className="hidden md:inline-flex px-3 py-2 text-[11px] uppercase tracking-[0.15em] font-semibold text-[#5E0F27] hover:text-[#B58A4A] cursor-pointer">
              Occasions
            </button>
            <button type="button" onClick={() => scrollToId('rsp-collection')} className="hidden md:inline-flex px-3 py-2 text-[11px] uppercase tracking-[0.15em] font-semibold text-[#5E0F27] hover:text-[#B58A4A] cursor-pointer">
              Collection
            </button>
            <button type="button" onClick={() => openCustomOrder(null)} className="hidden sm:inline-flex px-3 py-2 text-[11px] uppercase tracking-[0.15em] font-semibold text-[#5E0F27] hover:text-[#B58A4A] cursor-pointer">
              Custom Order
            </button>
            {effectiveCatalog.whatsapp && (
              <a
                href={generateWhatsAppLink(effectiveCatalog.whatsapp, `Assalam-o-Alaikum ${effectiveCatalog.businessName}, I would like to book an appointment.`)}
                target="_blank"
                rel="noopener noreferrer"
                className={goldBtn}
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Book Now</span>
              </a>
            )}
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative bg-[#3B0F1E] overflow-hidden">
        {(bannerImages.length > 0 || heroImg) && (
          <div className="absolute inset-y-0 right-0 w-full md:w-3/5">
            {(bannerImages.length > 0 ? bannerImages : [heroImg!]).map((src, i, all) => (
              <img
                key={src.slice(-60) + i}
                src={src}
                alt="Featured couture"
                className={`absolute inset-0 w-full h-full object-cover object-top transition-opacity duration-1000 ${i === bannerIdx % all.length ? 'opacity-50 md:opacity-90' : 'opacity-0'}`}
              />
            ))}
            <div className="absolute inset-0 bg-gradient-to-r from-[#3B0F1E] via-[#3B0F1E]/70 md:via-[#3B0F1E]/30 to-transparent" />
          </div>
        )}
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-8 py-16 sm:py-24 md:min-h-[460px] flex flex-col justify-center">
          <span className="inline-flex items-center gap-2 text-[#D9B97A] text-[10px] font-bold uppercase tracking-[0.3em]">
            <Sparkles className="w-3 h-3" />
            <span>Curated Bridal Collection</span>
          </span>
          <h2 className="font-cormorant text-4xl sm:text-6xl text-white leading-[1.05] mt-4 max-w-xl">
            {wc.headline || 'Royal Pakistani Bridal & Groom Couture'}
          </h2>
          <p className="text-xs sm:text-sm text-[#E4D3CE] max-w-md leading-relaxed mt-4">
            {wc.subheadline || 'Luxury handcrafted Lehengas, Maxis, Ghararas and Sherwanis, available for rent or purchase for your special day.'}
          </p>
          <div className="flex flex-wrap gap-3 mt-7">
            <button type="button" onClick={() => scrollToId('rsp-collection')} className={goldBtn}>
              Explore Collection <ChevronRight className="w-4 h-4" />
            </button>
            <button type="button" onClick={() => openCustomOrder(null)} className={ghostBtn}>
              <Scissors className="w-3.5 h-3.5" /> Design Your Dream Dress
            </button>
          </div>
          <button type="button" onClick={() => setShow3DShowcase(true)} className="mt-5 self-start inline-flex items-center gap-1.5 text-[11px] text-[#D9B97A] hover:text-white cursor-pointer">
            <Box className="w-3.5 h-3.5" /> Try the 360° 3D Couture Studio
          </button>
        </div>
      </section>

      {/* Scrolling dress banner */}
      {marqueeLoop.length > 0 && (
        <section aria-label="Featured collection" className="bg-[#F6E4DC] border-b border-[#EAD2C6] py-6">
          <style>{`
            .rsp-marquee{overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent);mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent)}
            .rsp-marquee-track{display:flex;width:max-content;animation:rsp-scroll linear infinite}
            .rsp-marquee:hover .rsp-marquee-track,.rsp-marquee:active .rsp-marquee-track,.rsp-marquee:focus-within .rsp-marquee-track{animation-play-state:paused}
            @keyframes rsp-scroll{from{transform:translateX(0)}to{transform:translateX(-50%)}}
            @media (prefers-reduced-motion:reduce){.rsp-marquee-track{animation:none}.rsp-marquee{overflow-x:auto}}
          `}</style>
          <p className="text-center font-cormorant text-xl text-[#5E0F27] mb-3">Tap a dress to view details &amp; book</p>
          <div className="rsp-marquee">
            <div className="rsp-marquee-track" style={{ animationDuration: `${Math.max(30, marqueeLoop.length * 4)}s` }}>
              {[...marqueeLoop, ...marqueeLoop].map((d, i) => (
                <button
                  key={`${d.id}-${i}`}
                  type="button"
                  aria-hidden={i >= marqueeLoop.length}
                  tabIndex={i >= marqueeLoop.length ? -1 : 0}
                  onClick={() => openDress(d)}
                  className="group relative shrink-0 w-40 sm:w-48 aspect-[3/4] mr-3.5 overflow-hidden rounded-t-[80px] rounded-b-lg border border-[#C9A063]/60 hover:border-[#B58A4A] shadow-md cursor-pointer bg-white"
                >
                  <CloudImage src={d.images?.[0]} alt={d.name} fallbackText={d.name} className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
                  <div className="absolute inset-x-0 bottom-0 p-2.5 text-center bg-gradient-to-t from-[#3B0F1E] via-[#3B0F1E]/70 to-transparent">
                    <p className="text-[11px] font-semibold text-white line-clamp-1">{d.name}</p>
                    <p className="text-[9px] uppercase tracking-widest text-[#E9D2A3]">View &amp; book</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Shop by occasion */}
      {occasionTiles.length > 0 && (
        <section id="rsp-occasions" className="bg-[#FBF1EC] py-10 sm:py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 flex flex-col md:flex-row md:items-center gap-6">
            <div className="md:w-56 shrink-0 space-y-3">
              <h3 className="font-cormorant text-4xl text-[#3B0F1E] leading-tight">Shop By<br />Occasion</h3>
              <div className="w-10 h-px bg-[#B58A4A]" />
              <button type="button" onClick={() => pickFilter('ALL')} className={darkOutlineBtn}>
                View all <ChevronRight className="w-3 h-3" />
              </button>
            </div>
            <div className="flex-1 flex gap-4 overflow-x-auto pb-2">
              {occasionTiles.map(({ flt, img }) => (
                <button key={flt.id} type="button" onClick={() => pickFilter(flt.id)} className="group shrink-0 w-36 sm:w-40 text-center cursor-pointer">
                  <div className="aspect-[3/4.2] overflow-hidden rounded-t-[70px] rounded-b-xl border border-[#C9A063]/60 bg-white">
                    <img src={img} alt={flt.label} loading="lazy" className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
                  </div>
                  <p className="mt-2 font-cormorant text-lg text-[#3B0F1E]">{flt.label}</p>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Split banners */}
      {(bridalTile || partyTile) && (
        <section className="grid grid-cols-1 md:grid-cols-2">
          {splitBanner('Your Special Day', 'Bridal Couture', 'Handcrafted lehengas & maxis for the bride.', 'Shop Bridal', bridalTile)}
          {splitBanner('Dress To Impress', 'Party Wear', 'Elegant looks for every celebration.', 'Shop Party Wear', partyTile)}
        </section>
      )}

      {/* Custom order banner */}
      <section className="bg-gradient-to-r from-[#F6E4DC] via-[#F0D5C8] to-[#F6E4DC] border-y border-[#EAD2C6]">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 py-10 flex flex-col md:flex-row items-center justify-between gap-6 text-center md:text-left">
          <div className="max-w-2xl space-y-2">
            <p className="font-cormorant text-xl text-[#8A5A63]">Made just for you</p>
            <h3 className="font-cormorant text-3xl sm:text-4xl text-[#3B0F1E]">Imagine it. We will create it.</h3>
            <p className="text-xs sm:text-sm text-[#6B4A4F] leading-relaxed">
              Tell us your dream dress &mdash; colour, fabric, style, even a picture you love &mdash; and our designers will craft it. Rent it for your event or own it forever.
            </p>
          </div>
          <button type="button" onClick={() => openCustomOrder(null)} className="inline-flex items-center gap-2 px-7 py-3.5 bg-[#3B0F1E] text-[#E9D2A3] text-[11px] font-bold uppercase tracking-[0.15em] shadow-lg hover:bg-[#5E0F27] transition cursor-pointer shrink-0">
            <Scissors className="w-4 h-4" /> Request a Custom Dress
          </button>
        </div>
      </section>

      {/* Collection */}
      <section id="rsp-collection" className="max-w-7xl w-full mx-auto px-4 sm:px-8 py-10 sm:py-14 space-y-6 flex-1">
        <div className="text-center space-y-1">
          <p className="font-cormorant text-xl text-[#8A5A63]">Browse &amp; Book</p>
          <h3 className="font-cormorant text-4xl text-[#3B0F1E]">The Collection</h3>
          <div className="w-10 h-px bg-[#B58A4A] mx-auto" />
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9C7F7B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search dress name, colour, fabric or code..."
              className="w-full rounded-full border border-[#E3C9BC] bg-white pl-10 pr-4 py-2.5 text-xs text-[#3B0F1E] placeholder-[#9C7F7B] focus:border-[#B58A4A] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1 bg-white p-1 rounded-full border border-[#E3C9BC] text-xs self-start sm:self-auto">
            {(['all', 'rental', 'sale'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`px-3.5 py-1.5 rounded-full font-semibold transition cursor-pointer ${modeFilter === m ? 'bg-[#3B0F1E] text-[#E9D2A3]' : 'text-[#6B4A4F] hover:text-[#3B0F1E]'}`}
              >
                {m === 'all' ? 'All' : m === 'rental' ? 'For Rent' : 'For Sale'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap gap-2 justify-center">
          {DRESS_QUICK_FILTERS.map((flt) => (
            <button
              key={flt.id}
              type="button"
              onClick={() => setDressFilter(flt.id)}
              className={`px-4 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${dressFilter === flt.id ? 'bg-[#3B0F1E] text-[#E9D2A3]' : 'bg-white/70 border border-[#E3C9BC] text-[#5E0F27] hover:border-[#B58A4A]'}`}
            >
              {flt.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-16 text-center text-xs text-[#8A5A63]">Loading {effectiveCatalog.businessName} catalog...</div>
        ) : filteredDresses.length === 0 ? (
          <div className="py-16 text-center text-xs text-[#8A5A63] border border-[#EAD2C6] bg-white/60 rounded-xl">No dresses matched your search.</div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
            {filteredDresses.map((dress) => (
              <div
                key={dress.id}
                onClick={() => openDress(dress)}
                className="group bg-white border border-[#EAD2C6] rounded-xl overflow-hidden hover:border-[#B58A4A] hover:shadow-xl transition cursor-pointer flex flex-col justify-between"
              >
                <div>
                  <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#F6E4DC]">
                    <CloudImage src={dress.images?.[0]} alt={dress.name} fallbackText={dress.name} className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
                    {showAvailability && (
                      <span className={`absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${dress.status === 'available' ? 'bg-[#3B0F1E]/90 text-[#E9D2A3]' : 'bg-white/90 text-[#8A5A63]'}`}>
                        {(dress as any).availableOn
                          ? (dress as any).availableOn === 'ask'
                            ? 'Unavailable · WhatsApp karein'
                            : `Available from ${new Date((dress as any).availableOn + 'T00:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`
                          : dress.status === 'available' ? 'Available' : dress.status}
                      </span>
                    )}
                  </div>
                  <div className="p-3 sm:p-4 space-y-1 text-center">
                    <p className="text-[10px] uppercase tracking-[0.2em] text-[#B58A4A]">{dress.category}</p>
                    <h3 className="font-cormorant text-lg sm:text-xl text-[#3B0F1E] line-clamp-1">{dress.name}</h3>
                    <p className="text-[11px] text-[#8A5A63] line-clamp-1">{dress.color} • {dress.fabric} • Size {dress.size}</p>
                  </div>
                </div>
                <div className="px-3 sm:px-4 pb-4 flex flex-col items-center gap-2">
                  {showPrices ? (
                    <div className="text-xs text-center">
                      {dress.availableFor !== 'sale_only' && <p className="text-[#5E0F27] font-bold">Rent: {formatPKR(dress.defaultRentalPrice)}</p>}
                      {dress.availableFor !== 'rental_only' && dress.defaultSellingPrice > 0 && <p className="text-[10px] text-[#8A5A63]">Buy: {formatPKR(dress.defaultSellingPrice)}</p>}
                    </div>
                  ) : (
                    <span className="text-[11px] text-[#5E0F27] font-semibold">Price on Inquiry</span>
                  )}
                  <a
                    href={buildWhatsappInquiry(dress)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    className={darkOutlineBtn}
                  >
                    <MessageCircle className="w-3 h-3" /> Inquire
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* New arrivals */}
      {newArrivals.length > 0 && (
        <section className="bg-[#F6E4DC] border-t border-[#EAD2C6] py-10 sm:py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-6">
            <div className="text-center space-y-1">
              <p className="font-cormorant text-xl text-[#8A5A63]">Just Added</p>
              <h3 className="font-cormorant text-4xl text-[#3B0F1E]">New Arrivals</h3>
              <div className="w-10 h-px bg-[#B58A4A] mx-auto" />
            </div>
            <div className="grid grid-cols-3 md:grid-cols-6 gap-3 sm:gap-4">
              {newArrivals.map((d) => (
                <button key={d.id} type="button" onClick={() => openDress(d)} className="group text-center cursor-pointer">
                  <div className="aspect-[3/4] overflow-hidden rounded-lg border border-[#E3C9BC] bg-white">
                    <CloudImage src={d.images?.[0]} alt={d.name} fallbackText={d.name} className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#3B0F1E] font-semibold line-clamp-1">{d.name}</p>
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* How it works */}
      <section className="bg-[#FBF1EC] py-10 border-t border-[#EAD2C6]">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 grid grid-cols-1 sm:grid-cols-3 gap-6 text-center">
          {[
            ['Choose', 'Browse the collection or design your own dress.'],
            ['Book on WhatsApp', 'Rent or buy in a few taps, we reply personally.'],
            ['Visit & Fit', 'Custom fitting & matching accessories at our showroom.'],
          ].map(([t, d]) => (
            <div key={t} className="space-y-1.5">
              <Sparkles className="w-4 h-4 text-[#B58A4A] mx-auto" />
              <h4 className="font-cormorant text-2xl text-[#3B0F1E]">{t}</h4>
              <p className="text-xs text-[#6B4A4F] leading-relaxed">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="bg-[#3B0F1E] py-9 px-4 sm:px-8 text-xs text-[#E4D3CE]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-start sm:items-center gap-5">
          <div className="space-y-1.5">
            <h4 className="font-cormorant text-2xl text-[#E9D2A3]">{effectiveCatalog.businessName}</h4>
            {effectiveCatalog.address && (
              <p className="flex items-center gap-1.5 text-[11px]"><MapPin className="w-3.5 h-3.5 text-[#D9B97A] shrink-0" /><span>{effectiveCatalog.address}</span></p>
            )}
            {effectiveCatalog.phone && (
              <p className="flex items-center gap-1.5 text-[11px]"><Phone className="w-3.5 h-3.5 text-[#D9B97A] shrink-0" /><span>{effectiveCatalog.phone}</span></p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {effectiveCatalog.socialLinks?.instagram && (
              <a href={effectiveCatalog.socialLinks.instagram} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D9B97A]/50 hover:bg-[#D9B97A]/15">
                <Instagram className="w-3.5 h-3.5 text-[#D9B97A]" /><span>Instagram</span>
              </a>
            )}
            {effectiveCatalog.socialLinks?.facebook && (
              <a href={effectiveCatalog.socialLinks.facebook} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[#D9B97A]/50 hover:bg-[#D9B97A]/15">
                <Facebook className="w-3.5 h-3.5 text-[#D9B97A]" /><span>Facebook</span>
              </a>
            )}
          </div>
        </div>
      </footer>

      {/* Dress detail modal */}
      {selectedDress && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#16080D]/80 backdrop-blur-sm p-3 sm:p-4" onClick={() => setSelectedDress(null)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-xl border border-[#D9B97A]/60 bg-[#FBF1EC] p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#EAD2C6]">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#B58A4A] font-bold">{selectedDress.category} • {selectedDress.subcategory}</p>
                <h3 className="font-cormorant text-3xl text-[#3B0F1E] leading-tight">{selectedDress.name}</h3>
              </div>
              <button type="button" onClick={() => setSelectedDress(null)} className="p-1.5 text-[#8A5A63] hover:text-[#3B0F1E] cursor-pointer" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="aspect-[3/4] rounded-lg overflow-hidden border border-[#E3C9BC] bg-white">
                  <CloudImage src={selectedDress.images?.[activePhotoIdx] || selectedDress.images?.[0]} alt={selectedDress.name} className="w-full h-full object-cover" />
                </div>
                {(selectedDress.images?.length || 0) > 1 && (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {selectedDress.images.map((img, idx) => (
                      <button key={idx} type="button" onClick={() => setActivePhotoIdx(idx)} className={`w-14 h-16 rounded-md overflow-hidden border shrink-0 cursor-pointer ${activePhotoIdx === idx ? 'border-[#B58A4A]' : 'border-[#E3C9BC] opacity-70'}`}>
                        <CloudImage src={img} alt={`${selectedDress.name} ${idx + 1}`} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    ['Colour', selectedDress.color || 'Signature'],
                    ['Size', selectedDress.size],
                    ['Fabric', selectedDress.fabric || 'Designer Couture'],
                    ['Code', selectedDress.sku || selectedDress.id],
                  ].map(([k, v]) => (
                    <div key={k} className="p-2.5 rounded-lg bg-white border border-[#EAD2C6]">
                      <span className="text-[10px] text-[#8A5A63] block">{k}</span>
                      <strong className="text-[#3B0F1E]">{v}</strong>
                    </div>
                  ))}
                </div>

                {selectedDress.description && <p className="text-[#6B4A4F] leading-relaxed">{selectedDress.description}</p>}

                {showPrices && (
                  <div className="p-3 rounded-lg border border-[#D9B97A]/60 bg-[#F6E4DC] space-y-1">
                    {selectedDress.availableFor !== 'sale_only' && (
                      <div className="flex justify-between"><span className="text-[#6B4A4F]">Rental Fee:</span><strong className="text-[#5E0F27]">{formatPKR(selectedDress.defaultRentalPrice)}</strong></div>
                    )}
                    {selectedDress.availableFor !== 'rental_only' && selectedDress.defaultSellingPrice > 0 && (
                      <div className="flex justify-between"><span className="text-[#6B4A4F]">Purchase Price:</span><strong className="text-[#3B0F1E]">{formatPKR(selectedDress.defaultSellingPrice)}</strong></div>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-1.5 text-[11px] text-[#5E0F27]">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-[#B58A4A]" />
                  <span>Custom fitting &amp; matching accessories included at showroom</span>
                </div>

                <div className="grid grid-cols-1 gap-2 pt-1">
                  {selectedDress.availableFor !== 'sale_only' && (
                    <a href={buildWhatsappInquiry(selectedDress, 'rent')} target="_blank" rel="noopener noreferrer" className={`${goldBtn} w-full py-3`}>
                      <MessageCircle className="w-4 h-4" /> Book / Rent this Dress
                    </a>
                  )}
                  {selectedDress.availableFor !== 'rental_only' && (
                    <a href={buildWhatsappInquiry(selectedDress, 'buy')} target="_blank" rel="noopener noreferrer" className="w-full py-3 bg-[#3B0F1E] hover:bg-[#5E0F27] text-[#E9D2A3] text-[11px] font-bold uppercase tracking-[0.15em] flex items-center justify-center gap-2 transition shadow">
                      <Tag className="w-4 h-4" /> Buy this Dress
                    </a>
                  )}
                  <button type="button" onClick={() => openCustomOrder(selectedDress)} className={`${darkOutlineBtn} w-full py-2.5`}>
                    <Scissors className="w-3.5 h-3.5" /> Want it customised? Request a similar design
                  </button>
                  {effectiveCatalog.phone && (
                    <a href={`tel:${effectiveCatalog.phone.replace(/[^0-9+]/g, '')}`} className="w-full py-2 text-[#8A5A63] hover:text-[#3B0F1E] text-center text-[11px] font-semibold flex items-center justify-center gap-1.5">
                      <Phone className="w-3.5 h-3.5" /> Call us: {effectiveCatalog.phone}
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Custom dream dress form */}
      {customOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#16080D]/80 backdrop-blur-sm p-3 sm:p-4">
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-xl border border-[#D9B97A]/60 bg-[#FBF1EC] p-4 sm:p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-2 pb-2 border-b border-[#EAD2C6]">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-[#B58A4A] font-bold">Custom Order</p>
                <h3 className="font-cormorant text-3xl text-[#3B0F1E] leading-tight">Design Your Dream Dress</h3>
                {customRef && <p className="text-[11px] text-[#8A5A63] mt-0.5">Inspired by: {customRef.name}</p>}
              </div>
              <button type="button" onClick={() => setCustomOpen(false)} className="p-1.5 text-[#8A5A63] hover:text-[#3B0F1E] cursor-pointer" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1 bg-white p-1 rounded-full border border-[#E3C9BC] text-xs">
              {(['rent', 'buy'] as const).map((m) => (
                <button key={m} type="button" onClick={() => setCustomForm((f) => ({ ...f, mode: m }))} className={`py-2 rounded-full font-semibold transition cursor-pointer ${customForm.mode === m ? 'bg-[#3B0F1E] text-[#E9D2A3]' : 'text-[#6B4A4F] hover:text-[#3B0F1E]'}`}>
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
            <textarea className={`${inputCls} min-h-[96px]`} placeholder="Describe your dream dress: style, embroidery, sleeves, dupatta, anything you imagine... *" value={customForm.notes} onChange={(e) => setCustomForm((f) => ({ ...f, notes: e.target.value }))} />

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-[#5E0F27]">Reference pictures (up to 3)</span>
                {customPhotos.length < 3 && (
                  <label className={darkOutlineBtn}>
                    {customUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImagePlus className="w-3.5 h-3.5" />}
                    <span>{customUploading ? 'Uploading...' : 'Add picture'}</span>
                    <input type="file" accept="image/*" multiple className="hidden" disabled={customUploading} onChange={handleCustomPhotos} />
                  </label>
                )}
              </div>
              {customPhotos.length > 0 && (
                <div className="flex gap-2">
                  {customPhotos.map((u, i) => (
                    <div key={u} className="relative w-16 h-20 rounded-md overflow-hidden border border-[#E3C9BC]">
                      <img src={u} alt={`Reference ${i + 1}`} className="w-full h-full object-cover" />
                      <button type="button" onClick={() => setCustomPhotos((p) => p.filter((x) => x !== u))} className="absolute top-0.5 right-0.5 p-0.5 rounded bg-black/70 text-white cursor-pointer" aria-label="Remove picture">
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {customError && <p className="text-[11px] text-red-700">{customError}</p>}

            <button type="button" onClick={submitCustomOrder} disabled={customUploading} className={`${goldBtn} w-full py-3.5 disabled:opacity-60`}>
              <MessageCircle className="w-4 h-4" /> Send my request on WhatsApp
            </button>
            <p className="text-[10px] text-center text-[#8A5A63]">Your request opens in WhatsApp so we can confirm the design, price and timeline with you directly.</p>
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
