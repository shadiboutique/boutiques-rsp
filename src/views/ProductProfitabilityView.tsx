import React, { useMemo, useState } from 'react';
import { useBoutique } from '../context/BoutiqueContext';
import { downloadProductProfitabilityPdf } from '../lib/pdfExportUtils';
import {
  createInitialReportPeriod,
  downloadCsvFile,
  getKarachiDateString,
  matchesReportPeriod,
  resolveReportPeriodBounds,
} from '../lib/dateUtils';
import { ReportPeriodFilterBar } from '../components/ReportPeriodFilterBar';
import {
  DollarSign,
  Search,
  Eye,
  EyeOff,
  FileText,
  Download,
} from 'lucide-react';

export const ProductProfitabilityView: React.FC = () => {
  const {
    products,
    bookings,
    sales,
    payments,
    formatPKR,
    currentUser,
    language,
    settings,
  } = useBoutique();

  const todayStr = getKarachiDateString();
  const currentYearStr = todayStr.slice(0, 4);

  const [search, setSearch] = useState('');
  const [showPurchaseCosts, setShowPurchaseCosts] = useState(currentUser.role === 'owner');
  const [periodState, setPeriodState] = useState(() => createInitialReportPeriod('all'));

  const availableYears = useMemo(() => {
    const yrs = new Set<string>([currentYearStr, '2025', '2026', '2027']);
    payments.forEach((p) => p.date && yrs.add(p.date.slice(0, 4)));
    bookings.forEach((b) => b.createdAt && yrs.add(b.createdAt.slice(0, 4)));
    sales.forEach((s) => s.saleDate && yrs.add(s.saleDate.slice(0, 4)));
    return Array.from(yrs).filter((y) => /^\d{4}$/.test(y)).sort().reverse();
  }, [payments, bookings, sales, currentYearStr]);

  const periodBounds = useMemo(() => resolveReportPeriodBounds(periodState), [periodState]);
  const isAllTime = periodState.mode === 'all';

  // Compute period-filtered metrics per product when not on 'all'
  const productMetricsMap = useMemo(() => {
    const map = new Map<
      string,
      { rentals: number; rentalRev: number; salesRev: number; maint: number }
    >();
    products.forEach((p) => {
      map.set(p.id, {
        rentals: isAllTime ? p.rentalCount : 0,
        rentalRev: isAllTime ? p.totalRentalRevenue : 0,
        salesRev: isAllTime ? p.totalSalesRevenue : 0,
        maint: p.maintenanceCosts,
      });
    });

    if (isAllTime) return map;

    const bookingById = new Map(bookings.map((b) => [b.id, b]));
    const saleById = new Map(sales.map((s) => [s.id, s]));

    // Count bookings in period per product
    bookings.forEach((b) => {
      if (!matchesReportPeriod(b.createdAt, periodState)) return;
      if (b.items && b.items.length > 0) {
        b.items.forEach((it) => {
          const entry = map.get(it.productId);
          if (entry) entry.rentals += it.quantity || 1;
        });
      } else if (b.productId) {
        const entry = map.get(b.productId);
        if (entry) entry.rentals += b.quantity || 1;
      }
    });

    // Attribute payments in period to products
    payments.forEach((pay) => {
      if (!matchesReportPeriod(pay.date, periodState)) return;

      if (
        pay.bookingId &&
        ['advance', 'remaining_rental', 'late_fee', 'damage_deduction'].includes(pay.type)
      ) {
        const b = bookingById.get(pay.bookingId);
        if (!b) return;
        if (b.items && b.items.length > 0) {
          const totalLinePrice = b.items.reduce(
            (s, it) => s + (it.negotiatedRentalPrice || 0) * (it.quantity || 1),
            0
          );
          b.items.forEach((it) => {
            const entry = map.get(it.productId);
            if (!entry) return;
            const share =
              totalLinePrice > 0
                ? ((it.negotiatedRentalPrice || 0) * (it.quantity || 1)) / totalLinePrice
                : 1 / b.items!.length;
            entry.rentalRev += Math.round(pay.amount * share);
          });
        } else if (b.productId) {
          const entry = map.get(b.productId);
          if (entry) entry.rentalRev += pay.amount;
        }
      }

      if (pay.saleId && ['sale_full', 'sale_partial'].includes(pay.type)) {
        const s = saleById.get(pay.saleId);
        if (s?.productId) {
          const entry = map.get(s.productId);
          if (entry) entry.salesRev += pay.amount;
        }
      }
    });

    return map;
  }, [products, bookings, sales, payments, periodState, isAllTime]);

  const filteredProducts = products.filter(
    (p) =>
      p.name.toLowerCase().includes(search.toLowerCase()) ||
      p.category.toLowerCase().includes(search.toLowerCase()) ||
      p.subcategory.toLowerCase().includes(search.toLowerCase())
  );

  // Catalog totals respecting selected period
  const totalPurchaseInvested = products.reduce((sum, p) => sum + p.purchasePrice, 0);
  const totalRevenueGenerated = products.reduce((sum, p) => {
    const m = productMetricsMap.get(p.id);
    return sum + (m ? m.rentalRev + m.salesRev : p.totalRentalRevenue + p.totalSalesRevenue);
  }, 0);
  const totalMaintenanceCosts = products.reduce((sum, p) => sum + p.maintenanceCosts, 0);
  const netCatalogProfit =
    totalRevenueGenerated - totalPurchaseInvested - totalMaintenanceCosts;
  const overallROI = Math.round(
    (totalRevenueGenerated / (totalPurchaseInvested || 1)) * 100
  );

  const exportRowsProducts = useMemo(() => {
    return filteredProducts.map((p) => {
      const m = productMetricsMap.get(p.id);
      if (!m || isAllTime) return p;
      return {
        ...p,
        rentalCount: m.rentals,
        totalRentalRevenue: m.rentalRev,
        totalSalesRevenue: m.salesRev,
      };
    });
  }, [filteredProducts, productMetricsMap, isAllTime]);

  return (
    <div className="space-y-6">
      {/* Title */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-4 border-b border-zinc-800 gap-3">
        <div>
          <div className="flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-[#D4AF37]" />
            <h2 className="text-xl font-bold font-cinzel text-white">
              {language === 'ur' ? 'ملبوسات کی منافع بخشی و لاگت (ROI)' : 'Product Profitability & ROI'}
            </h2>
          </div>
          <p className="text-xs text-zinc-400">
            Analyze garment purchase cost, rental cycles, revenue, maintenance &amp; ROI across Daily, Weekly, Monthly, Quarterly, Yearly, or All-Time windows.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const rows: unknown[][] = [
                [`${settings.businessName || 'BOUTIQUE RSP'} - PRODUCT PROFITABILITY & ROI`],
                ['Period', periodBounds.label],
                ['Generated Date (PKT)', todayStr],
                [],
                [
                  'Garment Name',
                  'Category',
                  'Subcategory',
                  'Rentals',
                  'Purchase Cost',
                  'Total Revenue',
                  'Maintenance',
                  'Net Profit',
                  'ROI %',
                ],
                ...exportRowsProducts.map((p) => {
                  const totalRev = p.totalRentalRevenue + p.totalSalesRevenue;
                  const netProfit = totalRev - (p.purchasePrice + p.maintenanceCosts);
                  const roi = Math.round((totalRev / (p.purchasePrice || 1)) * 100);
                  return [
                    p.name,
                    p.category,
                    p.subcategory,
                    p.rentalCount,
                    showPurchaseCosts ? p.purchasePrice : 'HIDDEN',
                    totalRev,
                    p.maintenanceCosts,
                    showPurchaseCosts ? netProfit : 'HIDDEN',
                    `${roi}%`,
                  ];
                }),
              ];
              const brandSlug = (settings.businessName || 'boutique-rsp')
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '');
              downloadCsvFile(
                `${brandSlug || 'boutique-rsp'}-product-roi-${periodBounds.slug}.csv`,
                rows
              );
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-semibold text-zinc-200 hover:text-white hover:border-[#D4AF37] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            onClick={() =>
              downloadProductProfitabilityPdf({
                products: exportRowsProducts,
                settings,
                showPurchaseCosts,
                periodLabel: periodBounds.label,
              })
            }
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#D4AF37]/50 bg-[#18191D] text-xs font-bold text-[#F1D78A] hover:bg-[#D4AF37]/15 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Export PDF</span>
          </button>

          {currentUser.role === 'owner' && (
            <button
              type="button"
              onClick={() => setShowPurchaseCosts(!showPurchaseCosts)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-zinc-700 bg-zinc-900 text-xs font-semibold text-zinc-200 hover:text-white hover:border-[#D4AF37] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              {showPurchaseCosts ? (
                <EyeOff className="w-3.5 h-3.5 text-zinc-400" />
              ) : (
                <Eye className="w-3.5 h-3.5 text-[#D4AF37]" />
              )}
              <span>{showPurchaseCosts ? 'Hide Purchase Costs' : 'Show Purchase Costs'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Unified Period Filter Bar */}
      <ReportPeriodFilterBar
        value={periodState}
        onChange={setPeriodState}
        availableYears={availableYears}
        allowAllTime={true}
        summaryText={`${filteredProducts.length} dress(es)`}
      />

      {/* Catalog Investment Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5">
          <span className="text-xs uppercase font-bold text-zinc-400 font-cinzel block mb-1">
            Total Purchase Capital
          </span>
          <p className="text-2xl font-black text-white font-cinzel tabular-nums">
            {showPurchaseCosts ? formatPKR(totalPurchaseInvested) : '••••••••'}
          </p>
          <span className="text-[11px] text-zinc-500">Asset inventory acquisition</span>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5">
          <span className="text-xs uppercase font-bold text-zinc-400 font-cinzel block mb-1">
            {isAllTime ? 'Total Revenue Generated' : 'Period Revenue Generated'}
          </span>
          <p className="text-2xl font-black text-[#F1D78A] font-cinzel tabular-nums">
            {formatPKR(totalRevenueGenerated)}
          </p>
          <span className="text-[11px] text-zinc-500">Rental cycles + direct sales</span>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5">
          <span className="text-xs uppercase font-bold text-zinc-400 font-cinzel block mb-1">
            Net Catalog Profit
          </span>
          <p
            className={`text-2xl font-black font-cinzel tabular-nums ${
              netCatalogProfit >= 0 ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {formatPKR(netCatalogProfit)}
          </p>
          <span className="text-[11px] text-zinc-500">After purchase recovery</span>
        </div>

        <div className="rounded-2xl border border-zinc-800 bg-[#141414] p-5">
          <span className="text-xs uppercase font-bold text-zinc-400 font-cinzel block mb-1">
            Catalog Recovery / ROI
          </span>
          <p className="text-2xl font-black text-amber-300 font-cinzel tabular-nums">{overallROI}%</p>
          <span className="text-[11px] text-zinc-500">Asset return multiple</span>
        </div>
      </div>

      {/* Search Bar */}
      <div className="relative w-full sm:w-80">
        <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by dress name, fabric..."
          className="w-full rounded-xl border border-zinc-800 bg-[#161616] pl-9 pr-3 py-2 text-xs text-zinc-200 placeholder-zinc-500 focus:border-[#D4AF37] focus:outline-none"
        />
      </div>

      {/* Product Profitability Matrix Table */}
      <div className="rounded-2xl border border-zinc-800 bg-[#141414] overflow-hidden shadow-xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1A1A1A] text-[#F1D78A] uppercase font-cinzel text-[11px] border-b border-zinc-800">
              <tr>
                <th className="p-3.5">Garment Details</th>
                <th className="p-3.5 text-center">Rental Cycles</th>
                <th className="p-3.5 text-right">Purchase Cost</th>
                <th className="p-3.5 text-right">
                  {isAllTime ? 'Rental Revenue' : 'Period Revenue'}
                </th>
                <th className="p-3.5 text-right">Maintenance</th>
                <th className="p-3.5 text-right">Estimated Net Profit</th>
                <th className="p-3.5 text-center">ROI %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/80">
              {exportRowsProducts.map((p) => {
                const totalRev = p.totalRentalRevenue + p.totalSalesRevenue;
                const netProfit = totalRev - (p.purchasePrice + p.maintenanceCosts);
                const roi = Math.round((totalRev / (p.purchasePrice || 1)) * 100);

                return (
                  <tr key={p.id} className="hover:bg-[#1A1A1A]/50">
                    <td className="p-3.5">
                      <div className="flex items-center gap-3">
                        <img
                          src={
                            p.images[0] ||
                            'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=200&q=80'
                          }
                          alt={p.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 object-cover rounded-lg border border-zinc-700"
                        />
                        <div>
                          <p className="font-bold text-white">{p.name}</p>
                          <span className="text-[10px] text-[#D4AF37] font-cinzel">
                            {p.category} · {p.subcategory}
                          </span>
                        </div>
                      </div>
                    </td>

                    <td className="p-3.5 text-center">
                      <span className="font-bold font-mono tabular-nums text-zinc-200">
                        {p.rentalCount} Rented
                      </span>
                    </td>

                    <td className="p-3.5 text-right font-mono tabular-nums font-medium text-zinc-400">
                      {showPurchaseCosts ? formatPKR(p.purchasePrice) : '••••••••'}
                    </td>

                    <td className="p-3.5 text-right font-bold tabular-nums text-[#F1D78A]">
                      {formatPKR(totalRev)}
                    </td>

                    <td className="p-3.5 text-right tabular-nums text-rose-400">
                      {formatPKR(p.maintenanceCosts)}
                    </td>

                    <td
                      className={`p-3.5 text-right font-bold text-sm tabular-nums ${
                        netProfit >= 0 ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {showPurchaseCosts
                        ? netProfit >= 0
                          ? `+${formatPKR(netProfit)}`
                          : formatPKR(netProfit)
                        : '••••••••'}
                    </td>

                    <td className="p-3.5 text-center">
                      <span
                        className={`font-bold font-mono tabular-nums ${
                          roi >= 100 ? 'text-emerald-300' : 'text-amber-300'
                        }`}
                      >
                        {roi}%
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
