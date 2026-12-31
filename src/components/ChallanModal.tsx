import React, { useRef, useState } from 'react';
import { X, Image as ImageIcon, FileText, Printer, MessageCircle } from 'lucide-react';
import { Business, DispatchChallan } from '../types';
import {
  exportChallanA4PDF,
  exportElementAsWhatsAppPNG,
  printThermalSlip,
} from '../lib/exports';
import { buildWhatsAppUrl, formatDate, formatNumber, formatPKR } from '../lib/formatters';
import { useToast } from '../context/ToastContext';

interface ChallanModalProps {
  business: Business;
  challan: DispatchChallan | null;
  onClose: () => void;
  showProfit: boolean;
}

export const ChallanModal: React.FC<ChallanModalProps> = ({
  business,
  challan,
  onClose,
  showProfit,
}) => {
  const cardRef = useRef<HTMLDivElement>(null);
  const { showToast } = useToast();
  const [exportingPng, setExportingPng] = useState(false);

  if (!challan) return null;

  const title =
    challan.movementType === 'in'
      ? 'Purchase Receipt'
      : challan.movementType === 'out'
      ? 'Delivery Challan'
      : 'Stock Adjustment Slip';

  const handleDownloadWhatsAppPNG = async () => {
    if (!cardRef.current) return;
    setExportingPng(true);
    try {
      await exportElementAsWhatsAppPNG(cardRef.current, `${challan.referenceNo}-whatsapp-card.png`);
      showToast('HD Mobile WhatsApp Card downloaded!', 'success');
    } catch {
      showToast('Could not render PNG card.', 'error');
    } finally {
      setExportingPng(false);
    }
  };

  const handleWhatsAppShareText = () => {
    const lines = [
      `*${business.name}*`,
      `${title.toUpperCase()} — *${challan.referenceNo}*`,
      `Date: ${formatDate(challan.date)}`,
      `Party: ${challan.partyName || 'Cash Counter'}`,
      `────────────────`,
      ...challan.items.map(
        (i, idx) =>
          `${idx + 1}. ${i.name} (${formatNumber(i.quantity)} ${i.unit} × ${formatPKR(i.unitPrice)}) = *${formatPKR(i.totalValue)}*`
      ),
      `────────────────`,
      `*Grand Total: ${formatPKR(challan.grandTotal)}*`,
      challan.note ? `Note: ${challan.note}` : '',
      `— StyleInn Stock`,
    ]
      .filter(Boolean)
      .join('\n');

    window.open(buildWhatsAppUrl('', lines), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-3 sm:p-4 overflow-y-auto">
      <div className="editorial-card w-full max-w-xl my-6 overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-lg text-[#141619]">{title} Ready</h3>
            <p className="text-xs text-stone-500">
              Export as 400px WhatsApp HD Card, Official A4 PDF, or 80mm Thermal Slip
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-stone-400 hover:bg-stone-100"
            aria-label="Close challan modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Action Buttons */}
        <div className="p-4 bg-[#FAF8F5] border-b border-stone-200 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            onClick={() => void handleDownloadWhatsAppPNG()}
            disabled={exportingPng}
            className="btn-primary text-xs px-3"
          >
            <ImageIcon className="w-4 h-4" />
            {exportingPng ? 'Rendering...' : 'WhatsApp PNG'}
          </button>
          <button
            onClick={() => {
              exportChallanA4PDF(business, challan);
              showToast('Official A4 PDF downloaded!', 'success');
            }}
            className="btn-secondary text-xs px-3"
          >
            <FileText className="w-4 h-4 text-[#0F766E]" /> Official A4 PDF
          </button>
          <button
            onClick={() => printThermalSlip(business, challan)}
            className="btn-secondary text-xs px-3"
          >
            <Printer className="w-4 h-4 text-stone-700" /> 80mm Thermal
          </button>
          <button
            onClick={handleWhatsAppShareText}
            className="btn-secondary text-xs px-3 text-[#0F766E] border-[#CCFBF1] bg-[#F0FDFA]"
          >
            <MessageCircle className="w-4 h-4" /> WhatsApp Text
          </button>
        </div>

        {/* Crisp 400px Mobile WhatsApp Card Preview */}
        <div className="p-4 sm:p-6 bg-stone-100/80 flex justify-center overflow-x-auto">
          <div
            ref={cardRef}
            style={{ width: '400px' }}
            className="bg-white rounded-2xl border border-stone-200 shadow-card overflow-hidden shrink-0"
          >
            <div className="bg-[#0F766E] text-white p-5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] uppercase tracking-widest text-emerald-100 font-semibold">
                    {title}
                  </p>
                  <h4 className="font-display font-extrabold text-xl leading-tight mt-0.5">
                    {business.name}
                  </h4>
                  <p className="text-xs text-emerald-100 mt-1">
                    {business.address || business.city} • {business.phone}
                  </p>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t border-white/20 flex items-center justify-between text-xs">
                <span className="font-mono-num font-bold bg-white/15 px-2.5 py-1 rounded-lg">
                  {challan.referenceNo}
                </span>
                <span className="font-medium">{formatDate(challan.date)}</span>
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="bg-[#FAF8F5] rounded-xl p-3.5 border border-stone-200/80">
                <p className="text-[11px] uppercase tracking-wider text-stone-500 font-semibold">
                  {challan.movementType === 'in' ? 'Supplier' : 'Customer / Party'}
                </p>
                <p className="font-display font-bold text-base text-[#141619] mt-0.5">
                  {challan.partyName || 'Cash Counter'}
                </p>
                {challan.note && <p className="text-xs text-stone-500 mt-1">Note: {challan.note}</p>}
              </div>

              <div className="divide-y divide-stone-100">
                {challan.items.map((item, idx) => (
                  <div key={`${item.productId}-${idx}`} className="py-2.5 flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#141619] leading-snug">{item.name}</p>
                      <p className="font-mono-num text-xs text-stone-500 mt-0.5">
                        {item.sku} • {formatNumber(item.quantity)} {item.unit} × {formatPKR(item.unitPrice)}
                      </p>
                    </div>
                    <p className="font-mono-num font-bold text-sm text-[#141619] shrink-0">
                      {formatPKR(item.totalValue)}
                    </p>
                  </div>
                ))}
              </div>

              <div className="bg-[#F0FDFA] border border-[#CCFBF1] rounded-xl p-4 flex items-center justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#0F766E] uppercase tracking-wider">Grand Total</p>
                  {showProfit && challan.movementType === 'out' && (
                    <p className="text-[11px] text-stone-600 mt-0.5">
                      Est. Profit: <span className="font-mono-num font-semibold">{formatPKR(challan.estimatedProfit)}</span>
                    </p>
                  )}
                </div>
                <p className="font-mono-num font-extrabold text-2xl text-[#0F766E]">
                  {formatPKR(challan.grandTotal)}
                </p>
              </div>

              <p className="text-[11px] text-center text-stone-400 pt-1">
                Generated via StyleInn Stock • styleinn.co.uk
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
