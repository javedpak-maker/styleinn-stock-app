import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Search,
  Plus,
  Edit3,
  Trash2,
  X,
  Package,
  Truck,
  Lock,
} from 'lucide-react';
import { Product, ProductUnit } from '../types';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { DEFAULT_CATEGORIES } from '../lib/demoData';
import { formatNumber, formatPKR, getStockStatus } from '../lib/formatters';

const UNITS: ProductUnit[] = ['Pcs', 'Box', 'Kg', 'Meter', 'Litre', 'Carton'];

export const ItemsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { products, suppliers, appMode, addProduct, updateProduct, deleteProduct } = useApp();
  const { showToast } = useToast();
  const isOwner = appMode === 'owner';

  const [query, setQuery] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>(() => {
    const f = searchParams.get('filter');
    return f === 'low' || f === 'out' ? f : 'all';
  });
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);

  // Form state
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [category, setCategory] = useState(DEFAULT_CATEGORIES[0]);
  const [unit, setUnit] = useState<ProductUnit>('Pcs');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [currentStock, setCurrentStock] = useState('');
  const [minStockAlert, setMinStockAlert] = useState('5');
  const [supplierId, setSupplierId] = useState<string>('');

  useEffect(() => {
    if (searchParams.get('add') === 'true') {
      openAddModal();
      searchParams.delete('add');
      setSearchParams(searchParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    products.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [products]);

  const supplierMap = useMemo(() => new Map(suppliers.map((s) => [s.id, s.name])), [suppliers]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      const matchesQuery =
        !q ||
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);

      const matchesCategory = categoryFilter === 'All' || p.category === categoryFilter;
      const status = getStockStatus(p.current_stock, p.min_stock_alert);
      const matchesStock =
        stockFilter === 'all' ||
        (stockFilter === 'low' && (status === 'low' || status === 'out')) ||
        (stockFilter === 'out' && status === 'out');

      return matchesQuery && matchesCategory && matchesStock;
    });
  }, [products, query, categoryFilter, stockFilter]);

  const openAddModal = () => {
    setEditing(null);
    const nextCode = `SKU-${String(products.length + 101).padStart(3, '0')}`;
    setSku(nextCode);
    setName('');
    setCategory(DEFAULT_CATEGORIES[0]);
    setUnit('Pcs');
    setPurchasePrice('');
    setSalePrice('');
    setCurrentStock('0');
    setMinStockAlert('5');
    setSupplierId(suppliers[0]?.id || '');
    setModalOpen(true);
  };

  const openEditModal = (product: Product) => {
    setEditing(product);
    setSku(product.sku);
    setName(product.name);
    setCategory(product.category);
    setUnit(product.unit);
    setPurchasePrice(String(product.purchase_price));
    setSalePrice(String(product.sale_price));
    setCurrentStock(String(product.current_stock));
    setMinStockAlert(String(product.min_stock_alert));
    setSupplierId(product.supplier_id || '');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      sku: sku.trim().toUpperCase(),
      name: name.trim(),
      category: category.trim() || 'General',
      unit,
      purchase_price: isOwner ? Math.max(0, Number(purchasePrice) || 0) : editing?.purchase_price ?? 0,
      sale_price: Math.max(0, Number(salePrice) || 0),
      current_stock: Math.max(0, Number(currentStock) || 0),
      min_stock_alert: Math.max(0, Number(minStockAlert) || 0),
      supplier_id: supplierId || null,
    };

    try {
      if (editing) {
        await updateProduct(editing.id, payload);
        showToast(`${payload.name} updated.`, 'success');
      } else {
        await addProduct(payload);
        showToast(`${payload.name} added to catalogue.`, 'success');
      }
      setModalOpen(false);
    } catch (err) {
      showToast((err as Error).message || 'Failed to save product.', 'error');
    }
  };

  const handleDelete = async (product: Product) => {
    if (!isOwner) {
      showToast('Unlock Owner Mode to delete products.', 'warning');
      return;
    }
    if (!window.confirm(`Delete "${product.name}" (${product.sku})?`)) return;
    await deleteProduct(product.id);
    showToast(`${product.name} deleted.`, 'info');
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
            Inventory Catalogue
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#141619]">
            Products &amp; Items
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => navigate('/suppliers')} className="btn-secondary md:hidden">
            <Truck className="w-4 h-4 text-[#0F766E]" /> Suppliers
          </button>
          <button onClick={openAddModal} className="btn-primary">
            <Plus className="w-4 h-4" /> Add Product
          </button>
        </div>
      </div>

      {/* Search & Filters */}
      <div className="editorial-card p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by SKU, product name, or category..."
              className="input-field pl-10"
            />
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="input-field sm:w-52"
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'All' ? 'All Categories' : cat}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'all', label: `All (${products.length})` },
              {
                id: 'low',
                label: `Low Stock (${products.filter((p) => p.current_stock <= p.min_stock_alert).length})`,
              },
              {
                id: 'out',
                label: `Out of Stock (${products.filter((p) => p.current_stock <= 0).length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setStockFilter(tab.id)}
              className={`min-h-[38px] px-3.5 rounded-full text-xs font-semibold border transition-colors ${
                stockFilter === tab.id
                  ? 'bg-[#141619] text-white border-[#141619]'
                  : 'bg-[#FAF8F5] text-stone-600 border-stone-200 hover:bg-stone-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Product List */}
      {filteredProducts.length === 0 ? (
        <div className="editorial-card p-10 text-center space-y-2">
          <Package className="w-8 h-8 text-stone-300 mx-auto" />
          <p className="text-sm font-semibold text-[#141619]">No matching products found</p>
          <p className="text-xs text-stone-500">Try clearing filters or add a new item.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredProducts.map((product) => {
            const status = getStockStatus(product.current_stock, product.min_stock_alert);
            const margin = product.sale_price - product.purchase_price;
            const totalStockVal = Math.max(0, product.current_stock) * product.purchase_price;

            return (
              <div key={product.id} className="editorial-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono-num text-xs font-semibold px-2 py-0.5 rounded-md bg-stone-100 text-stone-700">
                      {product.sku}
                    </span>
                    <span
                      className={
                        status === 'out'
                          ? 'badge-out'
                          : status === 'low'
                          ? 'badge-low'
                          : 'badge-instock'
                      }
                    >
                      {status === 'out' ? 'Out of Stock' : status === 'low' ? 'Low Stock' : 'In Stock'}
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display font-bold text-base text-[#141619] leading-snug">
                      {product.name}
                    </h3>
                    <p className="text-xs text-stone-500 mt-0.5">
                      {product.category}
                      {product.supplier_id && supplierMap.get(product.supplier_id)
                        ? ` • ${supplierMap.get(product.supplier_id)}`
                        : ''}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-1">
                    <div className="bg-[#FAF8F5] rounded-xl p-2.5 border border-stone-200/70">
                      <p className="text-[10px] uppercase tracking-wider text-stone-500 font-semibold">
                        Live Stock
                      </p>
                      <p className="font-mono-num font-bold text-base text-[#141619] mt-0.5">
                        {formatNumber(product.current_stock)}{' '}
                        <span className="text-xs font-normal text-stone-500">{product.unit}</span>
                      </p>
                      <p className="text-[10px] text-stone-400">
                        Alert ≤ {formatNumber(product.min_stock_alert)}
                      </p>
                    </div>

                    <div className="bg-[#FAF8F5] rounded-xl p-2.5 border border-stone-200/70">
                      <p className="text-[10px] uppercase tracking-wider text-stone-500 font-semibold">
                        Sale Rate
                      </p>
                      <p className="font-mono-num font-bold text-base text-[#0F766E] mt-0.5">
                        {formatPKR(product.sale_price)}
                      </p>
                      <p className="text-[10px] text-stone-400">per {product.unit}</p>
                    </div>
                  </div>

                  {/* Owner-Only Financial Details */}
                  {isOwner ? (
                    <div className="grid grid-cols-3 gap-2 pt-1 text-xs border-t border-stone-100">
                      <div>
                        <p className="text-[10px] text-stone-400">Purchase</p>
                        <p className="font-mono-num font-semibold text-[#141619]">
                          {formatPKR(product.purchase_price)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-stone-400">Margin/Unit</p>
                        <p
                          className={`font-mono-num font-semibold ${
                            margin >= 0 ? 'text-[#0F766E]' : 'text-[#DC2626]'
                          }`}
                        >
                          {formatPKR(margin)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] text-stone-400">Stock Value</p>
                        <p className="font-mono-num font-semibold text-[#141619]">
                          {formatPKR(totalStockVal)}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-[11px] text-stone-400 pt-2 border-t border-stone-100">
                      <Lock className="w-3 h-3" /> Purchase rate &amp; margin hidden (Storekeeper Mode)
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-stone-100">
                  <button
                    onClick={() => openEditModal(product)}
                    className="btn-secondary flex-1 text-xs py-2 min-h-[40px]"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Edit
                  </button>
                  {isOwner && (
                    <button
                      onClick={() => void handleDelete(product)}
                      className="btn-secondary text-[#DC2626] border-red-200 hover:bg-red-50 px-3 min-h-[40px]"
                      aria-label={`Delete ${product.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4 overflow-y-auto">
          <div className="editorial-card w-full max-w-lg p-6 my-8 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-[#141619]">
                {editing ? 'Edit Product' : 'Add New Product'}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="p-2 rounded-lg text-stone-400 hover:bg-stone-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">SKU Code *</label>
                  <input
                    required
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    placeholder="SKU-042"
                    className="input-field font-mono-num uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Category *</label>
                  <input
                    required
                    list="category-options"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Pipes & Fittings"
                    className="input-field"
                  />
                  <datalist id="category-options">
                    {DEFAULT_CATEGORIES.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Product Name *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Master PPRC Pipe 25mm"
                  className="input-field"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Unit *</label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as ProductUnit)}
                    className="input-field"
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Supplier</label>
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    className="input-field"
                  >
                    <option value="">-- Optional --</option>
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {isOwner && (
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      Purchase Rate (PKR) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      required
                      value={purchasePrice}
                      onChange={(e) => setPurchasePrice(e.target.value)}
                      placeholder="1450"
                      className="input-field font-mono-num"
                    />
                  </div>
                )}
                <div className={isOwner ? '' : 'col-span-2'}>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Sale Rate (PKR) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                    placeholder="1850"
                    className="input-field font-mono-num"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Current Stock *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={currentStock}
                    onChange={(e) => setCurrentStock(e.target.value)}
                    className="input-field font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Min Alert Level *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    required
                    value={minStockAlert}
                    onChange={(e) => setMinStockAlert(e.target.value)}
                    className="input-field font-mono-num"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary flex-1">
                  {editing ? 'Update Product' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
