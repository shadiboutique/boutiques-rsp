import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Booking, Sale, Payment, InvoicePaperSize } from '../types';
import { useBoutique } from '../context/BoutiqueContext';
import { QRCodeImage } from './QRCodeImage';
import {
  captureInvoicePngBlob,
  captureInvoicePdfBlob,
  triggerBlobDownload,
  tryCopyImageBlobToClipboard,
  tryNativeFileShare,
  tryNativeBrowserPrint,
  fitBillToPage,
} from '../lib/invoiceExport';
import {
  Printer,
  Share2,
  X,
  Shield,
  Phone,
  MapPin,
  Crown,
  Landmark,
  QrCode,
  FileText,
  Image as ImageIcon,
  MessageCircle,
  ChevronDown,
  Download,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from 'lucide-react';

export type InvoiceDocType =
  | 'booking_confirmation'
  | 'advance_receipt'
  | 'final_payment_receipt'
  | 'handover_receipt'
  | 'security_deposit_receipt'
  | 'return_receipt'
  | 'security_refund_receipt'
  | 'sales_invoice';

interface InvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  docType: InvoiceDocType;
  booking?: Booking;
  sale?: Sale;
  payment?: Payment;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  isOpen,
  onClose,
  docType,
  booking,
  sale,
  payment,
}) => {
  const { settings, updateSettings, getBookingCashSecurityHeld, getBookingRentalPaid, formatPKR, language, generateWhatsAppLink } = useBoutique();
  const cashSecurityHeld = booking ? getBookingCashSecurityHeld(booking.id) : 0;
  const bookingNetPayable = booking
    ? Math.max(0, (booking.negotiatedRentalPrice || 0) + (booking.additionalCharges || 0) - (booking.discount || 0))
    : 0;
  const bookingRentalPaid = booking ? getBookingRentalPaid(booking.id) : 0;
  const bookingBalanceDue = booking
    ? booking.status === 'cancelled'
      ? booking.remainingBalance
      : Math.max(0, bookingNetPayable - bookingRentalPaid)
    : 0;
  const invoiceBodyRef = useRef<HTMLDivElement>(null);
  const [waMenuOpen, setWaMenuOpen] = useState(false);
  const [exportingType, setExportingType] = useState<'png' | 'pdf' | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printablePdfFallback, setPrintablePdfFallback] = useState<{
    url: string;
    filename: string;
  } | null>(null);
  const [shareFeedback, setShareFeedback] = useState<{
    mode: 'png' | 'pdf';
    copiedToClipboard: boolean;
    filename: string;
    sharedNatively: boolean;
  } | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);

  const bookingLineItems =
    booking?.items && booking.items.length > 0
      ? booking.items
      : booking
      ? [
          {
            productId: booking.productId,
            productName: booking.productName,
            productImage: booking.productImage,
            quantity: booking.quantity || 1,
            defaultRentalPrice: booking.defaultRentalPrice,
            negotiatedRentalPrice: booking.negotiatedRentalPrice,
          },
        ]
      : [];

  const billCards =
    booking && bookingLineItems.length > 0
      ? bookingLineItems.map((item: any) => {
          const quantity = item.quantity || 1;
          return {
            name: item.productName,
            image: item.productImage,
            category: item.category,
            size: item.size,
            quantity,
            standard: (item.defaultRentalPrice || 0) * quantity,
            agreed: item.negotiatedRentalPrice || 0,
          };
        })
      : [
          {
            name: sale?.productName || 'Bridal Dress Item',
            image: sale?.productImage,
            category: undefined as string | undefined,
            size: undefined as string | undefined,
            quantity: sale?.quantity || 1,
            standard: sale?.defaultPrice || 0,
            agreed: sale?.negotiatedPrice || 0,
          },
        ];

  const social = settings.socialLinks || {};
  const bank = settings.bankDetails || {};
  const whatsappClean = (settings.whatsapp || '').replace(/[^0-9]/g, '');
  const standardWhatsapp = whatsappClean.startsWith('0') ? '92' + whatsappClean.slice(1) : whatsappClean;

  const activeQrItems: { label: string; url: string; handle?: string }[] = [];
  if (social.showSocialQrOnBill !== false) {
    if (social.instagram?.trim()) activeQrItems.push({ label: 'Instagram', url: social.instagram.trim() });
    if (social.facebook?.trim()) activeQrItems.push({ label: 'Facebook', url: social.facebook.trim() });
    if (social.tiktok?.trim()) activeQrItems.push({ label: 'TikTok', url: social.tiktok.trim() });
    if (social.youtube?.trim()) activeQrItems.push({ label: 'YouTube', url: social.youtube.trim() });
    if (social.website?.trim()) activeQrItems.push({ label: 'Website', url: social.website.trim() });
    if (social.googleMaps?.trim()) activeQrItems.push({ label: 'Location Map', url: social.googleMaps.trim() });
    if (social.showWhatsappQrOnBill && standardWhatsapp) {
      activeQrItems.push({ label: 'WhatsApp Chat', url: `https://wa.me/${standardWhatsapp}` });
    }
    (social.customQrLinks || []).forEach((c) => {
      if (c.label?.trim() && c.url?.trim()) {
        activeQrItems.push({ label: c.label.trim(), url: c.url.trim() });
      }
    });
  }

  const hasBankDetails =
    Boolean(bank.showBankOnBill) &&
    Boolean(
      bank.bankName?.trim() ||
        bank.accountNumber?.trim() ||
        bank.iban?.trim() ||
        bank.easypaisaNumber?.trim() ||
        bank.jazzcashNumber?.trim()
    );

  const activePaperSize: InvoicePaperSize = settings.invoicePaperSize || 'a4';
  const isThermal = activePaperSize === 'thermal_80mm';
  const isCompactA5 = activePaperSize === 'a5';

  // Adaptive bill compaction so long multi-item invoices adjust gracefully onto 1 page
  const itemCount = booking ? Math.max(1, bookingLineItems.length) : 1;
  const termLines = (settings.billShraits || settings.rentalTerms || '').split('\n').filter(Boolean);
  const isCompactBill =
    !isThermal &&
    (itemCount >= 2 || isCompactA5 || (activeQrItems.length > 0 && hasBankDetails) || termLines.length >= 4);
  const isDenseBill =
    !isThermal && (itemCount >= 4 || (itemCount >= 3 && (hasBankDetails || activeQrItems.length > 0)));

  useEffect(() => {
    if (isOpen) {
      document.body.classList.add('invoice-modal-open');
    } else {
      document.body.classList.remove('invoice-modal-open');
    }
    return () => {
      document.body.classList.remove('invoice-modal-open');
    };
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (printablePdfFallback?.url) {
        URL.revokeObjectURL(printablePdfFallback.url);
      }
    };
  }, [printablePdfFallback]);

  // Print (button or Ctrl+P): fit the bill to the full page just before the dialog opens
  useEffect(() => {
    if (!isOpen || isThermal) return;
    let restore: (() => void) | null = null;
    const before = () => {
      const el = invoiceBodyRef.current;
      if (!el || restore) return;
      const fit = fitBillToPage(el, activePaperSize);
      el.style.setProperty('zoom', String(fit.zoom));
      restore = fit.restore;
    };
    const after = () => {
      restore?.();
      restore = null;
    };
    window.addEventListener('beforeprint', before);
    window.addEventListener('afterprint', after);
    return () => {
      window.removeEventListener('beforeprint', before);
      window.removeEventListener('afterprint', after);
      after();
    };
  }, [isOpen, isThermal, activePaperSize]);

  if (!isOpen) return null;

  const getDocTitle = () => {
    switch (docType) {
      case 'booking_confirmation':
        return language === 'ur' ? 'بکنگ تصدیقی رسید' : 'BOOKING CONFIRMATION & ADVANCE RECEIPT';
      case 'advance_receipt':
        return language === 'ur' ? 'پیشگی ادائیگی کی رسید' : 'ADVANCE PAYMENT RECEIPT';
      case 'final_payment_receipt':
        return language === 'ur' ? 'حتمی کرایہ کلیئرنس رسید' : 'FINAL RENTAL PAYMENT RECEIPT';
      case 'handover_receipt':
        return language === 'ur' ? 'لباس سپردگی (ہینڈ اوور) رسید' : 'RENTAL HANDOVER & DISPATCH RECEIPT';
      case 'security_deposit_receipt':
        return language === 'ur' ? 'سیکیورٹی ڈپازٹ امانت رسید' : 'SECURITY DEPOSIT ESCROW RECEIPT';
      case 'return_receipt':
        return language === 'ur' ? 'لباس واپسی و معائنہ رسید' : 'DRESS RETURN & INSPECTION RECEIPT';
      case 'security_refund_receipt':
        return language === 'ur' ? 'سیکیورٹی واپسی رسید' : 'SECURITY DEPOSIT REFUND RECEIPT';
      case 'sales_invoice':
        return language === 'ur' ? 'فروخت کا باضابطہ انوائس' : 'OFFICIAL SALES TAX INVOICE';
      default:
        return 'BOUTIQUE OFFICIAL DOCUMENT';
    }
  };

  const invoiceNo =
    sale?.invoiceNumber ||
    payment?.receiptNumber ||
    (booking ? `SB-${booking.bookingNumber.replace('SB-', '')}-INV` : 'SB-INV-' + Date.now().toString().slice(-6));

  const customerName = booking?.customerName || sale?.customerName || payment?.customerName || 'Walk-in Client';
  const customerPhone = booking?.customerPhone || sale?.customerPhone || '-';
  const customerAddress = booking?.customerAddress || '-';
  const dateStr = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  // WhatsApp share message
  const itemQuantity = booking?.quantity || sale?.quantity || 1;

  const generateMessage = () => {
    const itemsText =
      bookingLineItems.length > 1
        ? bookingLineItems.map((i) => `${i.quantity}x ${i.productName}`).join(', ')
        : `${booking?.productName || sale?.productName || 'Bridal Ensemble'}${itemQuantity > 1 ? ` (Qty: ${itemQuantity})` : ''}`;

    return (
      `*${settings.businessName} - ${getDocTitle()}*\n` +
      `Invoice #: ${invoiceNo}\n` +
      `Client: ${customerName}\n` +
      `Item${bookingLineItems.length > 1 ? 's' : ''}: ${itemsText}\n` +
      (booking ? `Rental Period: ${booking.rentalStartDate} to ${booking.expectedReturnDate}\n` : '') +
      (booking ? `Agreed Rental: ${formatPKR(booking.negotiatedRentalPrice)}\n` : '') +
      (booking ? `Advance Paid: ${formatPKR(booking.advancePaid)}\n` : '') +
      (booking ? `Remaining Balance: ${formatPKR(booking.remainingBalance)}\n` : '') +
      (booking
        ? `Security: ${cashSecurityHeld > 0 ? `${formatPKR(cashSecurityHeld)} Cash` : ''}${
            cashSecurityHeld > 0 && booking.holdOriginalIdCard ? ' + ' : ''
          }${booking.holdOriginalIdCard ? `Original ID Card (${booking.idCardType || 'CNIC'})` : cashSecurityHeld === 0 ? 'At Pickup (ID Card / Cash)' : ''}\n`
        : '') +
      (sale ? `Total Amount: ${formatPKR(sale.finalAmount)}\nPaid: ${formatPKR(sale.paidAmount)}\n` : '') +
      `\nThank you for choosing ${settings.businessName}. For questions, contact us at ${settings.phone}.`
    );
  };

  const whatsappShareUrl = generateWhatsAppLink(customerPhone, generateMessage());

  const safeFileBase = (invoiceNo || 'BOUTIQUE-RSP-INVOICE').replace(/[^a-zA-Z0-9_-]/g, '_');

  const modalMaxWidthClass = isThermal
    ? 'max-w-sm'
    : isCompactA5
    ? 'max-w-xl'
    : 'max-w-3xl';

  const bodyPaddingClass = isThermal
    ? 'p-4'
    : isDenseBill
    ? 'p-4 sm:p-5 print:p-2'
    : isCompactBill
    ? 'p-5 sm:p-6 print:p-3'
    : 'p-7 sm:p-9 print:p-4';

  const getPageCssRule = () => {
    if (isThermal) return '@media print { @page { size: 80mm auto; margin: 3mm; } }';
    const size = activePaperSize === 'letter' ? 'letter' : activePaperSize === 'a5' ? 'A5' : 'A4';
    // No page margin: the bill has its own inner padding and border
    return `@media print { @page { size: ${size} portrait; margin: 0; } }`;
  };

  const formattedWhatsappDisplay = settings.whatsapp?.trim().startsWith('+')
    ? settings.whatsapp.trim()
    : `+${(settings.whatsapp || '').trim()}`;

  const handleDownloadOnly = async (type: 'png' | 'pdf') => {
    if (!invoiceBodyRef.current) return;
    setExportingType(type);
    setShareError(null);
    setWaMenuOpen(false);
    try {
      if (type === 'png') {
        const blob = await captureInvoicePngBlob(invoiceBodyRef.current, activePaperSize);
        triggerBlobDownload(blob, `${safeFileBase}.png`);
        const copied = await tryCopyImageBlobToClipboard(blob);
        setShareFeedback({
          mode: 'png',
          copiedToClipboard: copied,
          filename: `${safeFileBase}.png`,
          sharedNatively: false,
        });
      } else {
        const blob = await captureInvoicePdfBlob(invoiceBodyRef.current, activePaperSize);
        triggerBlobDownload(blob, `${safeFileBase}.pdf`);
        setShareFeedback({
          mode: 'pdf',
          copiedToClipboard: false,
          filename: `${safeFileBase}.pdf`,
          sharedNatively: false,
        });
      }
    } catch {
      setShareError(`Could not export invoice as ${type.toUpperCase()}. Try Print / Save as PDF.`);
    } finally {
      setExportingType(null);
    }
  };

  const handleShareViaWhatsApp = async (type: 'png' | 'pdf') => {
    if (!invoiceBodyRef.current) return;
    setExportingType(type);
    setShareError(null);
    setShareFeedback(null);
    setWaMenuOpen(false);

    try {
      const mime = type === 'png' ? 'image/png' : 'application/pdf';
      const filename = `${safeFileBase}.${type}`;
      const blob =
        type === 'png'
          ? await captureInvoicePngBlob(invoiceBodyRef.current, activePaperSize)
          : await captureInvoicePdfBlob(invoiceBodyRef.current, activePaperSize);

      const file = new File([blob], filename, { type: mime });
      const nativeStatus = await tryNativeFileShare(
        file,
        `${settings.businessName} - ${invoiceNo}`,
        generateMessage()
      );

      if (nativeStatus === 'shared') {
        setShareFeedback({
          mode: type,
          copiedToClipboard: false,
          filename,
          sharedNatively: true,
        });
        return;
      }

      if (nativeStatus === 'cancelled') {
        return;
      }

      // Desktop / iframe fallback: download file, copy PNG to clipboard if PNG, and show 1-click WhatsApp chat button
      triggerBlobDownload(blob, filename);
      const copied = type === 'png' ? await tryCopyImageBlobToClipboard(blob) : false;
      setShareFeedback({
        mode: type,
        copiedToClipboard: copied,
        filename,
        sharedNatively: false,
      });
    } catch {
      setShareError(`Unable to prepare invoice ${type.toUpperCase()}. You can still use Print / Text WhatsApp.`);
    } finally {
      setExportingType(null);
    }
  };

  const handlePrintInvoice = async () => {
    setShareError(null);
    setWaMenuOpen(false);
    setIsPrinting(true);
    try {
      const nativePrintStarted = await tryNativeBrowserPrint();
      if (nativePrintStarted) {
        return;
      }

      // Sandboxed iframe / WebView blocked window.print() -> auto-generate printable white PDF at chosen paper size
      if (!invoiceBodyRef.current) return;
      const pdfBlob = await captureInvoicePdfBlob(invoiceBodyRef.current, activePaperSize);
      const filename = `${safeFileBase}.pdf`;
      if (printablePdfFallback?.url) {
        URL.revokeObjectURL(printablePdfFallback.url);
      }
      const pdfUrl = URL.createObjectURL(pdfBlob);
      triggerBlobDownload(pdfBlob, filename);
      setPrintablePdfFallback({ url: pdfUrl, filename });
    } catch {
      setShareError('Direct print was blocked by browser preview. Please use "Save PDF" to download and print.');
    } finally {
      setIsPrinting(false);
    }
  };

  return createPortal(
    <div className="invoice-print-portal fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-6 overflow-y-auto print:p-0 print:bg-white">
      <style>{getPageCssRule()}</style>
      <div className={`relative w-full ${modalMaxWidthClass} rounded-2xl border border-[#D4AF37]/50 bg-white shadow-2xl overflow-hidden my-auto printable-document print:border-none print:shadow-none print:bg-white print:max-w-none transition-all`}>
        
        {/* Modal Action Header (Hidden in Print) */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3.5 border-b border-zinc-800 bg-[#171717] no-print">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Crown className="w-4 h-4 text-[#D4AF37]" />
            <span className="text-xs font-semibold uppercase tracking-wider text-[#F1D78A] font-cinzel">
              Official Document Preview
            </span>
            <select
              aria-label="Invoice Paper Size"
              value={activePaperSize}
              onChange={(e) => {
                void updateSettings({ invoicePaperSize: e.target.value as InvoicePaperSize });
              }}
              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-[11px] font-semibold text-[#DFCA95] focus:border-[#D4AF37] focus:outline-none cursor-pointer"
              title="Paper Size (Synced with Settings)"
            >
              <option value="a4">Paper: A4</option>
              <option value="letter">Paper: Standard (Letter)</option>
              <option value="a5">Paper: A5 Compact</option>
              <option value="thermal_80mm">Paper: 80mm POS</option>
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isPrinting || exportingType !== null}
              onClick={handlePrintInvoice}
              className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] px-3 py-1.5 text-xs font-bold text-black hover:brightness-110 transition cursor-pointer disabled:opacity-60"
            >
              {isPrinting ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Printer className="w-3.5 h-3.5" />
              )}
              <span>{isPrinting ? 'Preparing...' : 'Print'}</span>
            </button>

            <button
              type="button"
              disabled={exportingType !== null}
              onClick={() => handleDownloadOnly('png')}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#D4AF37] hover:text-[#F1D78A] transition cursor-pointer disabled:opacity-60"
              title="Download Invoice as Picture (PNG)"
            >
              {exportingType === 'png' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
              ) : (
                <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
              )}
              <span className="hidden sm:inline">Save Image</span>
            </button>

            <button
              type="button"
              disabled={exportingType !== null}
              onClick={() => handleDownloadOnly('pdf')}
              className="flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#D4AF37] hover:text-[#F1D78A] transition cursor-pointer disabled:opacity-60"
              title="Download Invoice as PDF"
            >
              {exportingType === 'pdf' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
              ) : (
                <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
              )}
              <span className="hidden sm:inline">Save PDF</span>
            </button>

            {/* WhatsApp Share Dropdown (Picture, PDF, or Text) */}
            <div className="relative">
              <button
                type="button"
                disabled={exportingType !== null}
                onClick={() => setWaMenuOpen((prev) => !prev)}
                className="flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 transition cursor-pointer disabled:opacity-60"
                title="Share Invoice via WhatsApp as Picture, PDF, or Text"
              >
                {exportingType ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" />
                )}
                <span>WhatsApp</span>
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {waMenuOpen && (
                <div className="absolute right-0 top-full mt-1.5 w-64 rounded-xl border border-[#D4AF37]/40 bg-[#18191D] shadow-2xl overflow-hidden z-50 text-xs">
                  <button
                    type="button"
                    onClick={() => handleShareViaWhatsApp('png')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#23252C] border-b border-zinc-800 flex items-center gap-2.5 text-white cursor-pointer"
                  >
                    <ImageIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <p className="font-bold">Share as Picture (PNG)</p>
                      <p className="text-[10px] text-zinc-400">Attach on WhatsApp or Ctrl+V paste</p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleShareViaWhatsApp('pdf')}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#23252C] border-b border-zinc-800 flex items-center gap-2.5 text-white cursor-pointer"
                  >
                    <FileText className="w-4 h-4 text-[#F1D78A] shrink-0" />
                    <div>
                      <p className="font-bold">Share as PDF Document</p>
                      <p className="text-[10px] text-zinc-400">Send official A4 PDF to WhatsApp</p>
                    </div>
                  </button>

                  <a
                    href={whatsappShareUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setWaMenuOpen(false)}
                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#23252C] flex items-center gap-2.5 text-zinc-200 cursor-pointer"
                  >
                    <MessageCircle className="w-4 h-4 text-sky-400 shrink-0" />
                    <div>
                      <p className="font-semibold">Send Text Summary Only</p>
                      <p className="text-[10px] text-zinc-400">Opens chat with written details</p>
                    </div>
                  </a>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Share Status / Customer WhatsApp Chat Helper Banner (Hidden in Print) */}
        {shareFeedback && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 rounded-xl border border-emerald-300 bg-emerald-50 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 no-print">
            <div className="flex items-start gap-2 text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                {shareFeedback.sharedNatively ? (
                  <p className="font-semibold">
                    Invoice {shareFeedback.mode === 'png' ? 'Picture' : 'PDF'} shared via device share sheet!
                  </p>
                ) : (
                  <>
                    <p className="font-semibold">
                      {shareFeedback.mode === 'png'
                        ? `Invoice Picture (${shareFeedback.filename}) downloaded${
                            shareFeedback.copiedToClipboard ? ' & copied to clipboard!' : '!'
                          }`
                        : `Invoice PDF (${shareFeedback.filename}) downloaded!`}
                    </p>
                    <p className="text-[11px] text-emerald-700">
                      {shareFeedback.copiedToClipboard
                        ? `Open ${customerName}'s WhatsApp chat below and press Ctrl+V (or attach the downloaded PNG).`
                        : `Open ${customerName}'s WhatsApp chat below and attach "${shareFeedback.filename}".`}
                    </p>
                  </>
                )}
              </div>
            </div>

            {!shareFeedback.sharedNatively && (
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shrink-0 transition"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Open Customer WhatsApp</span>
              </a>
            )}
          </div>
        )}

        {printablePdfFallback && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 rounded-xl border border-amber-300 bg-amber-50 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 no-print">
            <div className="flex items-start gap-2 text-amber-950">
              <Printer className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Printable 1-Page PDF Ready ({printablePdfFallback.filename})
                </p>
                <p className="text-[11px] text-amber-800">
                  Direct printing is restricted inside embedded preview mode. Your 1-page PDF has been downloaded — click &quot;Open &amp; Print PDF&quot; to print directly.
                </p>
              </div>
            </div>
            <a
              href={printablePdfFallback.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-zinc-900 hover:bg-black text-[#F1D78A] font-bold text-xs shrink-0 transition"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Open &amp; Print PDF</span>
            </a>
          </div>
        )}

        {shareError && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 rounded-xl border border-rose-300 bg-rose-50 text-xs flex items-center gap-2 text-rose-800 no-print">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            <span>{shareError}</span>
          </div>
        )}

        {/* Printable Invoice Body */}
        <div
          id="printable-invoice-sheet"
          ref={invoiceBodyRef}
          className={`${bodyPaddingClass} text-black bg-white subpixel-antialiased print:bg-white print:text-black`}
        >
          {/* Top Brand Header */}
          <div
            className={`bill-head flex ${isThermal ? 'flex-col' : 'flex-col sm:flex-row'} justify-between items-start ${
              isThermal ? '' : 'sm:items-center'
            } ${isDenseBill ? 'pb-3 gap-2.5' : isCompactBill ? 'pb-4 gap-3' : 'pb-5 gap-4'} border-b-2 border-[#B38B22]/60`}
          >
            <div>
              <div className="flex items-center gap-3">
                {settings.logoUrl ? (
                  <img
                    src={settings.logoUrl}
                    crossOrigin={settings.logoUrl.startsWith('http') ? 'anonymous' : undefined}
                    alt={settings.businessName}
                    className={`${isDenseBill ? 'w-10 h-10' : 'w-11 h-11'} rounded-full object-cover border-2 border-[#B38B22]`}
                  />
                ) : (
                  <div className={`${isDenseBill ? 'w-10 h-10' : 'w-11 h-11'} rounded-full border-2 border-[#B38B22] flex items-center justify-center bg-[#121212] shrink-0`}>
                    <span className="font-cinzel text-base font-black text-[#D4AF37]">SB</span>
                  </div>
                )}
                <div>
                  <h1 className={`${isDenseBill ? 'text-xl sm:text-2xl' : 'text-2xl sm:text-3xl'} font-black font-cinzel tracking-wider text-black leading-tight`}>
                    {settings.businessName}
                  </h1>
                  <p className="text-[11px] font-bold tracking-widest uppercase text-zinc-800 font-cinzel">
                    {settings.tagline}
                  </p>
                  <p className="text-[11px] font-extrabold text-[#6E500A] font-cinzel">
                    Proprietor: {settings.ownerName || 'RANA ASIM'}
                  </p>
                </div>
              </div>
              <div className={`${isDenseBill ? 'mt-1.5 text-[11px]' : 'mt-2.5 text-xs'} font-semibold text-black space-y-0.5`}>
                <p className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-[#6E500A] shrink-0" />
                  <span>{settings.address}</span>
                </p>
                <p className="flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-[#6E500A] shrink-0" />
                  <span>Phone: {settings.phone} | WhatsApp: {formattedWhatsappDisplay}</span>
                </p>
              </div>
            </div>

            <div className="bill-meta text-left sm:text-right">
              <span className={`inline-block ${isDenseBill ? 'px-2.5 py-1 text-[11px]' : 'px-3.5 py-1.5 text-xs'} rounded bg-[#F3E9C9] text-black border-2 border-[#B38B22] font-black font-cinzel tracking-wider print:border-black print:text-black print:bg-zinc-100`}>
                {getDocTitle()}
              </span>
              <p className={`${isDenseBill ? 'mt-1.5' : 'mt-2'} text-xs font-mono font-semibold text-zinc-900`}>
                Doc Ref: <span className="font-black text-black">{invoiceNo}</span>
              </p>
              <p className="text-xs font-semibold text-zinc-900">
                Date: <span className="font-extrabold text-black">{dateStr}</span>
              </p>
              {booking && (
                <p className="text-xs font-semibold text-zinc-900">
                  Status: <span className="uppercase font-black text-[#6E500A] print:text-black">{booking.status.replace('_', ' ')}</span>
                </p>
              )}
            </div>
          </div>

          {/* Customer & Event Details */}
          <div className={`bill-info grid grid-cols-1 sm:grid-cols-2 ${isDenseBill ? 'gap-3 my-2.5 p-2.5' : isCompactBill ? 'gap-4 my-3.5 p-3' : 'gap-6 my-5 p-4'} rounded-xl bg-[#F7F5EE] border-2 border-zinc-300 print:bg-zinc-50 print:border-zinc-400`}>
            <div>
              <p className="text-[10px] uppercase font-black tracking-wider text-zinc-800 font-cinzel">Client Details</p>
              <p className={`${isDenseBill ? 'text-sm' : 'text-base'} font-black text-black mt-0.5`}>{customerName}</p>
              <p className="text-xs font-bold text-zinc-900">Phone: {customerPhone}</p>
              {customerAddress !== '-' && <p className="text-[11px] font-semibold text-zinc-900">{customerAddress}</p>}
            </div>

            {booking && (
              <div>
                <p className="text-[10px] uppercase font-black tracking-wider text-zinc-800 font-cinzel">Rental &amp; Event Schedule</p>
                <div className={`grid grid-cols-2 ${isDenseBill ? 'gap-1.5 mt-1' : 'gap-2 mt-1.5'} text-xs`}>
                  <div>
                    <span className="text-zinc-700 font-bold block text-[10px]">Pickup Date:</span>
                    <span className="font-black text-black">{booking.deliveryDate}</span>
                  </div>
                  <div>
                    <span className="text-zinc-700 font-bold block text-[10px]">Event Date:</span>
                    <span className="font-black text-[#6E500A] print:text-black">{booking.eventDate}</span>
                  </div>
                  <div>
                    <span className="text-zinc-700 font-bold block text-[10px]">Expected Return:</span>
                    <span className="font-black text-black">{booking.expectedReturnDate}</span>
                  </div>
                  <div>
                    <span className="text-zinc-700 font-bold block text-[10px]">Actual Handover:</span>
                    <span className="font-extrabold text-zinc-900">{booking.actualHandoverDate ? booking.actualHandoverDate.split('T')[0] : 'Pending'}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Items as photo cards (80mm POS keeps the narrow table below) */}
          {!isThermal && (
            <div className="my-3">
              <div className="bill-items-title">
                <span>Your Items</span>
                {booking && (
                  <span>
                    Rental Period: {booking.rentalStartDate} to {booking.expectedReturnDate}
                  </span>
                )}
              </div>
              <div className={`bill-cards bill-cards-${Math.min(4, billCards.length)}`}>
                {billCards.map((card, idx) => (
                  <div key={idx} className="bill-card">
                    {card.image ? (
                      <img
                        src={card.image}
                        crossOrigin={card.image.startsWith('http') ? 'anonymous' : undefined}
                        alt={card.name}
                        className="bill-card-photo"
                      />
                    ) : (
                      <div className="bill-card-photo" />
                    )}
                    <div className="bill-card-body">
                      {card.category && <p className="bill-card-category">{card.category}</p>}
                      <p className="bill-card-name">{card.name}</p>
                      <p className="bill-card-meta">
                        {card.size ? `Size ${card.size} • ` : ''}Qty: {card.quantity}
                      </p>
                      {card.standard > card.agreed && <p className="bill-card-old">{formatPKR(card.standard)}</p>}
                      <p className="bill-card-price">
                        {booking ? 'Rent' : 'Price'}: {formatPKR(card.agreed)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {isThermal && (
          <div className={`${isDenseBill ? 'my-2.5' : isCompactBill ? 'my-3.5' : 'my-5'} w-full rounded-lg border-2 border-zinc-400 overflow-hidden`}>
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#EFE4C2] text-black font-black uppercase font-cinzel text-[11px] border-b-2 border-[#B38B22] print:bg-zinc-200 print:text-black">
                <tr>
                  <th className={isDenseBill ? 'px-2.5 py-1.5' : 'px-2.5 sm:px-3.5 py-2'}>
                    Item Description{bookingLineItems.length > 1 ? ` (${bookingLineItems.length} Outfits • ${itemQuantity} pcs)` : ''}
                  </th>
                  {!isThermal && <th className={isDenseBill ? 'px-2 py-1.5' : 'px-2 sm:px-3 py-2'}>Type</th>}
                  {!isThermal && <th className={`${isDenseBill ? 'px-2 py-1.5' : 'px-2 sm:px-3 py-2'} text-right`}>Standard Rate</th>}
                  <th className={`${isDenseBill ? 'px-2.5 py-1.5' : 'px-2.5 sm:px-3.5 py-2'} text-right`}>Agreed Rate</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-300 bg-white">
                {booking && bookingLineItems.length > 0 ? (
                  bookingLineItems.map((item, idx) => (
                    <tr key={`${item.productId}-${idx}`}>
                      <td className={`${isDenseBill ? 'px-2.5 py-1.5' : isCompactBill ? 'px-2.5 py-2' : 'px-2.5 sm:px-3.5 py-2.5'} font-semibold text-black align-middle`}>
                        <div className="bill-dress">
                          {item.productImage && (
                            <img
                              src={item.productImage}
                              crossOrigin={item.productImage.startsWith('http') ? 'anonymous' : undefined}
                              alt={item.productName}
                              className="bill-photo"
                            />
                          )}
                          <div className="min-w-0">
                            <p className={`font-black ${isDenseBill ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'} text-black break-words leading-tight`}>
                              {item.productName}
                            </p>
                            <p className={`${isDenseBill ? 'text-[10px]' : 'text-[11px]'} font-semibold text-zinc-800 break-words mt-0.5`}>
                              <span className="inline-block mr-1.5 px-1.5 py-0.5 rounded bg-zinc-200 text-black font-black font-mono text-[10px]">
                                Qty: {item.quantity || 1}
                              </span>
                              {item.category ? `${item.category}${item.size ? ` • Size ${item.size}` : ''}` : ''}
                              {bookingLineItems.length === 1
                                ? `${item.category ? ' • ' : ''}Rental Period: ${booking.rentalStartDate} to ${booking.expectedReturnDate}`
                                : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      {!isThermal && (
                        <td className={`${isDenseBill ? 'px-2 py-1.5 text-[11px]' : 'px-2 sm:px-3 py-2'} font-bold text-black uppercase whitespace-nowrap align-middle`}>
                          Rental
                        </td>
                      )}
                      {!isThermal && (
                        <td className={`${isDenseBill ? 'px-2 py-1.5 text-[11px]' : 'px-2 sm:px-3 py-2'} text-right font-semibold text-zinc-600 line-through whitespace-nowrap align-middle`}>
                          {formatPKR((item.defaultRentalPrice || 0) * Math.max(1, item.quantity || 1))}
                        </td>
                      )}
                      <td className={`${isDenseBill ? 'px-2.5 py-1.5 text-xs sm:text-sm' : 'px-2.5 sm:px-3.5 py-2 text-sm sm:text-base'} text-right font-black text-black whitespace-nowrap align-middle`}>
                        {formatPKR(item.negotiatedRentalPrice || 0)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td className="px-2.5 sm:px-3.5 py-3 font-semibold text-black align-top">
                      <div className="bill-dress">
                        {sale?.productImage && (
                          <img
                            src={sale.productImage}
                            crossOrigin={sale.productImage.startsWith('http') ? 'anonymous' : undefined}
                            alt="Dress"
                            className="bill-photo"
                          />
                        )}
                        <div className="min-w-0">
                          <p className="font-black text-sm sm:text-base text-black break-words leading-snug">
                            {sale?.productName || 'Bridal Dress Item'}
                          </p>
                          <p className="text-[11px] sm:text-xs font-semibold text-zinc-800 break-words mt-0.5">
                            <span className="inline-block mr-2 px-1.5 py-0.5 rounded bg-zinc-200 text-black font-black font-mono text-[10px]">
                              Qty: {itemQuantity}
                            </span>
                            Boutique Sale
                          </p>
                        </div>
                      </div>
                    </td>
                    {!isThermal && (
                      <td className="px-2 sm:px-3 py-3 font-bold text-black uppercase whitespace-nowrap align-middle">
                        Direct Sale
                      </td>
                    )}
                    {!isThermal && (
                      <td className="px-2 sm:px-3 py-3 text-right font-semibold text-zinc-600 line-through whitespace-nowrap align-middle">
                        {formatPKR(sale?.defaultPrice || 0)}
                      </td>
                    )}
                    <td className="px-2.5 sm:px-3.5 py-3 text-right font-black text-black text-sm sm:text-base whitespace-nowrap align-middle">
                      {formatPKR(sale?.negotiatedPrice || 0)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          )}

          {/* Financial Breakdown Calculation */}
          <div className={`bill-totals flex flex-col sm:flex-row justify-between items-start ${isDenseBill ? 'my-2.5 gap-3' : isCompactBill ? 'my-3.5 gap-4' : 'my-5 gap-6'}`}>
            <div className={`w-full sm:w-1/2 ${isDenseBill ? 'p-2.5 space-y-1 text-[11px]' : isCompactBill ? 'p-3 space-y-1.5 text-xs' : 'p-4 space-y-2 text-xs'} rounded-xl border-2 border-zinc-300 bg-[#F7F5EE] print:bg-zinc-50 print:border-zinc-400`}>
              <p className="font-black text-black font-cinzel text-[11px] uppercase flex items-center gap-1.5">
                <Shield className="w-3.5 h-3.5 text-[#6E500A]" />
                Security Escrow &amp; ID Record
              </p>
              {booking ? (
                <>
                  <div className="flex justify-between font-semibold text-zinc-800">
                    <span>Cash Security Deposit:</span>
                    <span className="font-black text-[#6E500A] print:text-black">
                      {cashSecurityHeld > 0
                        ? formatPKR(cashSecurityHeld)
                        : booking.securityDepositAmount > 0 && booking.status !== 'rented_out' && booking.status !== 'returned'
                        ? `Due at Pickup (${formatPKR(booking.securityDepositAmount)})`
                        : 'PKR 0'}
                    </span>
                  </div>
                  <div className="flex justify-between font-semibold text-zinc-800">
                    <span>Original ID Card Security:</span>
                    <span className="font-black text-black">
                      {booking.idCardStatus === 'returned'
                        ? 'Returned to Customer'
                        : booking.idCardStatus === 'held_by_studio' ||
                          (booking.status === 'rented_out' && (booking.holdOriginalIdCard || booking.securityType === 'id_card'))
                        ? 'Held by Studio'
                        : booking.holdOriginalIdCard || booking.idCardStatus === 'expected_at_pickup'
                        ? 'Expected at Pickup'
                        : 'Not Used'}
                    </span>
                  </div>
                  {(booking.holdOriginalIdCard ||
                    booking.idCardStatus === 'held_by_studio' ||
                    booking.idCardStatus === 'returned' ||
                    booking.securityType === 'id_card') && (
                    <div className="flex justify-between font-semibold text-zinc-800">
                      <span>ID Type &amp; Number:</span>
                      <span className="font-mono font-bold text-black">
                        {booking.idCardType || 'CNIC'}
                        {booking.idCardNumberMasked ? ` (${booking.idCardNumberMasked})` : ''}
                      </span>
                    </div>
                  )}
                  {booking.status === 'returned' && ((booking.damageDeduction || 0) > 0 || (booking.lateFees || 0) > 0) && (
                    <div className="flex justify-between font-bold text-rose-800 print:text-black pt-1 border-t border-zinc-300">
                      <span>Damage / Late Charges:</span>
                      <span>{formatPKR((booking.damageDeduction || 0) + (booking.lateFees || 0))}</span>
                    </div>
                  )}
                  {booking.status === 'returned' && cashSecurityHeld > 0 && (
                    <div className="flex justify-between font-bold text-emerald-800 print:text-black">
                      <span>Cash Security Refunded:</span>
                      <span>{formatPKR(booking.refundAmount || 0)}</span>
                    </div>
                  )}
                  <p className={`${isDenseBill ? 'text-[10px] leading-tight mt-1' : 'text-[11px] mt-1.5'} font-medium text-zinc-800 italic`}>
                    *Policy: Remaining rental balance &amp; security collateral (Original ID Card or Custom Cash) are mandatory at pickup and returned upon inspection.
                  </p>
                </>
              ) : (
                <p className="font-semibold text-zinc-800">Direct boutique sale transaction.</p>
              )}
            </div>

            <div className={`w-full sm:w-1/2 ${isDenseBill ? 'space-y-1' : 'space-y-1.5'} text-xs`}>
              <div className={`flex justify-between ${isDenseBill ? 'py-1' : 'py-1.5'} border-b border-zinc-300 font-semibold text-zinc-900`}>
                <span>Agreed Base Price:</span>
                <span className="font-black text-black text-sm">
                  {formatPKR(booking?.negotiatedRentalPrice || sale?.negotiatedPrice || 0)}
                </span>
              </div>
              {(booking?.additionalCharges || sale?.additionalCharges || 0) > 0 && (
                <div className={`flex justify-between ${isDenseBill ? 'py-1' : 'py-1.5'} border-b border-zinc-300 font-semibold text-zinc-900`}>
                  <span>Additional Services:</span>
                  <span className="font-black text-black text-sm">
                    +{formatPKR(booking?.additionalCharges || sale?.additionalCharges || 0)}
                  </span>
                </div>
              )}
              {(booking?.discount || sale?.discount || 0) > 0 && (
                <div className={`flex justify-between ${isDenseBill ? 'py-1' : 'py-1.5'} border-b border-zinc-300 font-bold text-emerald-800`}>
                  <span>Special Courtesy Discount:</span>
                  <span className="font-black text-sm">
                    -{formatPKR(booking?.discount || sale?.discount || 0)}
                  </span>
                </div>
              )}
              <div className={`flex justify-between ${isDenseBill ? 'py-1' : 'py-1.5'} border-b-2 border-zinc-400 text-sm font-black text-black`}>
                <span>Net Payable (After Discount):</span>
                <span className="text-black text-base font-black">
                  {formatPKR(booking ? bookingNetPayable : sale?.finalAmount || 0)}
                </span>
              </div>
              <div className={`flex justify-between ${isDenseBill ? 'py-1' : 'py-1.5'} font-extrabold text-emerald-800 text-sm`}>
                <span>Amount Paid (Advance &amp; Received):</span>
                <span className="font-black">
                  {formatPKR(booking ? bookingRentalPaid : sale?.paidAmount ?? payment?.amount ?? 0)}
                </span>
              </div>
              <div className={`flex justify-between ${isDenseBill ? 'py-1.5 px-3 text-sm' : 'py-2 px-3.5 text-base'} rounded-lg bg-[#F3E9C9] border-2 border-[#B38B22] font-black text-black print:bg-zinc-100`}>
                <span>Balance Due:</span>
                <span>{formatPKR(booking ? bookingBalanceDue : sale?.remainingBalance || 0)}</span>
              </div>
            </div>
          </div>

          {/* Included Accessories Note if Present */}
          {(booking?.accessories?.some((a) => a.isIncluded) || sale?.accessories?.some((a) => a.isIncluded)) && (
            <div className={`${isDenseBill ? 'mt-2.5 p-2.5 text-[11px]' : 'mt-3.5 p-3 text-xs'} rounded-xl border-2 border-zinc-300 bg-[#F7F5EE] print:bg-zinc-50 print:border-zinc-400`}>
              <p className="text-[11px] font-black uppercase font-cinzel text-black mb-0.5">
                Included Matching Components &amp; Accessories (Complimentary / No Charge):
              </p>
              <p className="text-black font-bold">
                {(booking?.accessories || sale?.accessories || [])
                  .filter((a) => a.isIncluded)
                  .map((a) => a.printName || a.name)
                  .join(' • ')}
              </p>
            </div>
          )}

          {/* Custom Bill Shraits (Terms & Conditions) */}
          <div className={`${isDenseBill ? 'mt-2.5 pt-2.5 space-y-1' : 'mt-4 pt-3 space-y-1.5'} border-t-2 border-zinc-300 text-xs text-black`}>
            <div className="flex items-center justify-between">
              <p className="font-black uppercase font-cinzel text-black text-[11px]">
                Terms, Shraits &amp; Boutique Policies (شرائط و ضوابط):
              </p>
            </div>
            <div className={`${isDenseBill ? 'p-2.5 space-y-0.5 leading-snug' : 'p-3 space-y-1 leading-relaxed'} whitespace-pre-line bg-[#F7F5EE] rounded-xl border-2 border-zinc-300 text-black font-semibold`}>
              {termLines.map((line, i) => (
                <p key={i} dir="auto" className={`${isDenseBill ? 'text-[10.5px]' : 'text-[11px]'} font-semibold text-black`}>
                  {line}
                </p>
              ))}
            </div>
          </div>

          {/* Optional Bank / Mobile Payment Details for Direct Transfer */}
          {hasBankDetails && (
            <div className={`${isDenseBill ? 'mt-2.5 p-2.5 space-y-1' : 'mt-3.5 p-3 space-y-1.5'} rounded-xl border-2 border-zinc-300 bg-[#F7F5EE] text-xs`}>
              <p className="font-black uppercase font-cinzel text-black text-[11px] flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5 text-[#6E500A] print:text-black" />
                <span>Official Bank &amp; Mobile Payment Accounts (Raast / EasyPaisa / JazzCash)</span>
              </p>
              <div className={`grid grid-cols-1 sm:grid-cols-2 ${isDenseBill ? 'lg:grid-cols-3 gap-x-4 gap-y-0.5 text-[11px]' : 'gap-x-6 gap-y-1 text-xs'} font-semibold text-zinc-900`}>
                {bank.bankName && (
                  <p>
                    Bank: <strong className="font-black text-black">{bank.bankName}</strong>
                  </p>
                )}
                {bank.accountTitle && (
                  <p>
                    Account Title: <strong className="font-black text-black">{bank.accountTitle}</strong>
                  </p>
                )}
                {bank.accountNumber && (
                  <p className="font-mono">
                    Account #: <strong className="font-black text-black">{bank.accountNumber}</strong>
                  </p>
                )}
                {bank.iban && (
                  <p className="font-mono">
                    IBAN: <strong className="font-black text-black">{bank.iban}</strong>
                  </p>
                )}
                {bank.easypaisaNumber && (
                  <p className="font-mono">
                    EasyPaisa: <strong className="font-black text-emerald-800 print:text-black">{bank.easypaisaNumber}</strong>
                  </p>
                )}
                {bank.jazzcashNumber && (
                  <p className="font-mono">
                    JazzCash: <strong className="font-black text-amber-900 print:text-black">{bank.jazzcashNumber}</strong>
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Social Media & Connect With Us QR Codes Strip */}
          {activeQrItems.length > 0 && (
            <div className={`${isDenseBill ? 'mt-2.5 pt-2.5' : 'mt-3.5 pt-3'} border-t-2 border-zinc-300`}>
              <p className={`font-black uppercase font-cinzel text-black text-[11px] flex items-center gap-1.5 ${isDenseBill ? 'mb-1.5' : 'mb-2'}`}>
                <QrCode className="w-3.5 h-3.5 text-[#6E500A] print:text-black" />
                <span>Scan to Follow &amp; Connect with {settings.businessName}</span>
              </p>
              <div className={`flex flex-wrap items-start ${isDenseBill ? 'gap-2' : 'gap-2.5'}`}>
                {activeQrItems.map((item, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-col items-center ${isDenseBill ? 'p-1.5 min-w-[68px]' : 'p-2 min-w-[78px]'} rounded-xl border-2 border-zinc-300 bg-white shadow-xs`}
                  >
                    <QRCodeImage value={item.url} size={isDenseBill ? 48 : isCompactBill ? 56 : 64} />
                    <span className="mt-1 text-[10px] font-black uppercase tracking-wider text-black font-cinzel text-center">
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Signatures */}
          <div className={`${isDenseBill ? 'mt-3 pt-2 gap-6' : isCompactBill ? 'mt-4 pt-3 gap-6' : 'mt-6 pt-4 gap-8'} grid grid-cols-2 text-center text-xs`}>
            <div>
              <div className={`${isDenseBill ? 'h-7' : 'h-9'} border-b-2 border-zinc-700 flex items-end justify-center pb-1`}>
                <span className="font-mono text-xs font-bold text-black">Client Signature</span>
              </div>
              <p className="text-[10px] font-bold text-zinc-800 mt-1 uppercase font-cinzel">Authorized Client Acceptance</p>
            </div>
            <div>
              <div className={`${isDenseBill ? 'h-7' : 'h-9'} border-b-2 border-zinc-700 flex items-end justify-center pb-1`}>
                <span className="font-cinzel text-xs text-black font-black">
                  {settings.ownerName || 'RANA ASIM'} • {settings.businessName}
                </span>
              </div>
              <p className="text-[10px] font-bold text-zinc-800 mt-1 uppercase font-cinzel">Shop Owner / Authorized Signature</p>
            </div>
          </div>

        </div>
      </div>
    </div>,
    document.body
  );
};
