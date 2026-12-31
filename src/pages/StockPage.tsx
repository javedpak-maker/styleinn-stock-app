import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  SlidersHorizontal,
  Plus,
  Trash2,
  FileCheck2,
} from 'lucide-react';
import { ChallanItem, DispatchChallan, MovementType } from '../types';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { ChallanModal } from '../components/ChallanModal';
import {
  formatDateTime,
  formatNumber,
  formatPKR,
  generateReferenceNo,
} from '../lib/formatters';

interface LineDraft {
  id: string;
  productId: string;
  quantity: string;
  unitPrice: string;
}

export const StockPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { business, products, suppliers, movements, appMode, recordStockMovement } = useApp();
  const { showToast } = useToast();
  const isOwner = appMode === 'owner';

  const initialTab = (searchParams.get('tab') as MovementType) || 'in';
  const [activeTab, setActiveTab] = useState<MovementType>(
    initialTab === 'out' || initialTab === 'adjustment' ? initialTab : 'in'
  );

  // Multi-item cart for Stock In / Stock Out
  const [lines, setLines] = useState<LineDraft[]>([
    {
      id: 'line-1',
      productId: products[0]?.id || '',
      quantity: '1',
      unitPrice: String(
        initialTab === 'out' ? products[0]?.sale_price ?? 0 : products[0]?.purchase_price ?? 0
      ),
    },
  ]);

  const [partyName, setPartyName] = useState('');
  const [selectedSupplierId, setSelectedSupplierId] = useState(suppliers[0]?.id || '');
  const [referenceNo, setReferenceNo] = useState(() =>
    generateReferenceNo(initialTab === 'out' ? 'DISP' : initialTab === 'adjustment' ? 'ADJ' : 'PO')
  );
  const [note, setNote] = useState('');
  const [adjProductId, setAdjProductId] = useState(products[0]?.id || '');
  const [adjDelta, setAdjDelta] = useState('-1');
  const [adjReason, setAdjReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [activeChallan, setActiveChallan] = useState<DispatchChallan | null>(null);

  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const switchTab = (next: MovementType) => {
    setActiveTab(next);
    setReferenceNo(generateReferenceNo(next === 'out' ? 'DISP' : next === 'adjustment' ? 'ADJ' : 'PO'));
    setLines((prev) =>
      prev.map((line) => {
        const prod = productMap.get(line.productId);
        if (!prod) return line;
        return {
          ...line,
          unitPrice: String(next === 'out' ? prod.sale_price : prod.purchase_price),
        };
      })
    );
  };

  const handleLineProductChange = (lineId: string, productId: string) => {
    const prod = productMap.get(productId);
    setLines((prev) =>
      prev.map((l) =>
        l.id === lineId
          ? {
              ...l,
              productId,
              unitPrice: prod
                ? String(activeTab === 'out' ? prod.sale_price : prod.purchase_price)
                : l.unitPrice,
            }
          : l
      )
    );
  };

  const addLine = () => {
    const defaultProd = products[0];
    setLines((prev) => [
      ...prev,
      {
        id: `line-${Date.now()}`,
        productId: defaultProd?.id || '',
        quantity: '1',
        unitPrice: String(
          activeTab === 'out' ? defaultProd?.sale_price ?? 0 : defaultProd?.purchase_price ?? 0
        ),
      },
    ]);
  };

  const removeLine = (lineId: string) => {
    if (lines.length <= 1) return;
    setLines((prev) => prev.filter((l) => l.id !== lineId));
  };

  const computedTotal = useMemo(() => {
    return lines.reduce((sum, l) => {
      const qty = Number(l.quantity) || 0;
      const rate = Number(l.unitPrice) || 0;
      return sum + qty * rate;
    }, 0);
  }, [lines]);

  const handleSubmitInOut = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!business) return;

    const validItems: ChallanItem[] = [];
    for (const line of lines) {
      const prod = productMap.get(line.productId);
      const qty = Number(line.quantity);
      const rate = Number(line.unitPrice) || 0;
      if (!prod) {
        showToast('Please select a valid product on all rows.', 'warning');
        return;
      }
      if (!Number.isFinite(qty) || qty <= 0) {
        showToast(`Enter a positive quantity for ${prod.name}.`, 'warning');
        return;
      }
      if (activeTab === 'out' && qty > prod.current_stock) {
        showToast(
          `Insufficient stock for ${prod.name}! Available: ${prod.current_stock} ${prod.unit}`,
          'error'
        );
        return;
      }
      validItems.push({
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        unit: prod.unit,
        quantity: qty,
        unitPrice: activeTab === 'in' && !isOwner ? prod.purchase_price : rate,
        totalValue: qty * (activeTab === 'in' && !isOwner ? prod.purchase_price : rate),
        purchasePrice: prod.purchase_price,
      });
    }

    const resolvedParty =
      activeTab === 'in'
        ? suppliers.find((s) => s.id === selectedSupplierId)?.name || partyName.trim() || 'Direct Supplier'
        : partyName.trim() || 'Cash Counter Customer';

    setSubmitting(true);
    try {
      const now = new Date().toISOString();
      for (const item of validItems) {
        await recordStockMovement({
          product_id: item.productId,
          movement_type: activeTab,
          quantity: item.quantity,
          unit_price: item.unitPrice,
          party_name: resolvedParty,
          reference_no: referenceNo.trim() || generateReferenceNo(activeTab === 'out' ? 'DISP' : 'PO'),
          note: note.trim(),
          movement_date: now,
        });
      }

      const grandTotal = validItems.reduce((s, i) => s + i.totalValue, 0);
      const estimatedProfit = validItems.reduce(
        (s, i) => s + (i.unitPrice - i.purchasePrice) * i.quantity,
        0
      );

      setActiveChallan({
        referenceNo: referenceNo.trim(),
        date: now,
        partyName: resolvedParty,
        note: note.trim(),
        movementType: activeTab,
        items: validItems,
        grandTotal,
        estimatedProfit,
      });

      showToast(
        activeTab === 'in'
          ? `Stock-In recorded (${validItems.length} item${validItems.length > 1 ? 's' : ''})!`
          : `Stock-Out dispatched & Delivery Challan generated!`,
        'success'
      );

      // Reset form
      setReferenceNo(generateReferenceNo(activeTab === 'out' ? 'DISP' : 'PO'));
      setNote('');
      if (activeTab === 'out') setPartyName('');
      setLines([
        {
          id: `line-${Date.now()}`,
          productId: products[0]?.id || '',
          quantity: '1',
          unitPrice: String(
            activeTab === 'out' ? products[0]?.sale_price ?? 0 : products[0]?.purchase_price ?? 0
          ),
        },
      ]);
    } catch (err) {
      showToast((err as Error).message || 'Failed to record stock movement.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = productMap.get(adjProductId);
    const delta = Number(adjDelta);
    if (!prod) {
      showToast('Select a product to adjust.', 'warning');
      return;
    }
    if (!Number.isFinite(delta) || delta === 0) {
      showToast('Enter a non-zero adjustment quantity (e.g. -2 or +5).', 'warning');
      return;
    }
    if (!adjReason.trim()) {
      showToast('A reason note is mandatory for stock adjustments.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      await recordStockMovement({
        product_id: prod.id,
        movement_type: 'adjustment',
        quantity: delta,
        unit_price: prod.purchase_price,
        party_name: 'Stock Audit / Correction',
        reference_no: referenceNo.trim() || generateReferenceNo('ADJ'),
        note: adjReason.trim(),
      });
      showToast(`Stock adjusted by ${delta > 0 ? `+${delta}` : delta} ${prod.unit} for ${prod.name}.`, 'success');
      setAdjReason('');
      setAdjDelta('-1');
      setReferenceNo(generateReferenceNo('ADJ'));
    } catch (err) {
      showToast((err as Error).message || 'Adjustment failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
          Warehouse Operations
        </p>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#141619]">
          Stock In / Out &amp; Challans
        </h1>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-3 gap-2 bg-white p-1.5 rounded-2xl border border-stone-200/80 shadow-card">
        <button
          onClick={() => switchTab('in')}
          className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
            activeTab === 'in'
              ? 'bg-[#0F766E] text-white shadow-sm'
              : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          <ArrowDownLeft className="w-4 h-4" /> Stock In
        </button>
        <button
          onClick={() => switchTab('out')}
          className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
            activeTab === 'out'
              ? 'bg-[#141619] text-white shadow-sm'
              : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          <ArrowUpRight className="w-4 h-4" /> Stock Out
        </button>
        <button
          onClick={() => switchTab('adjustment')}
          className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-all ${
            activeTab === 'adjustment'
              ? 'bg-[#D97706] text-white shadow-sm'
              : 'text-stone-600 hover:bg-stone-100'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" /> Adjust
        </button>
      </div>

      {/* Entry Form */}
      {activeTab !== 'adjustment' ? (
        <form onSubmit={handleSubmitInOut} className="editorial-card p-5 sm:p-6 space-y-5">
          <div className="grid sm:grid-cols-3 gap-3.5">
            {activeTab === 'in' ? (
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Supplier</label>
                <select
                  value={selectedSupplierId}
                  onChange={(e) => setSelectedSupplierId(e.target.value)}
                  className="input-field"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.city})
                    </option>
                  ))}
                  <option value="">Other / Walk-in Vendor</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Customer / Party Name *
                </label>
                <input
                  required
                  value={partyName}
                  onChange={(e) => setPartyName(e.target.value)}
                  placeholder="e.g. Bilal Sanitary Store"
                  className="input-field"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Reference No.</label>
              <input
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                className="input-field font-mono-num"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Note / Vehicle #</label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional dispatch note"
                className="input-field"
              />
            </div>
          </div>

          {/* Line Items */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-stone-500">
                {activeTab === 'in' ? 'Purchased Products' : 'Items to Dispatch'}
              </p>
              <button type="button" onClick={addLine} className="text-xs font-semibold text-[#0F766E] hover:underline inline-flex items-center gap-1">
                <Plus className="w-3.5 h-3.5" /> Add Another Item
              </button>
            </div>

            {lines.map((line) => {
              const prod = productMap.get(line.productId);
              return (
                <div
                  key={line.id}
                  className="p-3.5 rounded-xl bg-[#FAF8F5] border border-stone-200/80 grid sm:grid-cols-12 gap-3 items-end"
                >
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                      Product {prod ? `(Avail: ${formatNumber(prod.current_stock)} ${prod.unit})` : ''}
                    </label>
                    <select
                      value={line.productId}
                      onChange={(e) => handleLineProductChange(line.id, e.target.value)}
                      className="input-field"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.sku} — {p.name} ({formatNumber(p.current_stock)} {p.unit})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                      Qty ({prod?.unit || 'Unit'})
                    </label>
                    <input
                      type="number"
                      min="0.01"
                      step="any"
                      required
                      value={line.quantity}
                      onChange={(e) =>
                        setLines((prev) =>
                          prev.map((l) => (l.id === line.id ? { ...l, quantity: e.target.value } : l))
                        )
                      }
                      className="input-field font-mono-num"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-stone-500 mb-1">
                      {activeTab === 'in' ? 'Purchase Rate (PKR)' : 'Sale Rate (PKR)'}
                    </label>
                    {activeTab === 'in' && !isOwner ? (
                      <div className="input-field bg-stone-100 text-stone-400 flex items-center text-xs">
                        Locked (Owner Only)
                      </div>
                    ) : (
                      <input
                        type="number"
                        min="0"
                        step="any"
                        required
                        value={line.unitPrice}
                        onChange={(e) =>
                          setLines((prev) =>
                            prev.map((l) =>
                              l.id === line.id ? { ...l, unitPrice: e.target.value } : l
                            )
                          )
                        }
                        className="input-field font-mono-num"
                      />
                    )}
                  </div>

                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeLine(line.id)}
                      disabled={lines.length <= 1}
                      className="w-11 h-11 rounded-xl border border-stone-200 bg-white text-stone-400 hover:text-[#DC2626] hover:border-red-200 flex items-center justify-center disabled:opacity-40"
                      aria-label="Remove line"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Summary Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-stone-200">
            <div>
              <p className="text-xs text-stone-500">
                {activeTab === 'in' ? 'Total Purchase Value' : 'Challan Grand Total'}
              </p>
              <p className="font-mono-num font-extrabold text-2xl text-[#0F766E]">
                {activeTab === 'in' && !isOwner ? 'Hidden (Storekeeper)' : formatPKR(computedTotal)}
              </p>
            </div>
            <button type="submit" disabled={submitting} className="btn-primary px-6 text-base">
              <FileCheck2 className="w-5 h-5" />
              {submitting
                ? 'Saving...'
                : activeTab === 'in'
                ? 'Confirm Stock In & Receipt'
                : 'Dispatch & Generate Challan'}
            </button>
          </div>
        </form>
      ) : (
        /* Quick Stock Adjustment Form */
        <form onSubmit={handleSubmitAdjustment} className="editorial-card p-5 sm:p-6 space-y-4">
          <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-xs text-[#92400E]">
            Use <strong>Stock Adjustment</strong> for damaged, expired, or physical stock-count corrections. Use negative values (e.g. <span className="font-mono-num font-bold">-3</span>) to deduct or positive values (e.g. <span className="font-mono-num font-bold">+5</span>) to add.
          </div>

          <div className="grid sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-stone-600 mb-1">Product *</label>
              <select
                value={adjProductId}
                onChange={(e) => setAdjProductId(e.target.value)}
                className="input-field"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.sku} — {p.name} (Current: {formatNumber(p.current_stock)} {p.unit})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Quantity Change (+/-) *
              </label>
              <input
                type="number"
                step="any"
                required
                value={adjDelta}
                onChange={(e) => setAdjDelta(e.target.value)}
                placeholder="-2"
                className="input-field font-mono-num"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-stone-600 mb-1">
                Mandatory Reason Note *
              </label>
              <input
                required
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                placeholder="e.g. Broken during loading / Physical audit count"
                className="input-field"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-600 mb-1">Ref No.</label>
              <input
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                className="input-field font-mono-num"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={submitting} className="btn-primary bg-[#D97706] hover:bg-amber-700">
              {submitting ? 'Applying...' : 'Apply Stock Adjustment'}
            </button>
          </div>
        </form>
      )}

      {/* Movement History */}
      <section className="editorial-card overflow-hidden">
        <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-[#141619]">Recent Stock Ledger</h2>
          <span className="text-xs text-stone-500">{movements.length} entries</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF8F5] text-[11px] uppercase tracking-wider text-stone-500 border-b border-stone-200">
              <tr>
                <th className="px-4 py-3">Ref / Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Party / Note</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3 text-right">Value (PKR)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {movements.slice(0, 25).map((m) => {
                const prod = productMap.get(m.product_id);
                return (
                  <tr key={m.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <p className="font-mono-num font-semibold text-xs text-[#141619]">{m.reference_no}</p>
                      <p className="text-[11px] text-stone-400">{formatDateTime(m.movement_date)}</p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={
                          m.movement_type === 'in'
                            ? 'badge-instock'
                            : m.movement_type === 'out'
                            ? 'badge-low'
                            : 'inline-flex px-2.5 py-1 rounded-full text-xs font-semibold bg-stone-100 text-stone-600'
                        }
                      >
                        {m.movement_type.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-[#141619]">{prod?.name || 'Deleted Item'}</p>
                      <p className="font-mono-num text-[11px] text-stone-400">{prod?.sku}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-xs font-medium text-stone-700">{m.party_name || '-'}</p>
                      {m.note && <p className="text-[11px] text-stone-400">{m.note}</p>}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-bold whitespace-nowrap">
                      {m.movement_type === 'in' ? '+' : m.movement_type === 'out' ? '-' : ''}
                      {formatNumber(m.quantity)} {prod?.unit || ''}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-num font-semibold whitespace-nowrap">
                      {isOwner || m.movement_type === 'out' ? formatPKR(m.total_value) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {business && (
        <ChallanModal
          business={business}
          challan={activeChallan}
          onClose={() => setActiveChallan(null)}
          showProfit={isOwner}
        />
      )}
    </div>
  );
};
