import React, { useMemo, useState } from 'react';
import { Truck, Plus, MessageCircle, Edit3, Trash2, X, MapPin, Phone } from 'lucide-react';
import { Supplier } from '../types';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { buildWhatsAppUrl, formatPKR } from '../lib/formatters';

export const SuppliersPage: React.FC = () => {
  const { business, suppliers, products, movements, appMode, addSupplier, updateSupplier, deleteSupplier } =
    useApp();
  const { showToast } = useToast();
  const isOwner = appMode === 'owner';

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Supplier | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('Lahore');
  const [openingBalance, setOpeningBalance] = useState('0');

  const supplierStats = useMemo(() => {
    const map = new Map<string, { itemCount: number; lowCount: number; totalPurchased: number }>();
    suppliers.forEach((s) => {
      const supplied = products.filter((p) => p.supplier_id === s.id);
      const lowCount = supplied.filter((p) => p.current_stock <= p.min_stock_alert).length;
      const totalPurchased = movements
        .filter((m) => m.movement_type === 'in' && m.party_name.toLowerCase() === s.name.toLowerCase())
        .reduce((sum, m) => sum + m.total_value, 0);
      map.set(s.id, { itemCount: supplied.length, lowCount, totalPurchased });
    });
    return map;
  }, [suppliers, products, movements]);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setPhone('+92 3');
    setCity('Lahore');
    setOpeningBalance('0');
    setModalOpen(true);
  };

  const openEdit = (supplier: Supplier) => {
    setEditing(supplier);
    setName(supplier.name);
    setPhone(supplier.phone);
    setCity(supplier.city);
    setOpeningBalance(String(supplier.opening_balance));
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: name.trim(),
      phone: phone.trim(),
      city: city.trim(),
      opening_balance: Number(openingBalance) || 0,
    };
    if (editing) {
      await updateSupplier(editing.id, payload);
      showToast(`${payload.name} updated.`, 'success');
    } else {
      await addSupplier(payload);
      showToast(`${payload.name} added to suppliers.`, 'success');
    }
    setModalOpen(false);
  };

  const handleDelete = async (supplier: Supplier) => {
    if (!isOwner) {
      showToast('Owner Mode required to delete suppliers.', 'warning');
      return;
    }
    if (!window.confirm(`Delete supplier "${supplier.name}"?`)) return;
    await deleteSupplier(supplier.id);
    showToast('Supplier removed.', 'info');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
            Vendor Directory
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#141619]">
            Suppliers
          </h1>
        </div>
        <button onClick={openAdd} className="btn-primary">
          <Plus className="w-4 h-4" /> Add Supplier
        </button>
      </div>

      {suppliers.length === 0 ? (
        <div className="editorial-card p-10 text-center space-y-2">
          <Truck className="w-8 h-8 text-stone-300 mx-auto" />
          <p className="text-sm font-semibold text-[#141619]">No suppliers added yet</p>
          <p className="text-xs text-stone-500">Add your wholesalers &amp; distributors for 1-click WhatsApp reorders.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {suppliers.map((sup) => {
            const st = supplierStats.get(sup.id) || { itemCount: 0, lowCount: 0, totalPurchased: 0 };
            const suppliedItems = products.filter((p) => p.supplier_id === sup.id);
            const lowItems = suppliedItems.filter((p) => p.current_stock <= p.min_stock_alert);
            const waMsg =
              lowItems.length > 0
                ? `Assalam-o-Alaikum ${sup.name},\n\nReorder request from *${business?.name}*:\n${lowItems
                    .map((i) => `• ${i.name} (${i.sku}) — Current: ${i.current_stock} ${i.unit}`)
                    .join('\n')}\n\nPlease share availability & dispatch timing.`
                : `Assalam-o-Alaikum ${sup.name}, reaching out from *${business?.name}* for a new stock order.`;

            return (
              <div key={sup.id} className="editorial-card p-5 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-display font-bold text-base text-[#141619]">{sup.name}</h3>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500 mt-1">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" /> {sup.city || 'Pakistan'}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono-num">
                          <Phone className="w-3.5 h-3.5" /> {sup.phone || 'N/A'}
                        </span>
                      </div>
                    </div>
                    {st.lowCount > 0 && <span className="badge-low">{st.lowCount} Low</span>}
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-[#FAF8F5] rounded-xl p-2.5 border border-stone-200/70">
                      <p className="text-[10px] uppercase tracking-wider text-stone-500 font-semibold">
                        Items Supplied
                      </p>
                      <p className="font-mono-num font-bold text-base text-[#141619] mt-0.5">
                        {st.itemCount} SKUs
                      </p>
                    </div>
                    <div className="bg-[#FAF8F5] rounded-xl p-2.5 border border-stone-200/70">
                      <p className="text-[10px] uppercase tracking-wider text-stone-500 font-semibold">
                        Purchases Logged
                      </p>
                      <p className="font-mono-num font-bold text-sm text-[#0F766E] mt-1">
                        {isOwner ? formatPKR(st.totalPurchased) : 'Locked'}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-stone-100">
                  <a
                    href={buildWhatsAppUrl(sup.phone, waMsg)}
                    target="_blank"
                    rel="noreferrer"
                    className="btn-primary flex-1 text-xs min-h-[40px]"
                  >
                    <MessageCircle className="w-4 h-4" /> WhatsApp Order
                  </a>
                  <button
                    onClick={() => openEdit(sup)}
                    className="btn-secondary px-3 min-h-[40px]"
                    aria-label="Edit supplier"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  {isOwner && (
                    <button
                      onClick={() => void handleDelete(sup)}
                      className="btn-secondary px-3 min-h-[40px] text-[#DC2626] border-red-200 hover:bg-red-50"
                      aria-label="Delete supplier"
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4">
          <div className="editorial-card w-full max-w-md p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-[#141619]">
                {editing ? 'Edit Supplier' : 'Add New Supplier'}
              </h2>
              <button onClick={() => setModalOpen(false)} className="p-2 rounded-lg text-stone-400 hover:bg-stone-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">Supplier Name *</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Master Pipes Lahore"
                  className="input-field"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">WhatsApp Phone *</label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+92 321 4455667"
                    className="input-field font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">City</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Lahore"
                    className="input-field"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-600 mb-1">
                  Opening Payable Balance (PKR)
                </label>
                <input
                  type="number"
                  step="any"
                  value={openingBalance}
                  onChange={(e) => setOpeningBalance(e.target.value)}
                  className="input-field font-mono-num"
                />
              </div>
              <div className="flex gap-2.5 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary flex-1">
                  Cancel
                </button>
                <button type="submit" className="btn-primary flex-1">
                  {editing ? 'Update Supplier' : 'Save Supplier'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
