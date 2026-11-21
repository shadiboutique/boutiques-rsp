import React, { useEffect, useMemo, useState } from 'react';
import {
  CoutureAtelierCanvas,
  CoutureCameraPreset,
  CoutureFabricPalette,
  CoutureSilhouetteType,
} from './CoutureAtelierCanvas';
import { Category, Product, Showcase3DConfig } from '../types';
import { CloudImage } from './CloudImage';
import {
  X,
  RotateCw,
  Pause,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Tags,
  Sparkles,
  Settings,
  Wind,
  Layers,
} from 'lucide-react';

interface Couture3DModalProps {
  isOpen: boolean;
  onClose: () => void;
  businessName?: string;
  categories?: Category[];
  products?: Product[];
  showcase3D?: Showcase3DConfig;
  initialCategory?: string;
  initialProductId?: string;
  formatPKR?: (val: number) => string;
  onOpenSettings?: () => void;
}

const FABRIC_SWATCHES: Array<{
  id: CoutureFabricPalette;
  label: string;
  swatchClass: string;
}> = [
  { id: 'crimson', label: 'Royal Crimson', swatchClass: 'bg-[#7A1629]' },
  { id: 'emerald', label: 'Nikkah Emerald', swatchClass: 'bg-[#0E5643]' },
  { id: 'ivory', label: 'Ivory Walima', swatchClass: 'bg-[#DDD0B8]' },
  { id: 'obsidian', label: 'Midnight Zardozi', swatchClass: 'bg-[#1D1F2A]' },
];

const SILHOUETTE_OPTIONS: Array<{ id: CoutureSilhouetteType; label: string }> = [
  { id: 'lehenga', label: 'Bridal Lehenga' },
  { id: 'maxi', label: 'Anarkali Maxi' },
  { id: 'sharara', label: 'Sharara / Gharara' },
  { id: 'suit', label: 'Formal Suit' },
  { id: 'sherwani', label: 'Groom Sherwani' },
];

const CAMERA_PRESETS: Array<{ id: CoutureCameraPreset; label: string }> = [
  { id: 'silhouette', label: 'Full Silhouette' },
  { id: 'detail', label: 'Bodice Detail' },
  { id: 'dramatic', label: 'Atelier Low Angle' },
];

const defaultFormatPKR = (val: number) => `PKR ${(Number(val) || 0).toLocaleString('en-PK')}`;

export const Couture3DModal: React.FC<Couture3DModalProps> = ({
  isOpen,
  onClose,
  businessName = 'BOUTIQUE RSP',
  categories = [],
  products = [],
  showcase3D,
  initialCategory,
  initialProductId,
  formatPKR = defaultFormatPKR,
  onOpenSettings,
}) => {
  const [fabricPalette, setFabricPalette] = useState<CoutureFabricPalette>('crimson');
  const [customSwatchSelected, setCustomSwatchSelected] = useState(false);
  const [silhouetteOverride, setSilhouetteOverride] = useState<CoutureSilhouetteType | null>(null);
  const [cameraPreset, setCameraPreset] = useState<CoutureCameraPreset>('silhouette');
  const [presetSeq, setPresetSeq] = useState(0);
  const [autoRotate, setAutoRotate] = useState(true);
  const [floatingEnabled, setFloatingEnabled] = useState(true);
  const [showFloatingTrio, setShowFloatingTrio] = useState(false);
  const [autoCycle, setAutoCycle] = useState<boolean>(showcase3D?.autoCycleDresses ?? true);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const showPrices = showcase3D?.showPricesIn3D !== false;

  // Resolve connected category names based on Settings -> 3D Atelier Category Connection
  const connectedCategories = useMemo(() => {
    const allNames: string[] = [];
    categories.forEach((c) => {
      if (c.name && !allNames.includes(c.name)) allNames.push(c.name);
    });
    products.forEach((p) => {
      if (p.category && !allNames.includes(p.category)) allNames.push(p.category);
    });

    if (!showcase3D || showcase3D.connectAllCategories !== false) {
      return allNames;
    }

    const selected = (showcase3D.connectedCategories || []).filter((name) =>
      allNames.some((n) => n.toLowerCase() === name.toLowerCase())
    );
    return selected.length > 0 ? selected : allNames;
  }, [categories, products, showcase3D]);

  const [selectedCategory, setSelectedCategory] = useState<string>('');
  const [selectedProductId, setSelectedProductId] = useState<string>('');

  // Sync initial selection when modal opens or connected categories change
  useEffect(() => {
    if (!isOpen) return;
    setAutoCycle(showcase3D?.autoCycleDresses ?? true);
    setCustomSwatchSelected(false);
    setSilhouetteOverride(null);

    if (initialProductId) {
      const targetProd = products.find((p) => p.id === initialProductId);
      if (targetProd) {
        setSelectedCategory(targetProd.category);
        setSelectedProductId(targetProd.id);
        return;
      }
    }

    const preferredCat =
      (initialCategory && connectedCategories.find((c) => c === initialCategory)) ||
      (showcase3D?.defaultCategory &&
        connectedCategories.find((c) => c === showcase3D.defaultCategory)) ||
      connectedCategories[0] ||
      '';

    setSelectedCategory(preferredCat);
    const firstInCat = products.find((p) => p.category === preferredCat) || products[0];
    setSelectedProductId(firstInCat?.id || '');
  }, [isOpen, initialCategory, initialProductId, connectedCategories, products, showcase3D]);

  const categoryDresses = useMemo(() => {
    if (!selectedCategory) return products;
    return products.filter(
      (p) => (p.category || '').toLowerCase() === selectedCategory.toLowerCase()
    );
  }, [products, selectedCategory]);

  const connectedDressesPool = useMemo(() => {
    if (connectedCategories.length === 0) return products;
    const allowed = new Set(connectedCategories.map((c) => c.toLowerCase()));
    const pool = products.filter((p) => allowed.has((p.category || '').toLowerCase()));
    return pool.length > 0 ? pool : products;
  }, [products, connectedCategories]);

  const activeDress = useMemo(() => {
    return (
      categoryDresses.find((p) => p.id === selectedProductId) ||
      categoryDresses[0] ||
      null
    );
  }, [categoryDresses, selectedProductId]);

  const handleSelectCategory = (catName: string) => {
    setSelectedCategory(catName);
    setSilhouetteOverride(null);
    setCustomSwatchSelected(false);
    const first = products.find(
      (p) => (p.category || '').toLowerCase() === catName.toLowerCase()
    );
    setSelectedProductId(first?.id || '');
  };

  const stepDress = (dir: 1 | -1) => {
    const pool = categoryDresses.length > 1 ? categoryDresses : connectedDressesPool;
    if (pool.length === 0) return;
    const idx = pool.findIndex((p) => p.id === (activeDress?.id || selectedProductId));
    const nextIdx = (idx + dir + pool.length) % pool.length;
    const next = pool[nextIdx];
    if (next) {
      setSelectedCategory(next.category);
      setSelectedProductId(next.id);
      setSilhouetteOverride(null);
      setCustomSwatchSelected(false);
    }
  };

  useEffect(() => {
    if (!isOpen || !autoCycle || connectedDressesPool.length <= 1) return;
    const intervalMs = Math.max(3500, (showcase3D?.cycleIntervalSeconds || 6) * 1000);
    const timer = window.setInterval(() => {
      const idx = connectedDressesPool.findIndex((p) => p.id === selectedProductId);
      const next =
        connectedDressesPool[(idx + 1 + connectedDressesPool.length) % connectedDressesPool.length];
      if (next) {
        setSelectedCategory(next.category);
        setSelectedProductId(next.id);
        setSilhouetteOverride(null);
        setCustomSwatchSelected(false);
      }
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isOpen, autoCycle, connectedDressesPool, selectedProductId, showcase3D?.cycleIntervalSeconds]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key.toLowerCase() === 'h') setDockCollapsed((v) => !v);
      if (e.key === 'ArrowRight') stepDress(1);
      if (e.key === 'ArrowLeft') stepDress(-1);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (!isOpen) return null;

  const activeCategoryLabel = activeDress?.category || selectedCategory || 'BRIDAL COUTURE';
  const activeDressTitle = activeDress?.name || undefined;
  const activeDressSubtitle = activeDress
    ? showPrices
      ? `${activeDress.sku || activeDress.color || 'Couture'} · ${
          activeDress.availableFor === 'sale_only'
            ? `Buy ${formatPKR(activeDress.defaultSellingPrice)}`
            : `Rent ${formatPKR(activeDress.defaultRentalPrice)}`
        }`
      : `${activeDress.sku || activeDress.color || 'Couture'} · Size ${activeDress.size}`
    : undefined;

  return (
    <div className="fixed inset-0 z-50 bg-[#08090C] text-[#EDE8DF] overflow-hidden select-none">
      {/* Full-Viewport 3D Atelier Canvas */}
      <div className="absolute inset-0">
        <CoutureAtelierCanvas
          variant="showcase"
          fabricPalette={fabricPalette}
          dressColor={customSwatchSelected ? undefined : activeDress?.color}
          dressCategory={activeCategoryLabel}
          silhouetteOverride={silhouetteOverride}
          dressTitle={activeDressTitle}
          dressSubtitle={activeDressSubtitle}
          dressImageUrl={activeDress?.images?.[0]}
          autoRotate={autoRotate}
          floatingEnabled={floatingEnabled}
          showFloatingTrio={showFloatingTrio}
          cameraPreset={cameraPreset}
          presetSeq={presetSeq}
          interactive
        />
      </div>

      {/* Top Bar Overlay */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-3 p-4 sm:p-6">
        <div className="pointer-events-auto max-w-md rounded-xl border border-[#C5A85C]/30 bg-[#101116]/90 px-4 py-2.5 shadow-xl space-y-0.5">
          <span className="block text-[10px] font-bold uppercase tracking-[0.22em] text-[#C5A85C] font-cinzel">
            {businessName} · 3D Floating Couture Atelier
          </span>
          <h2 className="text-sm sm:text-base font-bold font-cinzel text-white truncate">
            {activeDress ? activeDress.name : 'Interactive Floating Dress Showcase'}
          </h2>
          <p className="text-[11px] text-zinc-400">
            {activeDress
              ? `${activeCategoryLabel}${activeDress.color ? ` · ${activeDress.color}` : ''}${
                  showPrices ? ` · Rent ${formatPKR(activeDress.defaultRentalPrice)}` : ''
                }`
              : 'Drag to rotate 360° · Scroll to zoom · Press H to toggle controls'}
          </p>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {onOpenSettings && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenSettings();
              }}
              className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 rounded-xl border border-[#C5A85C]/40 bg-[#121318]/95 hover:border-[#C5A85C] text-xs font-bold text-[#DFCA95] shadow-xl transition cursor-pointer whitespace-nowrap shrink-0"
              title="Configure connected categories for 3D Animation in Settings"
            >
              <Settings className="w-3.5 h-3.5 text-[#C5A85C]" />
              <span>Category Settings</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl border border-zinc-700 bg-[#121318]/95 hover:border-[#C5A85C] text-xs font-bold text-zinc-200 hover:text-white shadow-xl transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <X className="w-4 h-4 text-[#C5A85C]" />
            <span>Close</span>
          </button>
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div
        className={`pointer-events-none absolute inset-x-0 bottom-4 z-10 flex flex-col items-center px-3 transition-transform duration-300 ${
          dockCollapsed ? 'translate-y-[calc(100%-34px)]' : 'translate-y-0'
        }`}
      >
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="pointer-events-auto -mb-px relative z-20 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-t-xl border border-b-0 border-[#C5A85C]/40 bg-[#121318] text-[11px] font-semibold text-[#DFCA95] hover:text-white cursor-pointer shadow-md"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Couture &amp; Float Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        <div className="pointer-events-auto w-full max-w-5xl rounded-2xl border border-[#C5A85C]/40 bg-[#121318]/95 p-3 sm:px-4 sm:py-3 shadow-2xl space-y-2.5">
          {/* Row 1: Floating Silhouette Switcher + Connected Categories */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#C5A85C] shrink-0 mr-0.5">
                Dress Style:
              </span>
              {SILHOUETTE_OPTIONS.map((sil) => {
                const isSelected = silhouetteOverride === sil.id;
                return (
                  <button
                    key={sil.id}
                    type="button"
                    onClick={() =>
                      setSilhouetteOverride((prev) => (prev === sil.id ? null : sil.id))
                    }
                    className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'border-[#C5A85C] bg-[#C5A85C] text-black font-bold shadow'
                        : 'border-zinc-800 bg-[#191A20] text-zinc-300 hover:border-[#C5A85C]/50 hover:text-white'
                    }`}
                  >
                    {sil.label}
                  </button>
                );
              })}
            </div>

            {connectedCategories.length > 0 && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-zinc-400 shrink-0 mr-0.5">
                  <Tags className="w-3 h-3 text-[#C5A85C]" />
                  <span>Category:</span>
                </span>
                {connectedCategories.map((catName) => {
                  const count = products.filter(
                    (p) => (p.category || '').toLowerCase() === catName.toLowerCase()
                  ).length;
                  const isSelected =
                    !silhouetteOverride && selectedCategory.toLowerCase() === catName.toLowerCase();
                  return (
                    <button
                      key={catName}
                      type="button"
                      onClick={() => handleSelectCategory(catName)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                        isSelected
                          ? 'border-[#C5A85C] bg-[#C5A85C]/20 text-[#DFCA95]'
                          : 'border-zinc-800 bg-[#191A20] text-zinc-300 hover:border-[#C5A85C]/50 hover:text-white'
                      }`}
                    >
                      {catName} ({count})
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Row 2: Dresses in Selected Category Carousel */}
          {categoryDresses.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stepDress(-1)}
                className="p-2 rounded-xl border border-zinc-800 bg-[#191A20] hover:border-[#C5A85C] text-zinc-300 hover:text-white cursor-pointer shrink-0"
                title="Previous Dress"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex-1 flex items-center gap-2 overflow-x-auto pb-0.5">
                {categoryDresses.map((dress) => {
                  const isActive = activeDress?.id === dress.id;
                  return (
                    <button
                      key={dress.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(dress.category);
                        setSelectedProductId(dress.id);
                        setSilhouetteOverride(null);
                        setCustomSwatchSelected(false);
                      }}
                      className={`flex items-center gap-2.5 min-h-[46px] px-2.5 py-1 rounded-xl border text-left transition cursor-pointer shrink-0 max-w-[230px] ${
                        isActive
                          ? 'border-[#C5A85C] bg-[#C5A85C]/15 shadow'
                          : 'border-zinc-800 bg-[#191A20] hover:border-zinc-600'
                      }`}
                    >
                      <div className="w-8 h-9 rounded-lg overflow-hidden border border-zinc-700 bg-black shrink-0">
                        <CloudImage
                          src={dress.images?.[0]}
                          alt={dress.name}
                          fallbackText={dress.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="min-w-0">
                        <p
                          className={`text-[11px] font-bold truncate ${
                            isActive ? 'text-[#F1D78A]' : 'text-white'
                          }`}
                        >
                          {dress.name}
                        </p>
                        <p className="text-[10px] text-zinc-400 truncate">
                          {dress.color || dress.fabric || 'Signature'}
                          {showPrices ? ` · ${formatPKR(dress.defaultRentalPrice)}` : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => stepDress(1)}
                className="p-2 rounded-xl border border-zinc-800 bg-[#191A20] hover:border-[#C5A85C] text-zinc-300 hover:text-white cursor-pointer shrink-0"
                title="Next Dress"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Row 3: Silk Palette + Camera Presets + Floating & Trio Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-zinc-800/80">
            <div className="flex flex-wrap items-center gap-1.5">
              {FABRIC_SWATCHES.map((sw) => {
                const isSelected = (!activeDress || customSwatchSelected) && fabricPalette === sw.id;
                return (
                  <button
                    key={sw.id}
                    type="button"
                    onClick={() => {
                      setFabricPalette(sw.id);
                      setCustomSwatchSelected(true);
                    }}
                    className={`inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-xl border text-[11px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'border-[#C5A85C] bg-[#C5A85C]/20 text-[#DFCA95]'
                        : 'border-zinc-800 bg-[#191A20] text-zinc-300 hover:border-zinc-600'
                    }`}
                  >
                    <span className={`w-2.5 h-2.5 rounded-full border border-white/30 ${sw.swatchClass}`} />
                    <span>{sw.label}</span>
                  </button>
                );
              })}

              {CAMERA_PRESETS.map((cp) => (
                <button
                  key={cp.id}
                  type="button"
                  onClick={() => {
                    setCameraPreset(cp.id);
                    setPresetSeq((n) => n + 1);
                  }}
                  className={`min-h-[34px] px-3 py-1 rounded-xl border text-[11px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    cameraPreset === cp.id
                      ? 'border-[#C5A85C] bg-[#C5A85C] text-black font-bold'
                      : 'border-zinc-800 bg-[#191A20] text-zinc-300 hover:text-white'
                  }`}
                >
                  {cp.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setFloatingEnabled((v) => !v)}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-xl border text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  floatingEnabled
                    ? 'border-[#C5A85C] bg-[#C5A85C]/20 text-[#DFCA95]'
                    : 'border-zinc-700 bg-[#191A20] text-zinc-300 hover:border-[#C5A85C]'
                }`}
              >
                <Wind className="w-3.5 h-3.5" />
                <span>{floatingEnabled ? 'Floating: ON' : 'Floating: OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowFloatingTrio((v) => !v)}
                className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-xl border text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                  showFloatingTrio
                    ? 'border-[#C5A85C] bg-[#C5A85C]/20 text-[#DFCA95]'
                    : 'border-zinc-700 bg-[#191A20] text-zinc-300 hover:border-[#C5A85C]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{showFloatingTrio ? 'Floating Trio' : 'Show Trio'}</span>
              </button>

              {connectedDressesPool.length > 1 && (
                <button
                  type="button"
                  onClick={() => setAutoCycle((v) => !v)}
                  className={`inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-xl border text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    autoCycle
                      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                      : 'border-zinc-700 bg-[#191A20] text-zinc-300 hover:border-[#C5A85C]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{autoCycle ? 'Auto-Cycling Dresses' : 'Cycle Dresses'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setAutoRotate((v) => !v)}
                className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-xl border border-zinc-700 bg-[#191A20] hover:border-[#C5A85C] text-[11px] font-semibold text-zinc-200 cursor-pointer whitespace-nowrap shrink-0"
              >
                {autoRotate ? (
                  <>
                    <Pause className="w-3.5 h-3.5 text-[#C5A85C]" />
                    <span>Pause Spin</span>
                  </>
                ) : (
                  <>
                    <RotateCw className="w-3.5 h-3.5 text-[#C5A85C]" />
                    <span>Auto Spin</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
