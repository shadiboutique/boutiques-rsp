import React, { useEffect, useMemo, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import { useBoutique } from '../context/BoutiqueContext';
import {
  X,
  Download,
  Printer,
  Mail,
  CheckCircle2,
  FileText,
  User,
  Copy,
} from 'lucide-react';

export interface ReportPdfBuildOptions {
  recipientName: string;
  recipientEmail: string;
  customNote: string;
  clientSafeMode: boolean;
  includeTransactionDetails: boolean;
}

interface ReportPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  reportTitle: string;
  periodLabel: string;
  summaryText: string;
  supportsTransactionToggle?: boolean;
  supportsClientSafeToggle?: boolean;
  buildPdf: (options: ReportPdfBuildOptions) => { doc: jsPDF; filename: string };
}

export const ReportPdfModal: React.FC<ReportPdfModalProps> = ({
  isOpen,
  onClose,
  reportTitle,
  periodLabel,
  summaryText,
  supportsTransactionToggle = false,
  supportsClientSafeToggle = false,
  buildPdf,
}) => {
  const { customers, settings } = useBoutique();
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [customNote, setCustomNote] = useState('');
  const [clientSafeMode, setClientSafeMode] = useState(true);
  const [includeTransactionDetails, setIncludeTransactionDetails] = useState(true);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setStatusNotice(null);
  }, [isOpen, periodLabel, reportTitle]);

  const built = useMemo(() => {
    if (!isOpen) return null;
    return buildPdf({
      recipientName,
      recipientEmail,
      customNote,
      clientSafeMode,
      includeTransactionDetails,
    });
  }, [
    isOpen,
    buildPdf,
    recipientName,
    recipientEmail,
    customNote,
    clientSafeMode,
    includeTransactionDetails,
  ]);

  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !built) {
      setPdfPreviewUrl(null);
      return;
    }
    const blob = built.doc.output('blob');
    const url = URL.createObjectURL(blob);
    setPdfPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [isOpen, built]);

  if (!isOpen || !built) return null;

  const handleCustomerPick = (custId: string) => {
    setSelectedCustomerId(custId);
    const found = customers.find((c) => c.id === custId);
    if (found) {
      setRecipientName(found.name);
    }
  };

  const handleDownloadPdf = () => {
    built.doc.save(built.filename);
    setStatusNotice(`Downloaded "${built.filename}". Ready for printing or email attachment.`);
  };

  const handlePrintPdf = () => {
    try {
      const win = iframeRef.current?.contentWindow;
      if (win) {
        win.focus();
        win.print();
        setStatusNotice('Sent formatted PDF directly to print dialog.');
        return;
      }
    } catch {
      // Fallback to document print if embedded PDF viewer blocks programmatic print
    }
    built.doc.autoPrint();
    built.doc.save(built.filename);
    setStatusNotice(
      `Downloaded "${built.filename}" with print preset enabled — open it to print.`
    );
  };

  const buildEmailBody = () => {
    const greeting = recipientName.trim()
      ? `Dear ${recipientName.trim()},`
      : 'Assalam-o-Alaikum,';
    const noteBlock = customNote.trim() ? `\n${customNote.trim()}\n` : '';
    const storeName = settings.businessName || 'BOUTIQUE RSP';
    const contactLine = [
      settings.phone ? `Tel: ${settings.phone}` : null,
      settings.whatsapp ? `WhatsApp: ${settings.whatsapp}` : null,
    ]
      .filter(Boolean)
      .join(' | ');

    return (
      `${greeting}\n\n` +
      `Please find attached the formatted PDF report: ${reportTitle} (${periodLabel}).${noteBlock}\n\n` +
      `${summaryText}\n\n` +
      `Warm regards,\n${storeName}` +
      (settings.ownerName ? ` — ${settings.ownerName}` : '') +
      (contactLine ? `\n${contactLine}` : '')
    );
  };

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(buildEmailBody());
      setStatusNotice('Formatted report summary copied to clipboard.');
    } catch {
      setStatusNotice('Summary ready in email draft.');
    }
  };

  const handleEmailClient = () => {
    built.doc.save(built.filename);
    const subject = `${settings.businessName || 'BOUTIQUE RSP'} – ${reportTitle} (${periodLabel})`;
    const body = buildEmailBody();
    const mailto = `mailto:${encodeURIComponent(recipientEmail.trim())}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(body)}`;

    const a = document.createElement('a');
    a.href = mailto;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);

    setStatusNotice(
      `Downloaded "${built.filename}" and opened your email app — please attach the downloaded PDF before sending.`
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-3 sm:p-5 no-print">
      <div className="w-full max-w-6xl max-h-[92vh] flex flex-col rounded-2xl border border-[#C5A85C]/40 bg-[#111216] shadow-2xl overflow-hidden">
        {/* Top Modal Bar */}
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-zinc-800 bg-[#15161B]">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-[#D4AF37] shrink-0" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold font-cinzel text-white truncate">
                Export, Print &amp; Email Formatted PDF
              </h3>
              <p className="text-[11px] text-zinc-400 truncate">
                {reportTitle} · {periodLabel}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition cursor-pointer shrink-0"
            aria-label="Close PDF export modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Grid: Left Controls + Right Live PDF Preview */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 sm:p-5">
          {/* Left Panel: Client Recipient & Export Actions */}
          <div className="lg:col-span-4 space-y-4 text-xs">
            <div className="space-y-3 rounded-xl border border-zinc-800 bg-[#16171C] p-4">
              <div className="flex items-center gap-2 text-[#F1D78A] font-bold font-cinzel uppercase text-[11px]">
                <User className="w-3.5 h-3.5" />
                <span>Client / Recipient Options</span>
              </div>

              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  Quick-Fill from Clients CRM (Optional)
                </label>
                <select
                  value={selectedCustomerId}
                  onChange={(e) => handleCustomerPick(e.target.value)}
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white focus:border-[#D4AF37] focus:outline-none cursor-pointer"
                >
                  <option value="">-- Enter manually or select client --</option>
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  Prepared For (Printed on PDF Header)
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="e.g. Mrs. Ayesha / Audit Partner"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  Recipient Email Address
                </label>
                <input
                  type="email"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  placeholder="client@example.com"
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] text-zinc-400 mb-1">
                  Cover Note on PDF &amp; Email (Optional)
                </label>
                <textarea
                  rows={2}
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                  placeholder="e.g. Monthly statement & reconciliation summary attached."
                  className="w-full rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-white placeholder-zinc-500 focus:border-[#D4AF37] focus:outline-none resize-none"
                />
              </div>

              {(supportsClientSafeToggle || supportsTransactionToggle) && (
                <div className="pt-2 border-t border-zinc-800 space-y-2">
                  {supportsClientSafeToggle && (
                    <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={clientSafeMode}
                        onChange={(e) => setClientSafeMode(e.target.checked)}
                        className="rounded border-zinc-700 text-[#D4AF37] focus:ring-[#D4AF37]"
                      />
                      <span>Client-Safe Statement (hide internal inventory cost base)</span>
                    </label>
                  )}

                  {supportsTransactionToggle && (
                    <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includeTransactionDetails}
                        onChange={(e) => setIncludeTransactionDetails(e.target.checked)}
                        className="rounded border-zinc-700 text-[#D4AF37] focus:ring-[#D4AF37]"
                      />
                      <span>Include Itemized Payments &amp; Expenses Ledger</span>
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* Action Buttons */}
            <div className="space-y-2">
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4AF37] to-[#AA7C11] px-4 py-2.5 text-xs font-bold text-black hover:brightness-110 transition shadow-lg cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Formatted PDF</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handlePrintPdf}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[#D4AF37]/50 bg-[#18191D] px-3 py-2 text-xs font-bold text-[#F1D78A] hover:bg-[#D4AF37]/15 transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print PDF</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopySummary}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs font-semibold text-zinc-200 hover:border-[#D4AF37] hover:text-white transition cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>Copy Summary</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleEmailClient}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition cursor-pointer"
              >
                <Mail className="w-4 h-4" />
                <span>Download PDF &amp; Email to Client</span>
              </button>
            </div>

            {statusNotice && (
              <div className="p-3 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-[11px] flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{statusNotice}</span>
              </div>
            )}
          </div>

          {/* Right Panel: Live A4 PDF Preview */}
          <div className="lg:col-span-8 flex flex-col rounded-xl border border-zinc-800 bg-[#0B0C0F] overflow-hidden min-h-[420px]">
            <div className="px-3.5 py-2 border-b border-zinc-800 bg-[#141519] flex items-center justify-between text-[11px] text-zinc-400">
              <span className="font-mono truncate">{built.filename}</span>
              <span className="whitespace-nowrap shrink-0">A4 Portrait · Ready for Print / Email</span>
            </div>
            {pdfPreviewUrl ? (
              <iframe
                ref={iframeRef}
                src={pdfPreviewUrl}
                title="Formatted Report PDF Preview"
                className="w-full flex-1 min-h-[460px] lg:min-h-[540px] bg-white"
              />
            ) : (
              <div className="flex-1 flex items-center justify-center text-xs text-zinc-500 p-8">
                Generating formatted PDF document preview...
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
