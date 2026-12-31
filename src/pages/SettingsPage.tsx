import React, { useRef, useState } from 'react';
import {
  Save,
  Download,
  Upload,
  FileSpreadsheet,
  Lock,
  Smartphone,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { FullBackupSnapshot } from '../types';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PinModal } from '../components/PinModal';
import { downloadJSONBackup, exportFullCSVBundle } from '../lib/exports';

export const SettingsPage: React.FC = () => {
  const {
    business,
    products,
    suppliers,
    movements,
    appMode,
    isDemo,
    unlockOwnerMode,
    updateBusinessSettings,
    restoreFromBackup,
    resetDemoData,
  } = useApp();
  const { showToast } = useToast();
  const { canInstall, isInstalled, promptInstall } = usePWAInstall();

  const isOwner = appMode === 'owner';
  const [pinOpen, setPinOpen] = useState(false);

  const [name, setName] = useState(business?.name || '');
  const [ownerName, setOwnerName] = useState(business?.owner_name || '');
  const [phone, setPhone] = useState(business?.phone || '');
  const [city, setCity] = useState(business?.city || '');
  const [address, setAddress] = useState(business?.address || '');
  const [ownerPin, setOwnerPin] = useState(business?.owner_pin || '1234');
  const [saving, setSaving] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOwner) {
    return (
      <div className="space-y-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
            Business Configuration
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#141619]">Settings</h1>
        </div>
        <div className="editorial-card p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FFFBEB] border border-[#FDE68A] text-[#D97706] mx-auto flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <div>
            <h2 className="font-display font-bold text-lg text-[#141619]">Settings Locked</h2>
            <p className="text-sm text-stone-500 max-w-md mx-auto mt-1">
              Business details, Owner PIN, and Full Data Backup/Restore are restricted to Owner Mode.
            </p>
          </div>
          <button onClick={() => setPinOpen(true)} className="btn-primary">
            Unlock with Owner PIN
          </button>
        </div>
        <PinModal isOpen={pinOpen} onClose={() => setPinOpen(false)} onVerify={unlockOwnerMode} />
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ownerPin.trim().length < 4) {
      showToast('Owner PIN must be at least 4 digits.', 'warning');
      return;
    }
    setSaving(true);
    try {
      await updateBusinessSettings({
        name: name.trim(),
        owner_name: ownerName.trim(),
        phone: phone.trim(),
        city: city.trim(),
        address: address.trim(),
        owner_pin: ownerPin.trim(),
      });
      showToast('Business settings saved!', 'success');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadJSON = () => {
    if (!business) return;
    const snapshot: FullBackupSnapshot = {
      version: '1.0',
      exported_at: new Date().toISOString(),
      app: 'StyleInn Stock',
      business,
      suppliers,
      products,
      stock_movements: movements,
    };
    downloadJSONBackup(snapshot);
    showToast('Full JSON backup snapshot downloaded!', 'success');
  };

  const handleExportCSVBundle = () => {
    if (!business) return;
    exportFullCSVBundle(business, products, suppliers, movements);
    showToast('Products & Stock Movements CSV bundle exported!', 'success');
  };

  const handleRestoreJSON = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FullBackupSnapshot;
      await restoreFromBackup(parsed);
      setName(parsed.business.name);
      setOwnerName(parsed.business.owner_name);
      setPhone(parsed.business.phone);
      setCity(parsed.business.city || '');
      setAddress(parsed.business.address);
      setOwnerPin(parsed.business.owner_pin || '1234');
      showToast('Backup snapshot restored successfully!', 'success');
    } catch (err) {
      showToast((err as Error).message || 'Invalid backup JSON file.', 'error');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[#0F766E]">
          Owner Controls
        </p>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#141619]">
          Settings &amp; Backup
        </h1>
      </div>

      {/* Business Profile Form */}
      <form onSubmit={handleSaveProfile} className="editorial-card p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div>
            <h2 className="font-display font-bold text-base text-[#141619]">Business Profile &amp; PIN</h2>
            <p className="text-xs text-stone-500">Shown on A4 PDFs, 80mm thermal slips &amp; WhatsApp cards</p>
          </div>
          <span className="badge-instock">
            <ShieldCheck className="w-3.5 h-3.5" /> Owner Mode
          </span>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Business Name *</label>
            <input required value={name} onChange={(e) => setName(e.target.value)} className="input-field" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">Owner Name *</label>
            <input required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} className="input-field" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">WhatsApp Phone *</label>
            <input required value={phone} onChange={(e) => setPhone(e.target.value)} className="input-field font-mono-num" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">City</label>
            <input value={city} onChange={(e) => setCity(e.target.value)} className="input-field" />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-stone-600 mb-1">Shop / Warehouse Address</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} className="input-field" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-stone-600 mb-1">
              4-Digit Owner PIN *
            </label>
            <input
              required
              inputMode="numeric"
              maxLength={6}
              value={ownerPin}
              onChange={(e) => setOwnerPin(e.target.value.replace(/\D/g, ''))}
              className="input-field font-mono-num tracking-widest"
            />
            <p className="text-[11px] text-stone-400 mt-1">
              Protects purchase prices, profit reports, deletion, and backup controls.
            </p>
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button type="submit" disabled={saving} className="btn-primary">
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Business Settings'}
          </button>
        </div>
      </form>

      {/* 1-Click Full Data Backup */}
      <section className="editorial-card p-5 sm:p-6 space-y-4">
        <div>
          <h2 className="font-display font-bold text-base text-[#141619]">
            1-Click Full Data Backup &amp; Restore
          </h2>
          <p className="text-xs text-stone-500">
            Export your entire inventory, suppliers, and stock movement history anytime.
          </p>
        </div>

        <div className="grid sm:grid-cols-3 gap-3">
          <button onClick={handleExportCSVBundle} className="btn-secondary justify-start px-4">
            <FileSpreadsheet className="w-4 h-4 text-[#0F766E] shrink-0" />
            <span>Export CSV/Excel Bundle</span>
          </button>

          <button onClick={handleDownloadJSON} className="btn-primary justify-start px-4">
            <Download className="w-4 h-4 shrink-0" />
            <span>Download JSON Snapshot</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary justify-start px-4"
          >
            <Upload className="w-4 h-4 text-[#D97706] shrink-0" />
            <span>Restore JSON Snapshot</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={(e) => void handleRestoreJSON(e)}
            className="hidden"
          />
        </div>
      </section>

      {/* PWA Install & Demo Reset */}
      <div className="grid sm:grid-cols-2 gap-4">
        <section className="editorial-card p-5 space-y-3">
          <div className="flex items-center gap-2.5">
            <Smartphone className="w-5 h-5 text-[#0F766E]" />
            <h3 className="font-display font-bold text-base text-[#141619]">Install Offline App (PWA)</h3>
          </div>
          <p className="text-xs text-stone-500">
            Install StyleInn Stock on Android, iOS, or Windows for instant offline access and full-screen speed.
          </p>
          {isInstalled ? (
            <span className="badge-instock">App Installed on This Device</span>
          ) : canInstall ? (
            <button onClick={() => void promptInstall()} className="btn-primary text-xs">
              <Download className="w-4 h-4" /> Install StyleInn Stock Now
            </button>
          ) : (
            <p className="text-xs text-stone-400">
              Use your browser menu (&ldquo;Add to Home Screen&rdquo; or &ldquo;Install App&rdquo;) to install.
            </p>
          )}
        </section>

        {isDemo && (
          <section className="editorial-card p-5 space-y-3">
            <div className="flex items-center gap-2.5">
              <RotateCcw className="w-5 h-5 text-[#D97706]" />
              <h3 className="font-display font-bold text-base text-[#141619]">Reset Live Demo</h3>
            </div>
            <p className="text-xs text-stone-500">
              Restore the Ravi Hardware &amp; Sanitary Traders demo inventory and movements to their initial state.
            </p>
            <button onClick={resetDemoData} className="btn-secondary text-xs">
              <RotateCcw className="w-4 h-4" /> Reset Demo Data
            </button>
          </section>
        )}
      </div>
    </div>
  );
};
