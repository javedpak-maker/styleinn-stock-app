import React, { useMemo, useRef, useState } from 'react';
import {
  FileText,
  Download,
  Image as ImageIcon,
  MessageCircle,
  Lock,
  Send,
  Calendar,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { PinModal } from '../components/PinModal';
import {
  exportCSV,
  exportElementAsWhatsAppPNG,
  exportReportA4PDF,
} from '../lib/exports';
import {
  buildWhatsAppUrl,
  formatDate,
  formatNumber,
  formatPKR,
  isToday,
} from '../lib/formatters';

type ReportTab = 'valuation' | 'reorder' | 'ledger' | 'profit';

export const ReportsPage: React.FC = () => {
  const { business, products, suppliers, movements, appMode, unlockOwnerMode } = useApp();
  const { showToast } = useToast();
  const isOwner = appMode === 'owner';

  const [tab, setTab] = useState<ReportTab>(isOwner ? 'valuation' : 'reorder');
  const [pinOpen, setPinOpen] = useState(false);

  const defaultStart = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().slice(0, 10);
  }, []);
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));

  const waCardRef = useRef<HTMLDivElement>(null);
  const [exportingPng, setExportingPng] = useState(false);

  const supplierMap = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers]);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const dateFilteredMovements = useMemo(() => {
    const start = new Date(`${startDate}T00:00:00`).getTime();
    const end = new Date(`${endDate}T23:59:59`).getTime();
    return movements.filter((m) => {
      const t = new Date(m.movement_date).getTime();
      return t >= start && t <= end;
    });
  }, [movements, startDate, endDate]);

  const valuationData = useMemo(() => {
    const totalCost = products.reduce((s, p) => s + Math.max(0, p.current_stock) * p.purchase_price, 0);
    const totalRetail = products.reduce((s, p) => s + Math.max(0, p.current_stock) * p.sale_price, 0);
    const totalUnits = products.reduce((s, p) => s + Math.max(0, p.current_stock), 0);
    return { totalCost, totalRetail, totalUnits, estMargin: totalRetail - totalCost };
  }, [products]);

  const lowStockItems = useMemo(
    () => products.filter((p) => p.current_stock <= p.min_stock_alert),
    [products]
  );

  const profitData = useMemo(() => {
    const outMoves = dateFilteredMovements.filter((m) => m.movement_type === 'out');
    let revenue = 0;
    let cogs = 0;
    const rows = outMoves.map((m) => {
      const prod = productMap.get(m.product_id);
      const rev = m.total_value;
      const cost = (prod?.purchase_price || 0) * Math.abs(m.quantity);
      const profit = rev - cost;
      revenue += rev;
      cogs += cost;
      return { movement: m, product: prod, revenue: rev, cost, profit };
    });
    const totalProfit = revenue - cogs;
    const marginPct = revenue > 0 ? (totalProfit / revenue) * 100 : 0;
    return { rows, revenue, cogs, totalProfit, marginPct };
  }, [dateFilteredMovements, productMap]);

  const isLockedTab = !isOwner && (tab === 'valuation' || tab === 'profit');

  const handleSendTodaysSummary = () => {
    const todayIn = movements
      .filter((m) => m.movement_type === 'in' && isToday(m.movement_date))
      .reduce((s, m) => s + m.total_value, 0);
    const todayOut = movements
      .filter((m) => m.movement_type === 'out' && isToday(m.movement_date))
      .reduce((s, m) => s + m.total_value, 0);

    const msg = [
      `*${business?.name || 'StyleInn Stock'} — Today's Stock Summary*`,
      `Date: ${formatDate(new Date().toISOString())}`,
      `────────────────`,
      `• Today's Stock-In (Purchase): *${formatPKR(todayIn)}*`,
      `• Today's Stock-Out (Dispatch): *${formatPKR(todayOut)}*`,
      `• Low / Out-of-Stock Items: *${lowStockItems.length}*`,
      isOwner ? `• Total Stock Value (Cost): *${formatPKR(valuationData.totalCost)}*` : '',
      isOwner ? `• Retail Worth: *${formatPKR(valuationData.totalRetail)}*` : '',
      `────────────────`,
      `Generated via StyleInn Stock (styleinn.co.uk)`,
    ]
      .filter(Boolean)
      .join('\n');

    window.open(buildWhatsAppUrl(business?.phone || '', msg), '_blank', 'noopener,noreferrer');
  };

  const handleExportPDF = () => {
    if (!business || isLockedTab) return;
    const rangeLabel = `${startDate} to ${endDate}`;

    if (tab === 'valuation') {
      exportReportA4PDF(business, {
        title: 'Stock Valuation Report',
        subtitle: 'Item-wise inventory worth in PKR',
        dateRange: `As of ${formatDate(new Date().toISOString())}`,
        kpis: [
          { label: 'Total SKUs', value: String(products.length) },
          { label: 'Total Units', value: formatNumber(valuationData.totalUnits) },
          { label: 'Stock Cost (PKR)', value: formatPKR(valuationData.totalCost) },
          { label: 'Retail Worth (PKR)', value: formatPKR(valuationData.totalRetail) },
        ],
        headers: ['SKU', 'Product', 'Stock', 'Purchase', 'Sale', 'Stock Cost', 'Retail Value'],
        rows: products.map((p) => [
          p.sku,
          p.name,
          `${formatNumber(p.current_stock)} ${p.unit}`,
          formatPKR(p.purchase_price),
          formatPKR(p.sale_price),
          formatPKR(p.current_stock * p.purchase_price),
          formatPKR(p.current_stock * p.sale_price),
        ]),
        filename: `stock-valuation-${endDate}.pdf`,
      });
    } else if (tab === 'reorder') {
      exportReportA4PDF(business, {
        title: 'Low Stock & Reorder Sheet',
        subtitle: 'Items at or below minimum stock threshold',
        dateRange: `As of ${formatDate(new Date().toISOString())}`,
        kpis: [
          { label: 'Items to Reorder', value: String(lowStockItems.length) },
          {
            label: 'Out of Stock',
            value: String(lowStockItems.filter((p) => p.current_stock <= 0).length),
          },
        ],
        headers: ['SKU', 'Product', 'Current', 'Min Alert', 'Supplier', 'Supplier Phone'],
        rows: lowStockItems.map((p) => {
          const sup = p.supplier_id ? supplierMap.get(p.supplier_id) : undefined;
          return [
            p.sku,
            p.name,
            `${formatNumber(p.current_stock)} ${p.unit}`,
            `${formatNumber(p.min_stock_alert)} ${p.unit}`,
            sup?.name || 'Unassigned',
            sup?.phone || '-',
          ];
        }),
        filename: `low-stock-reorder-${endDate}.pdf`,
      });
    } else if (tab === 'ledger') {
      const totalIn = dateFilteredMovements
        .filter((m) => m.movement_type === 'in')
        .reduce((s, m) => s + m.total_value, 0);
      const totalOut = dateFilteredMovements
        .filter((m) => m.movement_type === 'out')
        .reduce((s, m) => s + m.total_value, 0);
      exportReportA4PDF(business, {
        title: 'Stock Movement Ledger',
        subtitle: 'Date-to-date audit trail',
        dateRange: rangeLabel,
        kpis: [
          { label: 'Entries', value: String(dateFilteredMovements.length) },
          { label: 'Stock In Value', value: isOwner ? formatPKR(totalIn) : 'Locked' },
          { label: 'Stock Out Value', value: formatPKR(totalOut) },
        ],
        headers: ['Date', 'Ref', 'Type', 'Product', 'Party', 'Qty', 'Value (PKR)'],
        rows: dateFilteredMovements.map((m) => {
          const prod = productMap.get(m.product_id);
          return [
            formatDate(m.movement_date),
            m.reference_no,
            m.movement_type.toUpperCase(),
            prod?.name || 'Item',
            m.party_name || '-',
            `${formatNumber(m.quantity)} ${prod?.unit || ''}`,
            isOwner || m.movement_type === 'out' ? formatPKR(m.total_value) : '-',
          ];
        }),
        filename: `stock-ledger-${startDate}-to-${endDate}.pdf`,
      });
    } else if (tab === 'profit') {
      exportReportA4PDF(business, {
        title: 'Estimated Profit & Margin Report',
        subtitle: 'Stock-Out revenue vs. purchase cost',
        dateRange: rangeLabel,
        kpis: [
          { label: 'Dispatch Revenue', value: formatPKR(profitData.revenue) },
          { label: 'Purchase Cost', value: formatPKR(profitData.cogs) },
          { label: 'Est. Gross Profit', value: formatPKR(profitData.totalProfit) },
          { label: 'Margin %', value: `${profitData.marginPct.toFixed(1)}%` },
        ],
        headers: ['Date', 'Ref', 'Product', 'Qty', 'Revenue', 'Cost', 'Est. Profit'],
        rows: profitData.rows.map((r) => [
          formatDate(r.movement.movement_date),
          r.movement.reference_no,
          r.product?.name || 'Item',
          `${formatNumber(r.movement.quantity)} ${r.product?.unit || ''}`,
          formatPKR(r.revenue),
          formatPKR(r.cost),
          formatPKR(r.profit),
        ]),
        filename: `profit-margin-${startDate}-to-${endDate}.pdf`,
      });
    }
    showToast('Official A4 PDF report downloaded!', 'success');
  };

  const handleExportCSV = () => {
    if (isLockedTab) return;
    if (tab === 'valuation') {
      exportCSV(
        ['SKU', 'Name', 'Category', 'Qty', 'Unit', 'Purchase Rate', 'Sale Rate', 'Stock Cost', 'Retail Worth'],
        products.map((p) => [
          p.sku,
          p.name,
          p.category,
          p.current_stock,
          p.unit,
          p.purchase_price,
          p.sale_price,
          p.current_stock * p.purchase_price,
          p.current_stock * p.sale_price,
        ]),
        `stock-valuation-${endDate}.csv`
      );
    } else if (tab === 'reorder') {
      exportCSV(
        ['SKU', 'Name', 'Current Stock', 'Min Alert', 'Unit', 'Supplier', 'Supplier Phone'],
        lowStockItems.map((p) => {
          const sup = p.supplier_id ? supplierMap.get(p.supplier_id) : undefined;
          return [p.sku, p.name, p.current_stock, p.min_stock_alert, p.unit, sup?.name || '', sup?.phone || ''];
        }),
        `low-stock-reorder-${endDate}.csv`
      );
    } else if (tab === 'ledger') {
      exportCSV(
        ['Date', 'Ref No', 'Type', 'SKU', 'Product', 'Party', 'Qty', 'Unit Price', 'Total Value', 'Note'],
        dateFilteredMovements.map((m) => {
          const prod = productMap.get(m.product_id);
          return [
            formatDate(m.movement_date),
            m.reference_no,
            m.movement_type.toUpperCase(),
            prod?.sku || '',
            prod?.name || '',
            m.party_name,
            m.quantity,
            isOwner || m.movement_type === 'out' ? m.unit_price : '',
            isOwner || m.movement_type === 'out' ? m.total_value : '',
            m.note,
          ];
        }),
        `stock-ledger-${startDate}-to-${endDate}.csv`
      );
    } else if (tab === 'profit') {
      exportCSV(
        ['Date', 'Ref No', 'Product', 'Qty', 'Revenue (PKR)', 'Cost (PKR)', 'Est. Profit (PKR)'],
        profitData.rows.map((r) => [
          formatDate(r.movement.movement_date),
          r.movement.reference_no,
          r.product?.name || '',
          r.movement.quantity,
          r.revenue,
          r.cost,
          r.profit,
        ]),
        `profit-margin-${startDate}-to-${endDate}.csv`
      );
    }
    showToast('Excel/CSV file downloaded!', 'success');
  };

  const handleExportWhatsAppPNG = async () => {
    if (!waCardRef.current || isLockedTab) return;
    setExportingPng(true);
    try {
      await exportElementAsWhatsAppPNG(waCardRef.current, `styleinn-${tab}-summary.png`);
      showToast('400px Mobile WhatsApp Card downloaded!', 'success');
    } catch {
      showToast('Could not generate PNG card.', 'error');
    } finally {
      setExportingPng(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
            Dual-Format Analytics
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#141619]">
            Pro Reports Suite
          </h1>
        </div>
        <button
          onClick={handleSendTodaysSummary}
          className="btn-primary text-xs sm:text-sm"
        >
          <Send className="w-4 h-4" /> Send Today&apos;s Stock Summary on WhatsApp
        </button>
      </div>

      {/* Report Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {(
          [
            { id: 'valuation', label: 'Stock Valuation', ownerOnly: true },
            { id: 'reorder', label: 'Low Stock & Reorder', ownerOnly: false },
            { id: 'ledger', label: 'Movement Ledger', ownerOnly: false },
            { id: 'profit', label: 'Profit & Margin', ownerOnly: true },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold border flex items-center justify-center gap-1.5 transition-all ${
              tab === item.id
                ? 'bg-[#141619] text-white border-[#141619]'
                : 'bg-white text-stone-600 border-stone-200 hover:bg-stone-50'
            }`}
          >
            {item.ownerOnly && !isOwner && <Lock className="w-3.5 h-3.5 text-[#D97706]" />}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      {/* Date Range & Export Toolbar */}
      <div className="editorial-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-stone-500">
            <Calendar className="w-4 h-4 text-[#0F766E]" /> Period:
          </div>
          <input
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="input-field w-auto py-1.5 min-h-[40px] font-mono-num text-xs"
          />
          <span className="text-xs text-stone-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="input-field w-auto py-1.5 min-h-[40px] font-mono-num text-xs"
          />
        </div>

        {!isLockedTab && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => void handleExportWhatsAppPNG()}
              disabled={exportingPng}
              className="btn-primary text-xs px-3.5"
            >
              <ImageIcon className="w-4 h-4" />
              {exportingPng ? 'Rendering...' : 'WhatsApp Card (PNG)'}
            </button>
            <button onClick={handleExportPDF} className="btn-secondary text-xs px-3.5">
              <FileText className="w-4 h-4 text-[#0F766E]" /> Official A4 PDF
            </button>
            <button onClick={handleExportCSV} className="btn-secondary text-xs px-3.5">
              <Download className="w-4 h-4" /> Excel / CSV
            </button>
          </div>
        )}
      </div>

      {/* Owner Lock Gate */}
      {isLockedTab ? (
        <div className="editorial-card p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] text-[#D97706] mx-auto flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-display font-bold text-lg text-[#141619]">
              Owner Mode Required
            </h2>
            <p className="text-sm text-stone-500 max-w-md mx-auto mt-1">
              Financial stock valuation and profit margins are hidden in Storekeeper Mode. Enter your 4-digit Owner PIN to unlock.
            </p>
          </div>
          <button onClick={() => setPinOpen(true)} className="btn-primary">
            Unlock with Owner PIN
          </button>
        </div>
      ) : (
        <>
          {/* Report Content */}
          {tab === 'valuation' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="editorial-card p-4">
                  <p className="text-xs text-stone-500">Purchase Cost Worth</p>
                  <p className="font-mono-num font-bold text-xl text-[#141619] mt-1">
                    {formatPKR(valuationData.totalCost)}
                  </p>
                </div>
                <div className="editorial-card p-4">
                  <p className="text-xs text-stone-500">Retail Worth</p>
                  <p className="font-mono-num font-bold text-xl text-[#0F766E] mt-1">
                    {formatPKR(valuationData.totalRetail)}
                  </p>
                </div>
                <div className="editorial-card p-4">
                  <p className="text-xs text-stone-500">Potential Gross Margin</p>
                  <p className="font-mono-num font-bold text-xl text-[#0F766E] mt-1">
                    {formatPKR(valuationData.estMargin)}
                  </p>
                </div>
                <div className="editorial-card p-4">
                  <p className="text-xs text-stone-500">Total Units in Stock</p>
                  <p className="font-mono-num font-bold text-xl text-[#141619] mt-1">
                    {formatNumber(valuationData.totalUnits)}
                  </p>
                </div>
              </div>

              <div className="editorial-card overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#FAF8F5] text-[11px] uppercase tracking-wider text-stone-500 border-b border-stone-200">
                    <tr>
                      <th className="px-4 py-3">SKU</th>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3 text-right">Stock</th>
                      <th className="px-4 py-3 text-right">Purchase Rate</th>
                      <th className="px-4 py-3 text-right">Sale Rate</th>
                      <th className="px-4 py-3 text-right">Cost Value</th>
                      <th className="px-4 py-3 text-right">Retail Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {products.map((p) => (
                      <tr key={p.id} className="hover:bg-stone-50/70">
                        <td className="px-4 py-3 font-mono-num text-xs text-stone-500">{p.sku}</td>
                        <td className="px-4 py-3 font-semibold text-[#141619]">{p.name}</td>
                        <td className="px-4 py-3 text-right font-mono-num">
                          {formatNumber(p.current_stock)} {p.unit}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num">{formatPKR(p.purchase_price)}</td>
                        <td className="px-4 py-3 text-right font-mono-num">{formatPKR(p.sale_price)}</td>
                        <td className="px-4 py-3 text-right font-mono-num font-semibold">
                          {formatPKR(p.current_stock * p.purchase_price)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-semibold text-[#0F766E]">
                          {formatPKR(p.current_stock * p.sale_price)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'reorder' && (
            <div className="editorial-card overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#FAF8F5] text-[11px] uppercase tracking-wider text-stone-500 border-b border-stone-200">
                  <tr>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-4 py-3 text-right">Current</th>
                    <th className="px-4 py-3 text-right">Min Alert</th>
                    <th className="px-4 py-3">Supplier</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {lowStockItems.map((p) => {
                    const sup = p.supplier_id ? supplierMap.get(p.supplier_id) : undefined;
                    const msg = `Assalam-o-Alaikum ${sup?.name || 'Supplier'}, please restock *${p.name}* (${p.sku}) for *${business?.name}*. Current stock: ${p.current_stock} ${p.unit}.`;
                    return (
                      <tr key={p.id} className="hover:bg-stone-50/70">
                        <td className="px-4 py-3 font-mono-num text-xs">{p.sku}</td>
                        <td className="px-4 py-3 font-semibold text-[#141619]">{p.name}</td>
                        <td className="px-4 py-3 text-right font-mono-num font-bold text-[#DC2626]">
                          {formatNumber(p.current_stock)} {p.unit}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num">
                          {formatNumber(p.min_stock_alert)} {p.unit}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-[#141619]">{sup?.name || 'Unassigned'}</p>
                          <p className="font-mono-num text-xs text-stone-400">{sup?.phone || ''}</p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <a
                            href={buildWhatsAppUrl(sup?.phone || '', msg)}
                            target="_blank"
                            rel="noreferrer"
                            className="btn-primary text-xs px-3 min-h-[38px]"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> Reorder
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                  {lowStockItems.length === 0 && (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-stone-500">
                        No low-stock or out-of-stock items right now.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'ledger' && (
            <div className="editorial-card overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-[#FAF8F5] text-[11px] uppercase tracking-wider text-stone-500 border-b border-stone-200">
                  <tr>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Ref</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Party</th>
                    <th className="px-4 py-3 text-right">Qty</th>
                    <th className="px-4 py-3 text-right">Total (PKR)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {dateFilteredMovements.map((m) => {
                    const prod = productMap.get(m.product_id);
                    return (
                      <tr key={m.id} className="hover:bg-stone-50/70">
                        <td className="px-4 py-3 whitespace-nowrap text-xs text-stone-500">
                          {formatDate(m.movement_date)}
                        </td>
                        <td className="px-4 py-3 font-mono-num text-xs font-semibold">{m.reference_no}</td>
                        <td className="px-4 py-3">
                          <span
                            className={
                              m.movement_type === 'in'
                                ? 'badge-instock'
                                : m.movement_type === 'out'
                                ? 'badge-low'
                                : 'inline-flex px-2 py-0.5 rounded-full text-xs bg-stone-100 text-stone-600'
                            }
                          >
                            {m.movement_type.toUpperCase()}
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#141619]">{prod?.name || 'Item'}</td>
                        <td className="px-4 py-3 text-xs text-stone-600">{m.party_name || '-'}</td>
                        <td className="px-4 py-3 text-right font-mono-num font-bold">
                          {formatNumber(m.quantity)} {prod?.unit || ''}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num font-semibold">
                          {isOwner || m.movement_type === 'out' ? formatPKR(m.total_value) : '—'}
                        </td>
                      </tr>
                    );
                  })}
                  {dateFilteredMovements.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-stone-500">
                        No stock movements in this date range.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'profit' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="editorial-card p-4">
                  <p className="text-xs text-stone-500">Stock-Out Revenue</p>
                  <p className="font-mono-num font-bold text-xl text-[#141619] mt-1">
                    {formatPKR(profitData.revenue)}
                  </p>
                </div>
                <div className="editorial-card p-4">
                  <p className="text-xs text-stone-500">Est. Purchase Cost</p>
                  <p className="font-mono-num font-bold text-xl text-stone-700 mt-1">
                    {formatPKR(profitData.cogs)}
                  </p>
                </div>
                <div className="editorial-card p-4">
                  <p className="text-xs text-stone-500">Estimated Profit</p>
                  <p className="font-mono-num font-bold text-xl text-[#0F766E] mt-1">
                    {formatPKR(profitData.totalProfit)}
                  </p>
                </div>
                <div className="editorial-card p-4">
                  <p className="text-xs text-stone-500">Gross Margin %</p>
                  <p className="font-mono-num font-bold text-xl text-[#0F766E] mt-1">
                    {profitData.marginPct.toFixed(1)}%
                  </p>
                </div>
              </div>

              <div className="editorial-card overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-[#FAF8F5] text-[11px] uppercase tracking-wider text-stone-500 border-b border-stone-200">
                    <tr>
                      <th className="px-4 py-3">Date / Ref</th>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3 text-right">Qty</th>
                      <th className="px-4 py-3 text-right">Revenue</th>
                      <th className="px-4 py-3 text-right">Cost</th>
                      <th className="px-4 py-3 text-right">Est. Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {profitData.rows.map((r) => (
                      <tr key={r.movement.id} className="hover:bg-stone-50/70">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <p className="font-mono-num text-xs font-semibold">{r.movement.reference_no}</p>
                          <p className="text-[11px] text-stone-400">{formatDate(r.movement.movement_date)}</p>
                        </td>
                        <td className="px-4 py-3 font-semibold text-[#141619]">{r.product?.name || 'Item'}</td>
                        <td className="px-4 py-3 text-right font-mono-num">
                          {formatNumber(r.movement.quantity)} {r.product?.unit || ''}
                        </td>
                        <td className="px-4 py-3 text-right font-mono-num">{formatPKR(r.revenue)}</td>
                        <td className="px-4 py-3 text-right font-mono-num text-stone-500">{formatPKR(r.cost)}</td>
                        <td
                          className={`px-4 py-3 text-right font-mono-num font-bold ${
                            r.profit >= 0 ? 'text-[#0F766E]' : 'text-[#DC2626]'
                          }`}
                        >
                          {formatPKR(r.profit)}
                        </td>
                      </tr>
                    ))}
                    {profitData.rows.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-stone-500">
                          No Stock-Out dispatches in this date range.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Offscreen-friendly 400px Mobile WhatsApp Card for HD PNG Export */}
          <div className="pt-2">
            <p className="text-xs font-semibold uppercase tracking-wider text-stone-400 mb-2">
              400px Mobile WhatsApp Card Preview (Exported as HD PNG)
            </p>
            <div className="overflow-x-auto pb-2">
              <div
                ref={waCardRef}
                style={{ width: '400px' }}
                className="bg-white rounded-2xl border border-stone-200 shadow-card overflow-hidden"
              >
                <div className="bg-[#0F766E] text-white p-5">
                  <p className="text-[11px] uppercase tracking-widest text-emerald-100 font-semibold">
                    {tab === 'valuation'
                      ? 'Stock Valuation Summary'
                      : tab === 'reorder'
                      ? 'Low Stock Reorder Alert'
                      : tab === 'ledger'
                      ? 'Stock Movement Summary'
                      : 'Estimated Profit Summary'}
                  </p>
                  <h3 className="font-display font-extrabold text-xl mt-0.5">{business?.name}</h3>
                  <p className="text-xs text-emerald-100 mt-1">
                    {startDate} to {endDate} • {business?.phone}
                  </p>
                </div>

                <div className="p-5 space-y-3">
                  <div className="grid grid-cols-2 gap-2.5">
                    {tab === 'valuation' && (
                      <>
                        <div className="bg-[#FAF8F5] rounded-xl p-3 border border-stone-200/70">
                          <p className="text-[10px] uppercase text-stone-500 font-semibold">Stock Cost</p>
                          <p className="font-mono-num font-bold text-base text-[#141619] mt-0.5">
                            {formatPKR(valuationData.totalCost)}
                          </p>
                        </div>
                        <div className="bg-[#F0FDFA] rounded-xl p-3 border border-[#CCFBF1]">
                          <p className="text-[10px] uppercase text-[#0F766E] font-semibold">Retail Worth</p>
                          <p className="font-mono-num font-bold text-base text-[#0F766E] mt-0.5">
                            {formatPKR(valuationData.totalRetail)}
                          </p>
                        </div>
                      </>
                    )}
                    {tab === 'reorder' && (
                      <>
                        <div className="bg-[#FFFBEB] rounded-xl p-3 border border-[#FDE68A]">
                          <p className="text-[10px] uppercase text-[#D97706] font-semibold">Items to Reorder</p>
                          <p className="font-mono-num font-bold text-xl text-[#D97706] mt-0.5">
                            {lowStockItems.length}
                          </p>
                        </div>
                        <div className="bg-[#FEF2F2] rounded-xl p-3 border border-[#FECACA]">
                          <p className="text-[10px] uppercase text-[#DC2626] font-semibold">Out of Stock</p>
                          <p className="font-mono-num font-bold text-xl text-[#DC2626] mt-0.5">
                            {lowStockItems.filter((p) => p.current_stock <= 0).length}
                          </p>
                        </div>
                      </>
                    )}
                    {tab === 'ledger' && (
                      <>
                        <div className="bg-[#FAF8F5] rounded-xl p-3 border border-stone-200/70">
                          <p className="text-[10px] uppercase text-stone-500 font-semibold">Total Entries</p>
                          <p className="font-mono-num font-bold text-xl text-[#141619] mt-0.5">
                            {dateFilteredMovements.length}
                          </p>
                        </div>
                        <div className="bg-[#F0FDFA] rounded-xl p-3 border border-[#CCFBF1]">
                          <p className="text-[10px] uppercase text-[#0F766E] font-semibold">Stock Out</p>
                          <p className="font-mono-num font-bold text-base text-[#0F766E] mt-0.5">
                            {formatPKR(
                              dateFilteredMovements
                                .filter((m) => m.movement_type === 'out')
                                .reduce((s, m) => s + m.total_value, 0)
                            )}
                          </p>
                        </div>
                      </>
                    )}
                    {tab === 'profit' && (
                      <>
                        <div className="bg-[#FAF8F5] rounded-xl p-3 border border-stone-200/70">
                          <p className="text-[10px] uppercase text-stone-500 font-semibold">Revenue</p>
                          <p className="font-mono-num font-bold text-base text-[#141619] mt-0.5">
                            {formatPKR(profitData.revenue)}
                          </p>
                        </div>
                        <div className="bg-[#F0FDFA] rounded-xl p-3 border border-[#CCFBF1]">
                          <p className="text-[10px] uppercase text-[#0F766E] font-semibold">Est. Profit</p>
                          <p className="font-mono-num font-bold text-base text-[#0F766E] mt-0.5">
                            {formatPKR(profitData.totalProfit)}
                          </p>
                        </div>
                      </>
                    )}
                  </div>

                  <p className="text-[11px] text-center text-stone-400 pt-1">
                    StyleInn Stock • styleinn.co.uk
                  </p>
                </div>
              </div>
            </div>
          </div>
        </>
      )}

      <PinModal isOpen={pinOpen} onClose={() => setPinOpen(false)} onVerify={unlockOwnerMode} />
    </div>
  );
};
