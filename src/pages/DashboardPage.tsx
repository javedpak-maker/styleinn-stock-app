import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  AlertTriangle,
  MessageCircle,
  Wallet,
  TrendingUp,
  PackageX,
  Send,
  Truck,
  Lock,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  buildWhatsAppUrl,
  formatDateTime,
  formatNumber,
  formatPKR,
  getStockStatus,
  isToday,
} from '../lib/formatters';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { business, products, suppliers, movements, appMode } = useApp();
  const isOwner = appMode === 'owner';

  const stats = useMemo(() => {
    const totalPurchaseValue = products.reduce(
      (sum, p) => sum + Math.max(0, p.current_stock) * p.purchase_price,
      0
    );
    const totalRetailValue = products.reduce(
      (sum, p) => sum + Math.max(0, p.current_stock) * p.sale_price,
      0
    );
    const alertProducts = products.filter((p) => p.current_stock <= p.min_stock_alert);
    const outOfStockCount = products.filter((p) => p.current_stock <= 0).length;
    const todayOutMovements = movements.filter(
      (m) => m.movement_type === 'out' && isToday(m.movement_date)
    );
    const todayInMovements = movements.filter(
      (m) => m.movement_type === 'in' && isToday(m.movement_date)
    );
    const todayStockOut = todayOutMovements.reduce((sum, m) => sum + m.total_value, 0);
    const todayStockIn = todayInMovements.reduce((sum, m) => sum + m.total_value, 0);

    return {
      totalPurchaseValue,
      totalRetailValue,
      alertProducts,
      outOfStockCount,
      todayStockOut,
      todayStockIn,
    };
  }, [products, movements]);

  const supplierMap = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers]);
  const productMap = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);

  const handleSendTodaysSummary = () => {
    const msg = [
      `*${business?.name || 'StyleInn Stock'} — Daily Stock Summary*`,
      `Date: ${new Date().toLocaleDateString('en-PK', { day: '2-digit', month: 'short', year: 'numeric' })}`,
      `────────────────`,
      `• Today's Stock Out (Dispatch): *${formatPKR(stats.todayStockOut)}*`,
      `• Today's Stock In (Purchase): *${formatPKR(stats.todayStockIn)}*`,
      `• Low / Out-of-Stock Alerts: *${stats.alertProducts.length} items* (${stats.outOfStockCount} out of stock)`,
      isOwner ? `• Total Stock Value (Cost): *${formatPKR(stats.totalPurchaseValue)}*` : '',
      isOwner ? `• Potential Retail Value: *${formatPKR(stats.totalRetailValue)}*` : '',
      `────────────────`,
      `Sent via StyleInn Stock (styleinn.co.uk)`,
    ]
      .filter(Boolean)
      .join('\n');

    window.open(buildWhatsAppUrl(business?.phone || '', msg), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
            Operations Overview
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#141619] mt-0.5">
            Dashboard
          </h1>
        </div>

        <button
          onClick={handleSendTodaysSummary}
          className="btn-secondary text-[#0F766E] border-[#CCFBF1] bg-[#F0FDFA] hover:bg-[#CCFBF1]/60"
        >
          <Send className="w-4 h-4" /> Send Today&apos;s Summary
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="editorial-card p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-500">Total Stock Value (Cost)</span>
            <div className="w-9 h-9 rounded-xl bg-[#F0FDFA] text-[#0F766E] flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          {isOwner ? (
            <p className="font-mono-num font-bold text-2xl text-[#141619]">
              {formatPKR(stats.totalPurchaseValue)}
            </p>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-400 py-1">
              <Lock className="w-4 h-4" /> Owner PIN Required
            </p>
          )}
          <p className="text-[11px] text-stone-400">{products.length} active SKUs in warehouse</p>
        </div>

        <div className="editorial-card p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-500">Potential Retail Value</span>
            <div className="w-9 h-9 rounded-xl bg-stone-100 text-[#141619] flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          {isOwner ? (
            <p className="font-mono-num font-bold text-2xl text-[#0F766E]">
              {formatPKR(stats.totalRetailValue)}
            </p>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-stone-400 py-1">
              <Lock className="w-4 h-4" /> Owner PIN Required
            </p>
          )}
          <p className="text-[11px] text-stone-400">
            {isOwner
              ? `Est. margin ${formatPKR(stats.totalRetailValue - stats.totalPurchaseValue)}`
              : 'Hidden in Storekeeper Mode'}
          </p>
        </div>

        <div className="editorial-card p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-500">Low / Out-of-Stock Alerts</span>
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                stats.alertProducts.length > 0
                  ? 'bg-[#FEF2F2] text-[#DC2626]'
                  : 'bg-[#F0FDFA] text-[#0F766E]'
              }`}
            >
              <PackageX className="w-4 h-4" />
            </div>
          </div>
          <p
            className={`font-mono-num font-bold text-2xl ${
              stats.alertProducts.length > 0 ? 'text-[#DC2626]' : 'text-[#0F766E]'
            }`}
          >
            {stats.alertProducts.length}{' '}
            <span className="text-sm font-sans font-medium text-stone-500">items</span>
          </p>
          <p className="text-[11px] text-stone-400">
            {stats.outOfStockCount} out of stock • {stats.alertProducts.length - stats.outOfStockCount} low stock
          </p>
        </div>

        <div className="editorial-card p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-stone-500">Today&apos;s Stock Out</span>
            <div className="w-9 h-9 rounded-xl bg-[#FFFBEB] text-[#D97706] flex items-center justify-center">
              <ArrowUpRight className="w-4 h-4" />
            </div>
          </div>
          <p className="font-mono-num font-bold text-2xl text-[#141619]">
            {formatPKR(stats.todayStockOut)}
          </p>
          <p className="text-[11px] text-stone-400">
            Stock In today: <span className="font-mono-num">{formatPKR(stats.todayStockIn)}</span>
          </p>
        </div>
      </div>

      {/* Quick Action Buttons */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          onClick={() => navigate('/stock?tab=in')}
          className="btn-primary justify-start px-4 py-3.5 h-auto"
        >
          <ArrowDownLeft className="w-5 h-5 shrink-0" />
          <div className="text-left">
            <div className="text-sm font-bold leading-tight">+ Stock In</div>
            <div className="text-[11px] text-emerald-100 font-normal">Purchase / Receive</div>
          </div>
        </button>

        <button
          onClick={() => navigate('/stock?tab=out')}
          className="inline-flex items-center justify-start gap-2.5 min-h-[56px] px-4 py-3.5 rounded-xl bg-[#141619] text-white font-medium hover:bg-stone-800 transition-all"
        >
          <ArrowUpRight className="w-5 h-5 shrink-0 text-amber-400" />
          <div className="text-left">
            <div className="text-sm font-bold leading-tight">- Stock Out</div>
            <div className="text-[11px] text-stone-300 font-normal">Sale / Dispatch Challan</div>
          </div>
        </button>

        <button
          onClick={() => navigate('/items?add=true')}
          className="btn-secondary justify-start px-4 py-3.5 h-auto"
        >
          <Plus className="w-5 h-5 shrink-0 text-[#0F766E]" />
          <div className="text-left">
            <div className="text-sm font-bold leading-tight">+ Add Product</div>
            <div className="text-[11px] text-stone-500 font-normal">New SKU to Catalogue</div>
          </div>
        </button>

        <button
          onClick={() => navigate('/suppliers')}
          className="btn-secondary justify-start px-4 py-3.5 h-auto"
        >
          <Truck className="w-5 h-5 shrink-0 text-[#0F766E]" />
          <div className="text-left">
            <div className="text-sm font-bold leading-tight">Suppliers</div>
            <div className="text-[11px] text-stone-500 font-normal">{suppliers.length} Active Vendors</div>
          </div>
        </button>
      </div>

      {/* Main Two-Column Grid: Low Stock Alerts & Recent Movements */}
      <div className="grid lg:grid-cols-5 gap-6">
        {/* Low Stock Alert List */}
        <section className="lg:col-span-3 editorial-card overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-[#D97706]" />
              <h2 className="font-display font-bold text-base text-[#141619]">
                Low Stock &amp; Reorder Alerts
              </h2>
            </div>
            <button
              onClick={() => navigate('/items?filter=low')}
              className="text-xs font-semibold text-[#0F766E] hover:underline"
            >
              View All
            </button>
          </div>

          {stats.alertProducts.length === 0 ? (
            <div className="p-8 text-center text-sm text-stone-500">
              All items are healthy and above minimum stock levels.
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {stats.alertProducts.map((product) => {
                const status = getStockStatus(product.current_stock, product.min_stock_alert);
                const supplier = product.supplier_id ? supplierMap.get(product.supplier_id) : undefined;
                const suggestedQty = Math.max(product.min_stock_alert * 2 - product.current_stock, 10);
                const reorderMessage = `Assalam-o-Alaikum ${supplier?.name || 'Supplier'},\n\nWe need to restock the following item for *${business?.name}*:\n• Item: *${product.name}* (${product.sku})\n• Requested Qty: *${suggestedQty} ${product.unit}*\n\nPlease confirm availability and latest rate.\nJazakAllah!`;

                return (
                  <div
                    key={product.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-stone-50/70 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-num text-xs font-semibold text-stone-500">
                          {product.sku}
                        </span>
                        <span className={status === 'out' ? 'badge-out' : 'badge-low'}>
                          {status === 'out' ? 'Out of Stock' : 'Low Stock'}
                        </span>
                      </div>
                      <p className="font-semibold text-sm text-[#141619] truncate">{product.name}</p>
                      <p className="text-xs text-stone-500">
                        Current:{' '}
                        <span className="font-mono-num font-bold text-[#141619]">
                          {formatNumber(product.current_stock)} {product.unit}
                        </span>{' '}
                        • Min Alert:{' '}
                        <span className="font-mono-num">
                          {formatNumber(product.min_stock_alert)} {product.unit}
                        </span>
                        {supplier ? ` • ${supplier.name}` : ''}
                      </p>
                    </div>

                    <a
                      href={buildWhatsAppUrl(supplier?.phone || '', reorderMessage)}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-primary text-xs px-3.5 shrink-0"
                    >
                      <MessageCircle className="w-4 h-4" /> Order on WhatsApp
                    </a>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Recent Movements */}
        <section className="lg:col-span-2 editorial-card overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-[#141619]">Recent Activity</h2>
            <button
              onClick={() => navigate('/stock')}
              className="text-xs font-semibold text-[#0F766E] hover:underline"
            >
              Full Ledger
            </button>
          </div>

          <div className="divide-y divide-stone-100">
            {movements.slice(0, 6).map((mov) => {
              const prod = productMap.get(mov.product_id);
              const isIn = mov.movement_type === 'in';
              const isOut = mov.movement_type === 'out';
              return (
                <div key={mov.id} className="p-4 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-md ${
                          isIn
                            ? 'bg-[#F0FDFA] text-[#0F766E]'
                            : isOut
                            ? 'bg-[#FFFBEB] text-[#D97706]'
                            : 'bg-stone-100 text-stone-600'
                        }`}
                      >
                        {mov.movement_type}
                      </span>
                      <span className="font-mono-num text-[11px] text-stone-400">
                        {mov.reference_no}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#141619] truncate mt-1">
                      {prod?.name || 'Item'}
                    </p>
                    <p className="text-xs text-stone-500 truncate">
                      {mov.party_name || 'Internal'} • {formatDateTime(mov.movement_date)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p
                      className={`font-mono-num text-sm font-bold ${
                        isIn ? 'text-[#0F766E]' : isOut ? 'text-[#141619]' : 'text-stone-600'
                      }`}
                    >
                      {isIn ? '+' : isOut ? '-' : ''}
                      {formatNumber(mov.quantity)} {prod?.unit || ''}
                    </p>
                    {(isOwner || isOut) && (
                      <p className="font-mono-num text-xs text-stone-500">
                        {formatPKR(mov.total_value)}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
            {movements.length === 0 && (
              <div className="p-8 text-center text-sm text-stone-500">No stock movements yet.</div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
