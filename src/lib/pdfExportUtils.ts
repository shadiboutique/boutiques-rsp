import { jsPDF } from 'jspdf';
import {
  Booking,
  Expense,
  Payment,
  Product,
  ShopSettings,
} from '../types';
import { getKarachiDateString } from './dateUtils';

function cleanPdfText(input: unknown): string {
  return String(input ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u2192/g, '->')
    .replace(/\u2713/g, '[OK]')
    .replace(/[^\x20-\x7E\n\r]/g, '');
}

function pkr(amount: number): string {
  const num = Number(amount) || 0;
  return `PKR ${Math.round(num).toLocaleString('en-PK')}`;
}

function makeSlug(name: string | undefined): string {
  return (
    (name || 'BOUTIQUE_RSP')
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'BOUTIQUE_RSP'
  );
}

const COLORS = {
  gold: [197, 168, 92] as const,
  darkBg: [16, 17, 21] as const,
  charcoal: [35, 37, 44] as const,
  bodyInk: [32, 34, 40] as const,
  mutedInk: [105, 110, 120] as const,
  zebra: [249, 247, 241] as const,
  border: [215, 212, 204] as const,
  emerald: [16, 130, 88] as const,
  rose: [185, 45, 65] as const,
};

function drawLetterhead(
  doc: jsPDF,
  title: string,
  subtitle: string,
  settings: ShopSettings,
  rightMetaLines: string[]
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const headerH = 26;

  doc.setFillColor(...COLORS.darkBg);
  doc.rect(0, 0, pageWidth, headerH, 'F');
  doc.setFillColor(...COLORS.gold);
  doc.rect(0, headerH, pageWidth, 1.4, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...COLORS.gold);
  doc.text(cleanPdfText(settings.businessName || 'BOUTIQUE RSP'), marginX, 9.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(255, 255, 255);
  doc.text(cleanPdfText(title), marginX, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(210, 210, 215);
  doc.text(cleanPdfText(subtitle), marginX, 21.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(230, 225, 210);
  rightMetaLines.slice(0, 3).forEach((line, i) => {
    doc.text(cleanPdfText(line), pageWidth - marginX, 9.5 + i * 5.2, { align: 'right' });
  });

  return headerH + 6;
}

function drawRecipientAndNoteBanner(
  doc: jsPDF,
  y: number,
  settings: ShopSettings,
  recipientName?: string,
  recipientEmail?: string,
  customNote?: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const usableW = pageWidth - marginX * 2;
  const hasRecipient = Boolean(recipientName?.trim() || recipientEmail?.trim());
  const hasNote = Boolean(customNote?.trim());
  if (!hasRecipient && !hasNote) return y;

  const noteLines = hasNote
    ? doc.splitTextToSize(cleanPdfText(`Note: ${customNote!.trim()}`), usableW - 7)
    : [];
  const boxH =
    (hasRecipient ? 8.5 : 3) +
    (noteLines.length > 0 ? noteLines.length * 4 + 2 : 0) +
    2;

  doc.setFillColor(248, 246, 239);
  doc.setDrawColor(...COLORS.gold);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, y, usableW, boxH, 1.5, 1.5, 'FD');

  let curY = y + 5.3;
  if (hasRecipient) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.charcoal);
    const recLabel = [
      recipientName?.trim() ? `Prepared For: ${recipientName.trim()}` : null,
      recipientEmail?.trim() ? `Email: ${recipientEmail.trim()}` : null,
    ]
      .filter(Boolean)
      .join('   |   ');
    doc.text(cleanPdfText(recLabel), marginX + 3.5, curY);

    if (settings.phone || settings.whatsapp) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...COLORS.mutedInk);
      const fromContact = [
        settings.phone ? `Tel: ${settings.phone}` : null,
        settings.whatsapp ? `WhatsApp: ${settings.whatsapp}` : null,
      ]
        .filter(Boolean)
        .join(' | ');
      doc.text(cleanPdfText(`From: ${fromContact}`), pageWidth - marginX - 3.5, curY, {
        align: 'right',
      });
    }
    curY += 4.5;
  }

  if (noteLines.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...COLORS.bodyInk);
    doc.text(noteLines, marginX + 3.5, curY);
  }

  return y + boxH + 4.5;
}

function drawAuthorizationFooter(doc: jsPDF, y: number, settings: ShopSettings): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  if (y + 22 > pageHeight - 14) return y;

  const contactBits = [
    settings.address ? `Address: ${settings.address}` : null,
    settings.phone ? `Tel: ${settings.phone}` : null,
    settings.whatsapp ? `WhatsApp: ${settings.whatsapp}` : null,
  ].filter(Boolean);

  if (contactBits.length > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.mutedInk);
    doc.text(cleanPdfText(contactBits.join('  |  ')), marginX, y + 4);
  }

  const sigY = y + 15;
  doc.setDrawColor(...COLORS.border);
  doc.setLineWidth(0.3);
  doc.line(marginX, sigY, marginX + 54, sigY);
  doc.line(pageWidth - marginX - 54, sigY, pageWidth - marginX, sigY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...COLORS.charcoal);
  doc.text('Prepared By (Accounts / Manager)', marginX, sigY + 4);
  doc.text(
    cleanPdfText(`Authorized Signatory (${settings.ownerName || 'Proprietor'})`),
    pageWidth - marginX,
    sigY + 4,
    { align: 'right' }
  );

  return sigY + 8;
}

function stampFooters(doc: jsPDF, settings: ShopSettings, docLabel: string) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const totalPages = doc.getNumberOfPages();
  const dateStr = getKarachiDateString();

  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.25);
    doc.line(marginX, pageHeight - 11, pageWidth - marginX, pageHeight - 11);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.mutedInk);
    doc.text(
      cleanPdfText(
        `${settings.businessName || 'BOUTIQUE RSP'}  |  ${docLabel}  |  Generated: ${dateStr} (PKT)`
      ),
      marginX,
      pageHeight - 6.5
    );
    doc.setFont('helvetica', 'bold');
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 6.5, { align: 'right' });
  }
}

interface TableColumn {
  header: string;
  width: number;
  align?: 'left' | 'right' | 'center';
}

function drawStyledTable(
  doc: jsPDF,
  columns: TableColumn[],
  rows: string[][],
  startY: number,
  onNewPage: () => number
): number {
  const marginX = 14;
  const pageHeight = doc.internal.pageSize.getHeight();
  const maxY = pageHeight - 15;
  const totalWidth = columns.reduce((s, c) => s + c.width, 0);
  let y = startY;

  const drawHeader = () => {
    doc.setFillColor(...COLORS.charcoal);
    doc.rect(marginX, y, totalWidth, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(255, 255, 255);

    let x = marginX;
    for (const col of columns) {
      const tx =
        col.align === 'right'
          ? x + col.width - 2
          : col.align === 'center'
          ? x + col.width / 2
          : x + 2;
      doc.text(cleanPdfText(col.header), tx, y + 5, {
        align: col.align || 'left',
      });
      x += col.width;
    }
    y += 7.5;
  };

  if (y + 14 > maxY) {
    y = onNewPage();
  }
  drawHeader();

  if (rows.length === 0) {
    doc.setDrawColor(...COLORS.border);
    doc.rect(marginX, y, totalWidth, 9, 'S');
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(...COLORS.mutedInk);
    doc.text('No matching records found.', marginX + 4, y + 6);
    return y + 11;
  }

  for (let rIdx = 0; rIdx < rows.length; rIdx++) {
    const row = rows[rIdx];
    const wrappedCells = columns.map((col, cIdx) => {
      const text = cleanPdfText(row[cIdx] ?? '');
      return doc.splitTextToSize(text, Math.max(8, col.width - 3.5));
    });
    const maxLines = Math.max(1, ...wrappedCells.map((lines) => lines.length));
    const rowH = Math.max(6.8, maxLines * 3.8 + 2.6);

    if (y + rowH > maxY) {
      y = onNewPage();
      drawHeader();
    }

    if (rIdx % 2 === 1) {
      doc.setFillColor(...COLORS.zebra);
      doc.rect(marginX, y, totalWidth, rowH, 'F');
    }
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.18);
    doc.rect(marginX, y, totalWidth, rowH, 'S');

    let x = marginX;
    for (let cIdx = 0; cIdx < columns.length; cIdx++) {
      const col = columns[cIdx];
      const lines = wrappedCells[cIdx];
      doc.setFont('helvetica', cIdx === 0 || col.align === 'right' ? 'bold' : 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...COLORS.bodyInk);

      const tx =
        col.align === 'right'
          ? x + col.width - 2
          : col.align === 'center'
          ? x + col.width / 2
          : x + 1.8;

      doc.text(lines, tx, y + 4.3, {
        align: col.align || 'left',
      });

      if (cIdx < columns.length - 1) {
        doc.setDrawColor(232, 229, 222);
        doc.line(x + col.width, y, x + col.width, y + rowH);
      }
      x += col.width;
    }

    y += rowH;
  }

  return y + 4;
}

function drawSummaryStrip(
  doc: jsPDF,
  cards: { label: string; value: string; tone?: 'gold' | 'emerald' | 'rose' | 'neutral' }[],
  y: number
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const usableW = pageWidth - marginX * 2;
  const gap = 3;
  const cardW = (usableW - gap * (cards.length - 1)) / cards.length;
  const cardH = 15;

  cards.forEach((card, i) => {
    const x = marginX + i * (cardW + gap);
    doc.setFillColor(250, 248, 242);
    doc.setDrawColor(...COLORS.border);
    doc.setLineWidth(0.25);
    doc.roundedRect(x, y, cardW, cardH, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(...COLORS.mutedInk);
    doc.text(cleanPdfText(card.label.toUpperCase()), x + 2.5, y + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    if (card.tone === 'emerald') doc.setTextColor(...COLORS.emerald);
    else if (card.tone === 'rose') doc.setTextColor(...COLORS.rose);
    else if (card.tone === 'gold') doc.setTextColor(145, 108, 20);
    else doc.setTextColor(...COLORS.charcoal);

    doc.text(cleanPdfText(card.value), x + 2.5, y + 11.5);
  });

  return y + cardH + 5;
}

// ============================================================
// 1. INVENTORY CATALOG PDF EXPORT
// ============================================================
export function downloadInventoryListPdf(params: {
  products: Product[];
  settings: ShopSettings;
  filterSummary?: string;
  includeFinancials?: boolean;
}): string {
  const { products, settings, filterSummary = 'All Catalog Items', includeFinancials = false } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const todayStr = getKarachiDateString();

  const startFreshPage = () => {
    doc.addPage();
    return drawLetterhead(
      doc,
      'INVENTORY & BRIDAL GARMENT CATALOG',
      `Filter: ${filterSummary}`,
      settings,
      [
        `Proprietor: ${settings.ownerName || 'RANA ASIM'}`,
        `Date (PKT): ${todayStr}`,
        `Items Listed: ${products.length}`,
      ]
    );
  };

  let y = drawLetterhead(
    doc,
    'INVENTORY & BRIDAL GARMENT CATALOG',
    `Filter: ${filterSummary}`,
    settings,
    [
      `Proprietor: ${settings.ownerName || 'RANA ASIM'}`,
      `Date (PKT): ${todayStr}`,
      `Items Listed: ${products.length}`,
    ]
  );

  const totalPieces = products.reduce((s, p) => s + (p.availableQuantity || 0), 0);
  const availCount = products.filter((p) => p.status === 'available').length;
  const rentedCount = products.filter((p) => p.status === 'rented').length;
  const totalCapital = products.reduce((s, p) => s + (p.purchasePrice || 0), 0);
  const totalEarned = products.reduce(
    (s, p) => s + (p.totalRentalRevenue || 0) + (p.totalSalesRevenue || 0),
    0
  );

  const summaryCards: { label: string; value: string; tone?: 'gold' | 'emerald' | 'rose' | 'neutral' }[] = [
    { label: 'Unique Styles', value: `${products.length}`, tone: 'gold' },
    { label: 'Total Stock Qty', value: `${totalPieces} pcs`, tone: 'neutral' },
    { label: 'Available / Rented', value: `${availCount} Free / ${rentedCount} Out`, tone: 'emerald' },
  ];
  if (includeFinancials) {
    summaryCards.push({ label: 'Purchase Capital', value: pkr(totalCapital), tone: 'neutral' });
    summaryCards.push({ label: 'Lifetime Revenue', value: pkr(totalEarned), tone: 'gold' });
  } else {
    summaryCards.push({
      label: 'Avg Rental Rate',
      value: pkr(
        products.length
          ? products.reduce((s, p) => s + (p.defaultRentalPrice || 0), 0) / products.length
          : 0
      ),
      tone: 'gold',
    });
  }

  y = drawSummaryStrip(doc, summaryCards, y);

  // Landscape A4 width = 297mm, marginX = 14mm => usable 269mm
  const columns: TableColumn[] = includeFinancials
    ? [
        { header: '#', width: 10, align: 'center' },
        { header: 'SKU / Serial #', width: 28 },
        { header: 'Garment Name', width: 52 },
        { header: 'Category / Type', width: 36 },
        { header: 'Size / Color', width: 27 },
        { header: 'Qty', width: 14, align: 'center' },
        { header: 'Cost', width: 24, align: 'right' },
        { header: 'Rent Rate', width: 25, align: 'right' },
        { header: 'Sale Rate', width: 25, align: 'right' },
        { header: 'Status', width: 28, align: 'center' },
      ]
    : [
        { header: '#', width: 11, align: 'center' },
        { header: 'SKU / Serial #', width: 32 },
        { header: 'Garment Name', width: 64 },
        { header: 'Category / Subcategory', width: 45 },
        { header: 'Size / Color', width: 35 },
        { header: 'Qty', width: 16, align: 'center' },
        { header: 'Rent Rate', width: 26, align: 'right' },
        { header: 'Sale Rate', width: 22, align: 'right' },
        { header: 'Status', width: 18, align: 'center' },
      ];

  const rows = products.map((p, idx) => {
    const sku = (p.sku && p.sku.trim()) || p.id.toUpperCase();
    const cat = `${p.category}${p.subcategory ? ` / ${p.subcategory}` : ''}`;
    const sizeColor = `${p.size || '-'} / ${p.color || '-'}`;
    const qty = `${p.availableQuantity ?? 1}`;
    const rent = p.availableFor === 'sale_only' ? 'Sale Only' : pkr(p.defaultRentalPrice);
    const sale = p.availableFor === 'rental_only' ? 'Rent Only' : pkr(p.defaultSellingPrice);
    const st = (p.status || 'available').toUpperCase();

    return includeFinancials
      ? [String(idx + 1), sku, p.name, cat, sizeColor, qty, pkr(p.purchasePrice), rent, sale, st]
      : [String(idx + 1), sku, p.name, cat, sizeColor, qty, rent, sale, st];
  });

  drawStyledTable(doc, columns, rows, y, startFreshPage);
  stampFooters(doc, settings, 'Inventory Catalog List');

  const filename = `${makeSlug(settings.businessName)}_Inventory_${todayStr}.pdf`;
  doc.save(filename);
  return filename;
}

// ============================================================
// 2. STATEMENT OF PROFIT & LOSS (FINANCIAL REPORTS) PDF
// ============================================================
export interface FinancialPnlPdfParams {
  settings: ShopSettings;
  periodLabel: string;
  periodSlug?: string;
  rentalRevenue: number;
  salesRevenue: number;
  totalOperatingRevenue: number;
  totalOperatingExpenses: number;
  netOperatingProfit: number;
  expenseByCategory: Record<string, number>;
  totalCapitalInvested: number;
  activeBookingsHeldEscrow: number;
  activeSecurityEscrow: number;
  counts: { payments: number; expenses: number; bookings: number; sales: number };
  payments?: Payment[];
  expenses?: Expense[];
  includeTransactionDetails?: boolean;
  recipientName?: string;
  recipientEmail?: string;
  customNote?: string;
  clientSafeMode?: boolean;
}

export function createFinancialPnlPdfDoc(params: FinancialPnlPdfParams): {
  doc: jsPDF;
  filename: string;
} {
  const {
    settings,
    periodLabel,
    periodSlug,
    rentalRevenue,
    salesRevenue,
    totalOperatingRevenue,
    totalOperatingExpenses,
    netOperatingProfit,
    expenseByCategory,
    totalCapitalInvested,
    activeBookingsHeldEscrow,
    activeSecurityEscrow,
    counts,
    payments = [],
    expenses = [],
    includeTransactionDetails = false,
    recipientName,
    recipientEmail,
    customNote,
    clientSafeMode = false,
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const todayStr = getKarachiDateString();
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const usableW = pageWidth - marginX * 2;

  const startFreshPage = () => {
    doc.addPage();
    return drawLetterhead(
      doc,
      'STATEMENT OF PROFIT & LOSS',
      `Period: ${periodLabel}`,
      settings,
      [
        `Proprietor: ${settings.ownerName || 'RANA ASIM'}`,
        `Generated: ${todayStr} (PKT)`,
        `Currency: ${settings.currency || 'PKR'}`,
      ]
    );
  };

  let y = drawLetterhead(
    doc,
    'STATEMENT OF PROFIT & LOSS',
    `Period: ${periodLabel}  |  ${counts.bookings} Bookings, ${counts.sales} Sales, ${counts.payments} Receipts`,
    settings,
    [
      `Proprietor: ${settings.ownerName || 'RANA ASIM'}`,
      `Generated: ${todayStr} (PKT)`,
      clientSafeMode ? `Currency: ${settings.currency || 'PKR'}` : `Inventory Base: ${pkr(totalCapitalInvested)}`,
    ]
  );

  y = drawRecipientAndNoteBanner(doc, y, settings, recipientName, recipientEmail, customNote);

  y = drawSummaryStrip(
    doc,
    [
      { label: 'Rental Revenue', value: pkr(rentalRevenue), tone: 'gold' },
      { label: 'Direct Sales', value: pkr(salesRevenue), tone: 'neutral' },
      { label: 'Total Expenses', value: pkr(totalOperatingExpenses), tone: 'rose' },
      {
        label: 'Net Operating Profit',
        value: pkr(netOperatingProfit),
        tone: netOperatingProfit >= 0 ? 'emerald' : 'rose',
      },
    ],
    y
  );

  const cols: TableColumn[] = [
    { header: 'Financial Line Item', width: usableW * 0.7 },
    { header: 'Amount (PKR)', width: usableW * 0.3, align: 'right' },
  ];

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.charcoal);
  doc.text('1. OPERATING REVENUE & INCOME', marginX, y + 2);
  y += 4.5;

  y = drawStyledTable(
    doc,
    cols,
    [
      ['Gross Rental Income (Advances, Clearances, Late/Damage Fees)', pkr(rentalRevenue)],
      ['Gross Direct Sales & Custom Order Balance Income', pkr(salesRevenue)],
      ['TOTAL OPERATING REVENUE', pkr(totalOperatingRevenue)],
    ],
    y,
    startFreshPage
  );

  if (y + 30 > doc.internal.pageSize.getHeight() - 15) {
    y = startFreshPage();
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...COLORS.rose);
  doc.text('2. OPERATING OVERHEAD & EXPENSES', marginX, y + 2);
  y += 4.5;

  const expenseRows = Object.entries(expenseByCategory).map(([cat, amt]) => [
    cat.replace(/_/g, ' ').toUpperCase(),
    pkr(amt),
  ]);
  expenseRows.push(['TOTAL OPERATING EXPENSES', `-${pkr(totalOperatingExpenses)}`]);

  y = drawStyledTable(doc, cols, expenseRows, y, startFreshPage);

  if (y + 38 > doc.internal.pageSize.getHeight() - 15) {
    y = startFreshPage();
  }

  doc.setFillColor(...COLORS.darkBg);
  doc.setDrawColor(...COLORS.gold);
  doc.setLineWidth(0.5);
  doc.roundedRect(marginX, y, usableW, 13, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...COLORS.gold);
  doc.text('NET OPERATING INCOME / (LOSS)', marginX + 4, y + 8.3);

  doc.setFontSize(11.5);
  doc.setTextColor(255, 255, 255);
  doc.text(pkr(netOperatingProfit), pageWidth - marginX - 4, y + 8.3, { align: 'right' });
  y += 17;

  // Fiduciary Security Escrow Box
  if (y + 24 > doc.internal.pageSize.getHeight() - 15) {
    y = startFreshPage();
  }
  doc.setFillColor(248, 246, 239);
  doc.setDrawColor(...COLORS.border);
  doc.roundedRect(marginX, y, usableW, 20, 1.5, 1.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLORS.charcoal);
  doc.text('FIDUCIARY SECURITY ESCROW SEGREGATION NOTE', marginX + 3.5, y + 5.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...COLORS.bodyInk);
  const noteLines = doc.splitTextToSize(
    `Currently held refundable security deposits across active bookings total ${pkr(
      activeBookingsHeldEscrow
    )} (selected period net escrow delta: ${pkr(
      activeSecurityEscrow
    )}). Security deposits are held strictly in fiduciary trust escrow and excluded from operating revenue unless forfeited for verified damages or late fees.`,
    usableW - 7
  );
  doc.text(noteLines, marginX + 3.5, y + 10.5);
  y += 24;

  // Optional Itemized Payments & Expenses Appendix
  if (includeTransactionDetails) {
    if (payments.length > 0) {
      if (y + 24 > doc.internal.pageSize.getHeight() - 15) y = startFreshPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...COLORS.charcoal);
      doc.text(`3. ITEMIZED RECEIPTS & PAYMENTS (${payments.length})`, marginX, y + 2);
      y += 4.5;

      y = drawStyledTable(
        doc,
        [
          { header: 'Date', width: 22 },
          { header: 'Receipt #', width: 28 },
          { header: 'Client', width: 48 },
          { header: 'Type', width: 32 },
          { header: 'Method', width: 24 },
          { header: 'Amount', width: usableW - 154, align: 'right' },
        ],
        payments.map((p) => [
          p.date,
          p.receiptNumber,
          p.customerName,
          p.type.replace(/_/g, ' ').toUpperCase(),
          p.method.replace(/_/g, ' ').toUpperCase(),
          pkr(p.amount),
        ]),
        y,
        startFreshPage
      );
    }

    if (expenses.length > 0) {
      if (y + 24 > doc.internal.pageSize.getHeight() - 15) y = startFreshPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...COLORS.rose);
      doc.text(`4. ITEMIZED EXPENSE VOUCHERS (${expenses.length})`, marginX, y + 2);
      y += 4.5;

      y = drawStyledTable(
        doc,
        [
          { header: 'Date', width: 24 },
          { header: 'Expense Title', width: 64 },
          { header: 'Category', width: 38 },
          { header: 'Method', width: 26 },
          { header: 'Amount', width: usableW - 152, align: 'right' },
        ],
        expenses.map((e) => [
          e.date,
          e.title,
          e.category.replace(/_/g, ' ').toUpperCase(),
          e.paymentMethod.replace(/_/g, ' ').toUpperCase(),
          pkr(e.amount),
        ]),
        y,
        startFreshPage
      );
    }
  }

  drawAuthorizationFooter(doc, y, settings);
  stampFooters(doc, settings, `Financial P&L Report (${periodLabel})`);
  const slugTag = (periodSlug || todayStr).replace(/[^a-zA-Z0-9_-]+/g, '_');
  const filename = `${makeSlug(settings.businessName)}_Financial_PnL_${slugTag}.pdf`;
  return { doc, filename };
}

export function downloadFinancialPnlPdf(params: FinancialPnlPdfParams): string {
  const { doc, filename } = createFinancialPnlPdfDoc(params);
  doc.save(filename);
  return filename;
}

// ============================================================
// 3. DAILY / WEEKLY / MONTHLY / QUARTERLY / YEARLY AUDIT REPORT PDF
// ============================================================
export interface AuditReportPdfParams {
  settings: ShopSettings;
  periodDisplay: string;
  periodSlug: string;
  bookingsCount: number;
  salesCount: number;
  rentalIncome: number;
  salesIncome: number;
  cashReceived: number;
  bankReceived: number;
  totalExpenses: number;
  securityHeld: number;
  securityRefunded: number;
  pendingPayments: number;
  netCashFlow: number;
  operatingProfit: number;
  payments: Payment[];
  expenses: Expense[];
  recipientName?: string;
  recipientEmail?: string;
  customNote?: string;
}

export function createAuditReportPdfDoc(params: AuditReportPdfParams): {
  doc: jsPDF;
  filename: string;
} {
  const {
    settings,
    periodDisplay,
    periodSlug,
    bookingsCount,
    salesCount,
    rentalIncome,
    salesIncome,
    cashReceived,
    bankReceived,
    totalExpenses,
    securityHeld,
    securityRefunded,
    pendingPayments,
    netCashFlow,
    operatingProfit,
    payments,
    expenses,
    recipientName,
    recipientEmail,
    customNote,
  } = params;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const usableW = pageWidth - marginX * 2;

  const startFreshPage = () => {
    doc.addPage();
    return drawLetterhead(
      doc,
      'CASH & LEDGER AUDIT REPORT',
      periodDisplay,
      settings,
      [
        `Proprietor: ${settings.ownerName || 'RANA ASIM'}`,
        `Timezone: Asia/Karachi (PKT)`,
        `${payments.length} Payments • ${expenses.length} Expenses`,
      ]
    );
  };

  let y = drawLetterhead(
    doc,
    'CASH & LEDGER AUDIT REPORT',
    periodDisplay,
    settings,
    [
      `Proprietor: ${settings.ownerName || 'RANA ASIM'}`,
      `Timezone: Asia/Karachi (PKT)`,
      `${payments.length} Payments • ${expenses.length} Expenses`,
    ]
  );

  y = drawRecipientAndNoteBanner(doc, y, settings, recipientName, recipientEmail, customNote);

  y = drawSummaryStrip(
    doc,
    [
      { label: 'Cash In Hand', value: pkr(cashReceived), tone: 'emerald' },
      { label: 'Bank / Digital', value: pkr(bankReceived), tone: 'neutral' },
      { label: 'Net Cash Flow', value: pkr(netCashFlow), tone: netCashFlow >= 0 ? 'emerald' : 'rose' },
      { label: 'Operating Profit', value: pkr(operatingProfit), tone: 'gold' },
    ],
    y
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.charcoal);
  doc.text('RECONCILIATION SUMMARY', marginX, y + 2);
  y += 4.5;

  y = drawStyledTable(
    doc,
    [
      { header: 'Audit Metric', width: usableW * 0.65 },
      { header: 'Value', width: usableW * 0.35, align: 'right' },
    ],
    [
      ['Rental Bookings Created in Period', `${bookingsCount} Bookings`],
      ['Direct Sales Orders in Period', `${salesCount} Orders`],
      ['Rental Income Received', pkr(rentalIncome)],
      ['Direct Sales Income Received', pkr(salesIncome)],
      ['Cash Drawer Receipts', pkr(cashReceived)],
      ['Bank Transfer / EasyPaisa / JazzCash / Card', pkr(bankReceived)],
      ['Operating Expenses Paid', pkr(totalExpenses)],
      ['Refundable Security Deposits Held (Escrow)', pkr(securityHeld)],
      ['Security Deposits Refunded', pkr(securityRefunded)],
      ['Pending Balances on Period Bookings', pkr(pendingPayments)],
      ['Net Cash Flow (Inflows - Outflows)', pkr(netCashFlow)],
      ['Operating Net Profit (Revenue - Expenses)', pkr(operatingProfit)],
    ],
    y,
    startFreshPage
  );

  if (y + 24 > doc.internal.pageSize.getHeight() - 15) y = startFreshPage();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.charcoal);
  doc.text(`PAYMENT TRANSACTIONS (${payments.length})`, marginX, y + 2);
  y += 4.5;

  y = drawStyledTable(
    doc,
    [
      { header: 'Date', width: 22 },
      { header: 'Receipt #', width: 28 },
      { header: 'Client', width: 48 },
      { header: 'Type', width: 32 },
      { header: 'Method', width: 24 },
      { header: 'Amount', width: usableW - 154, align: 'right' },
    ],
    payments.map((p) => [
      p.date,
      p.receiptNumber,
      p.customerName,
      p.type.replace(/_/g, ' ').toUpperCase(),
      p.method.replace(/_/g, ' ').toUpperCase(),
      pkr(p.amount),
    ]),
    y,
    startFreshPage
  );

  if (y + 24 > doc.internal.pageSize.getHeight() - 15) y = startFreshPage();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...COLORS.rose);
  doc.text(`EXPENSES RECORDED (${expenses.length})`, marginX, y + 2);
  y += 4.5;

  y = drawStyledTable(
    doc,
    [
      { header: 'Date', width: 24 },
      { header: 'Expense Title', width: 64 },
      { header: 'Category', width: 38 },
      { header: 'Method', width: 26 },
      { header: 'Amount', width: usableW - 152, align: 'right' },
    ],
    expenses.map((e) => [
      e.date,
      e.title,
      e.category.replace(/_/g, ' ').toUpperCase(),
      e.paymentMethod.replace(/_/g, ' ').toUpperCase(),
      pkr(e.amount),
    ]),
    y,
    startFreshPage
  );

  drawAuthorizationFooter(doc, y, settings);
  stampFooters(doc, settings, `Audit Report (${periodDisplay})`);
  const safeSlug = periodSlug.replace(/[^a-zA-Z0-9_-]+/g, '_');
  const filename = `${makeSlug(settings.businessName)}_Audit_${safeSlug}.pdf`;
  return { doc, filename };
}

export function downloadAuditReportPdf(params: AuditReportPdfParams): string {
  const { doc, filename } = createAuditReportPdfDoc(params);
  doc.save(filename);
  return filename;
}

// ============================================================
// 4. PRODUCT PROFITABILITY & ROI PDF EXPORT
// ============================================================
export function downloadProductProfitabilityPdf(params: {
  products: Product[];
  settings: ShopSettings;
  showPurchaseCosts: boolean;
  periodLabel?: string;
}): string {
  const { products, settings, showPurchaseCosts, periodLabel } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const todayStr = getKarachiDateString();

  const totalCost = products.reduce((s, p) => s + (p.purchasePrice || 0), 0);
  const totalRev = products.reduce(
    (s, p) => s + (p.totalRentalRevenue || 0) + (p.totalSalesRevenue || 0),
    0
  );
  const totalMaint = products.reduce((s, p) => s + (p.maintenanceCosts || 0), 0);
  const netProfit = totalRev - totalCost - totalMaint;
  const overallRoi = Math.round((totalRev / (totalCost || 1)) * 100);
  const subLabel = periodLabel
    ? `Period: ${periodLabel} (${products.length} Styles)`
    : `Catalog Asset Recovery Analysis (${products.length} Styles)`;

  const startFreshPage = () => {
    doc.addPage();
    return drawLetterhead(
      doc,
      'PRODUCT PROFITABILITY & ROI LEDGER',
      subLabel,
      settings,
      [`Proprietor: ${settings.ownerName || 'RANA ASIM'}`, `Date (PKT): ${todayStr}`]
    );
  };

  let y = drawLetterhead(
    doc,
    'PRODUCT PROFITABILITY & ROI LEDGER',
    subLabel,
    settings,
    [`Proprietor: ${settings.ownerName || 'RANA ASIM'}`, `Date (PKT): ${todayStr}`]
  );

  y = drawSummaryStrip(
    doc,
    [
      {
        label: 'Purchase Capital',
        value: showPurchaseCosts ? pkr(totalCost) : 'CONFIDENTIAL',
        tone: 'neutral',
      },
      { label: 'Total Revenue Earned', value: pkr(totalRev), tone: 'gold' },
      { label: 'Maintenance Costs', value: pkr(totalMaint), tone: 'rose' },
      {
        label: 'Net Catalog Profit',
        value: showPurchaseCosts ? pkr(netProfit) : 'CONFIDENTIAL',
        tone: netProfit >= 0 ? 'emerald' : 'rose',
      },
      { label: 'Overall Catalog ROI', value: `${overallRoi}%`, tone: 'emerald' },
    ],
    y
  );

  const columns: TableColumn[] = [
    { header: '#', width: 10, align: 'center' },
    { header: 'Garment Name', width: 65 },
    { header: 'Category / Type', width: 42 },
    { header: 'Rentals', width: 20, align: 'center' },
    { header: 'Purchase Cost', width: 32, align: 'right' },
    { header: 'Rental + Sales Rev', width: 36, align: 'right' },
    { header: 'Maintenance', width: 28, align: 'right' },
    { header: 'Net Profit', width: 22, align: 'right' },
    { header: 'ROI %', width: 14, align: 'center' },
  ];

  const rows = products.map((p, idx) => {
    const rev = (p.totalRentalRevenue || 0) + (p.totalSalesRevenue || 0);
    const net = rev - ((p.purchasePrice || 0) + (p.maintenanceCosts || 0));
    const roi = Math.round((rev / (p.purchasePrice || 1)) * 100);
    return [
      String(idx + 1),
      p.name,
      `${p.category} / ${p.subcategory}`,
      `${p.rentalCount}`,
      showPurchaseCosts ? pkr(p.purchasePrice) : 'HIDDEN',
      pkr(rev),
      pkr(p.maintenanceCosts),
      showPurchaseCosts ? pkr(net) : 'HIDDEN',
      `${roi}%`,
    ];
  });

  drawStyledTable(doc, columns, rows, y, startFreshPage);
  stampFooters(doc, settings, 'Product Profitability & ROI Report');

  const filename = `${makeSlug(settings.businessName)}_Product_ROI_${todayStr}.pdf`;
  doc.save(filename);
  return filename;
}

// ============================================================
// 5. BOOKINGS DISPATCH / RETURN MANIFEST PDF EXPORT
// ============================================================
export function downloadBookingsSchedulePdf(params: {
  bookings: Booking[];
  settings: ShopSettings;
  filterLabel: string;
}): string {
  const { bookings, settings, filterLabel } = params;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4', compress: true });
  const todayStr = getKarachiDateString();

  const startFreshPage = () => {
    doc.addPage();
    return drawLetterhead(
      doc,
      'RENTAL BOOKINGS & DISPATCH MANIFEST',
      `Filter View: ${filterLabel}`,
      settings,
      [
        `Proprietor: ${settings.ownerName || 'RANA ASIM'}`,
        `Date (PKT): ${todayStr}`,
        `${bookings.length} Bookings Listed`,
      ]
    );
  };

  let y = drawLetterhead(
    doc,
    'RENTAL BOOKINGS & DISPATCH MANIFEST',
    `Filter View: ${filterLabel}`,
    settings,
    [
      `Proprietor: ${settings.ownerName || 'RANA ASIM'}`,
      `Date (PKT): ${todayStr}`,
      `${bookings.length} Bookings Listed`,
    ]
  );

  const totalRent = bookings.reduce((s, b) => s + (b.negotiatedRentalPrice || 0), 0);
  const totalPaid = bookings.reduce((s, b) => s + (b.advancePaid || 0), 0);
  const totalDue = bookings.reduce((s, b) => s + (b.remainingBalance || 0), 0);

  y = drawSummaryStrip(
    doc,
    [
      { label: 'Listed Bookings', value: `${bookings.length}`, tone: 'gold' },
      { label: 'Total Contract Value', value: pkr(totalRent), tone: 'neutral' },
      { label: 'Total Paid', value: pkr(totalPaid), tone: 'emerald' },
      { label: 'Pending Balance Due', value: pkr(totalDue), tone: totalDue > 0 ? 'rose' : 'emerald' },
    ],
    y
  );

  const columns: TableColumn[] = [
    { header: 'Booking #', width: 29 },
    { header: 'Client & Phone', width: 46 },
    { header: 'Dress(es)', width: 58 },
    { header: 'Pickup', width: 22 },
    { header: 'Event', width: 22 },
    { header: 'Return', width: 22 },
    { header: 'Net Total', width: 24, align: 'right' },
    { header: 'Due Bal', width: 24, align: 'right' },
    { header: 'Status', width: 22, align: 'center' },
  ];

  const rows = bookings.map((b) => {
    const netTotal =
      b.negotiatedRentalPrice + (b.additionalCharges || 0) - (b.discount || 0);
    return [
      b.bookingNumber,
      `${b.customerName}\n${b.customerPhone}`,
      b.productName,
      b.deliveryDate,
      b.eventDate,
      b.expectedReturnDate,
      pkr(netTotal),
      pkr(b.remainingBalance),
      b.status.replace(/_/g, ' ').toUpperCase(),
    ];
  });

  drawStyledTable(doc, columns, rows, y, startFreshPage);
  stampFooters(doc, settings, `Bookings Schedule (${filterLabel})`);

  const filename = `${makeSlug(settings.businessName)}_Bookings_Schedule_${todayStr}.pdf`;
  doc.save(filename);
  return filename;
}

// ============================================================
// 6. EXPENSES LEDGER PDF EXPORT
// ============================================================
export function downloadExpensesPdf(params: {
  expenses: Expense[];
  settings: ShopSettings;
  categoryLabel: string;
}): string {
  const { expenses, settings, categoryLabel } = params;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
  const todayStr = getKarachiDateString();
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const usableW = pageWidth - marginX * 2;

  const startFreshPage = () => {
    doc.addPage();
    return drawLetterhead(
      doc,
      'BOUTIQUE EXPENSES & VOUCHER LEDGER',
      `Filter: ${categoryLabel}`,
      settings,
      [`Proprietor: ${settings.ownerName || 'RANA ASIM'}`, `Date (PKT): ${todayStr}`]
    );
  };

  let y = drawLetterhead(
    doc,
    'BOUTIQUE EXPENSES & VOUCHER LEDGER',
    `Filter: ${categoryLabel}`,
    settings,
    [`Proprietor: ${settings.ownerName || 'RANA ASIM'}`, `Date (PKT): ${todayStr}`]
  );

  const totalAmt = expenses.reduce((s, e) => s + (e.amount || 0), 0);

  y = drawSummaryStrip(
    doc,
    [
      { label: 'Expense Vouchers', value: `${expenses.length}`, tone: 'neutral' },
      { label: 'Total Expenses', value: pkr(totalAmt), tone: 'rose' },
      {
        label: 'Average Voucher',
        value: pkr(expenses.length ? totalAmt / expenses.length : 0),
        tone: 'gold',
      },
    ],
    y
  );

  drawStyledTable(
    doc,
    [
      { header: 'Date', width: 22 },
      { header: 'Expense Title', width: 64 },
      { header: 'Category', width: 32 },
      { header: 'Method', width: 24 },
      { header: 'By', width: 18 },
      { header: 'Amount', width: usableW - 160, align: 'right' },
    ],
    expenses.map((e) => [
      e.date,
      e.title,
      e.category.replace(/_/g, ' ').toUpperCase(),
      e.paymentMethod.replace(/_/g, ' ').toUpperCase(),
      e.staffName,
      pkr(e.amount),
    ]),
    y,
    startFreshPage
  );

  stampFooters(doc, settings, `Expenses Ledger (${categoryLabel})`);
  const filename = `${makeSlug(settings.businessName)}_Expenses_${todayStr}.pdf`;
  doc.save(filename);
  return filename;
}
