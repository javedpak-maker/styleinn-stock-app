import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Plus,
  Shield,
  Wand2,
  Copy,
  Check,
  MessageCircle,
  KeyRound,
  Power,
  X,
  LogOut,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import { Business } from '../types';
import { createEphemeralSupabaseClient, isSupabaseConfigured, supabase } from '../lib/supabase';
import { buildWhatsAppUrl, formatDate, generateStrongPassword } from '../lib/formatters';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';

interface ProvisionedCard {
  businessName: string;
  ownerName: string;
  phone: string;
  email: string;
  password: string;
}

export const SuperAdminPage: React.FC = () => {
  const navigate = useNavigate();
  const { isSuperAdmin, user, signOut } = useApp();
  const { showToast } = useToast();

  const [businesses, setBusinesses] = useState<Business[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [provisioned, setProvisioned] = useState<ProvisionedCard | null>(null);
  const [copied, setCopied] = useState(false);

  // Form fields
  const [bizName, setBizName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [city, setCity] = useState('Lahore');
  const [phone, setPhone] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [clientEmail, setClientEmail] = useState('');
  const [clientPassword, setClientPassword] = useState('');

  const fetchBusinesses = useCallback(async () => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('stock_businesses')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      setBusinesses((data || []) as Business[]);
    } catch (err) {
      showToast((err as Error).message || 'Failed to load businesses.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (isSuperAdmin) {
      void fetchBusinesses();
    } else {
      setLoading(false);
    }
  }, [fetchBusinesses, isSuperAdmin]);

  if (!isSuperAdmin) {
    return (
      <div className="min-h-screen bg-[#FAF8F5] flex items-center justify-center p-4">
        <div className="editorial-card max-w-md w-full p-7 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#DC2626] mx-auto flex items-center justify-center">
            <Shield className="w-6 h-6" />
          </div>
          <h1 className="font-display font-bold text-xl text-[#141619]">Super Admin Access Only</h1>
          <p className="text-sm text-stone-500">
            This panel is restricted to the configured Style Inn Super Admin account.
          </p>
          <button onClick={() => navigate('/')} className="btn-primary w-full">
            <ArrowLeft className="w-4 h-4" /> Return to App
          </button>
        </div>
      </div>
    );
  }

  const handleProvisionClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured || !supabase) {
      showToast('Configure Supabase credentials to provision live client accounts.', 'error');
      return;
    }
    if (clientPassword.length < 6) {
      showToast('Assign a password of at least 6 characters.', 'warning');
      return;
    }

    setSubmitting(true);
    try {
      // Zero-Logout Provisioning using ephemeral client with persistSession: false
      const tempClient = createEphemeralSupabaseClient();
      if (!tempClient) throw new Error('Unable to initialize temporary auth client.');

      const { data: signUpData, error: signUpError } = await tempClient.auth.signUp({
        email: clientEmail.trim(),
        password: clientPassword,
        options: {
          data: {
            full_name: ownerName.trim(),
            business_name: bizName.trim(),
          },
        },
      });

      if (signUpError) {
        throw new Error(signUpError.message);
      }

      const newUserId = signUpData.user?.id;
      if (!newUserId) {
        throw new Error('Auth user created but user ID was not returned.');
      }

      // Super Admin remains logged in on primary `supabase` client -> insert business row
      const { data: newBiz, error: insertError } = await supabase
        .from('stock_businesses')
        .insert({
          owner_user_id: newUserId,
          owner_email: clientEmail.trim(),
          name: bizName.trim(),
          owner_name: ownerName.trim(),
          city: city.trim(),
          address: city.trim(),
          phone: phone.trim(),
          owner_pin: '1234',
          is_active: isActive,
        })
        .select()
        .single();

      if (insertError) throw new Error(insertError.message);

      setBusinesses((prev) => [newBiz as Business, ...prev]);
      setProvisioned({
        businessName: bizName.trim(),
        ownerName: ownerName.trim(),
        phone: phone.trim(),
        email: clientEmail.trim(),
        password: clientPassword,
      });

      // Reset modal form
      setBizName('');
      setOwnerName('');
      setCity('Lahore');
      setPhone('');
      setClientEmail('');
      setClientPassword('');
      setIsActive(true);
      setShowAddModal(false);
      showToast('Client account & business provisioned without logging you out!', 'success');
    } catch (err) {
      showToast((err as Error).message || 'Failed to provision client.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (biz: Business) => {
    if (!supabase) return;
    const nextState = !biz.is_active;
    const { error } = await supabase
      .from('stock_businesses')
      .update({ is_active: nextState })
      .eq('id', biz.id);
    if (error) {
      showToast(error.message, 'error');
      return;
    }
    setBusinesses((prev) => prev.map((b) => (b.id === biz.id ? { ...b, is_active: nextState } : b)));
    showToast(
      `${biz.name} is now ${nextState ? 'Active' : 'Suspended'}.`,
      nextState ? 'success' : 'warning'
    );
  };

  const handleResetClientPassword = async (biz: Business) => {
    if (!supabase) return;
    const targetEmail = biz.owner_email || window.prompt(`Enter login email for ${biz.name}:`) || '';
    if (!targetEmail.trim()) return;

    const { error } = await supabase.auth.resetPasswordForEmail(targetEmail.trim(), {
      redirectTo: window.location.origin + '/reset-password',
    });
    if (error) {
      showToast(error.message, 'error');
    } else {
      showToast(`Password reset link emailed to ${targetEmail.trim()}.`, 'success');
    }
  };

  const buildProvisionedText = (card: ProvisionedCard) =>
    `Assalam-o-Alaikum ${card.ownerName}!\n\nYour *StyleInn Stock* account for *${card.businessName}* is now ready:\n\n🔗 App URL: https://stock.styleinn.co.uk\n📧 Login Email: ${card.email}\n🔑 Password: ${card.password}\n🔒 Default Owner PIN: 1234\n\nPlease sign in and change your PIN from Settings. Need help? Reply here!\n— Style Inn (styleinn.co.uk)`;

  const handleCopyCredentials = async () => {
    if (!provisioned) return;
    await navigator.clipboard.writeText(buildProvisionedText(provisioned));
    setCopied(true);
    showToast('Login details copied for WhatsApp!', 'success');
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] pb-16">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-stone-200 px-4 sm:px-6 py-3.5">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#141619] text-white flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display font-bold text-lg text-[#141619] leading-tight">
                StyleInn Super Admin
              </h1>
              <p className="text-xs text-stone-500">{user?.email} • Multi-Tenant Provisioning</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button onClick={() => void fetchBusinesses()} className="btn-secondary">
              <RefreshCw className="w-4 h-4" />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button onClick={() => setShowAddModal(true)} className="btn-primary">
              <Plus className="w-4 h-4" /> Add New Business
            </button>
            <button
              onClick={async () => {
                await signOut();
                navigate('/login');
              }}
              className="btn-secondary text-[#DC2626] border-red-200 hover:bg-red-50"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 space-y-6">
        {/* Provisioned Success Card */}
        {provisioned && (
          <div className="editorial-card border-2 border-[#0F766E] bg-[#F0FDFA]/70 p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="badge-instock mb-2">Client Ready</span>
                <h2 className="font-display font-bold text-lg text-[#141619]">
                  Client Ready — Copy Login Details for WhatsApp
                </h2>
                <p className="text-xs text-stone-600">
                  {provisioned.businessName} ({provisioned.ownerName}) has been provisioned.
                </p>
              </div>
              <button
                onClick={() => setProvisioned(null)}
                className="p-2 rounded-lg text-stone-500 hover:bg-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid sm:grid-cols-3 gap-3 bg-white rounded-xl p-4 border border-[#CCFBF1]">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-stone-400 font-semibold">App URL</p>
                <p className="font-mono-num text-sm font-semibold text-[#0F766E] mt-0.5">
                  stock.styleinn.co.uk
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-stone-400 font-semibold">Login Email</p>
                <p className="font-mono-num text-sm font-semibold text-[#141619] mt-0.5 break-all">
                  {provisioned.email}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-stone-400 font-semibold">Assigned Password</p>
                <p className="font-mono-num text-sm font-semibold text-[#141619] mt-0.5">
                  {provisioned.password}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button onClick={handleCopyCredentials} className="btn-primary">
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied for WhatsApp!' : 'Copy Login Details'}
              </button>
              <a
                href={buildWhatsAppUrl(provisioned.phone, buildProvisionedText(provisioned))}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary text-[#0F766E] border-[#0F766E]/30 hover:bg-[#F0FDFA]"
              >
                <MessageCircle className="w-4 h-4" /> Send Directly on WhatsApp
              </a>
            </div>
          </div>
        )}

        {/* KPI Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div className="editorial-card p-4">
            <p className="text-xs font-medium text-stone-500">Total Clients</p>
            <p className="font-mono-num text-2xl font-bold text-[#141619] mt-1">{businesses.length}</p>
          </div>
          <div className="editorial-card p-4">
            <p className="text-xs font-medium text-stone-500">Active Subscriptions</p>
            <p className="font-mono-num text-2xl font-bold text-[#0F766E] mt-1">
              {businesses.filter((b) => b.is_active).length}
            </p>
          </div>
          <div className="editorial-card p-4 col-span-2 sm:col-span-1">
            <p className="text-xs font-medium text-stone-500">Suspended</p>
            <p className="font-mono-num text-2xl font-bold text-[#DC2626] mt-1">
              {businesses.filter((b) => !b.is_active).length}
            </p>
          </div>
        </div>

        {/* Businesses Table / Cards */}
        <div className="editorial-card overflow-hidden">
          <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-[#141619] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#0F766E]" /> Provisioned Client Businesses
            </h2>
            <span className="text-xs text-stone-500">{businesses.length} tenants</span>
          </div>

          {loading ? (
            <div className="p-10 text-center text-sm text-stone-500">Loading client tenants...</div>
          ) : businesses.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-sm text-stone-500">No businesses provisioned yet.</p>
              <button onClick={() => setShowAddModal(true)} className="btn-primary">
                <Plus className="w-4 h-4" /> Provision First Client
              </button>
            </div>
          ) : (
            <div className="divide-y divide-stone-100">
              {businesses.map((biz) => (
                <div
                  key={biz.id}
                  className="p-4 sm:px-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-stone-50/70 transition-colors"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-display font-bold text-base text-[#141619]">{biz.name}</h3>
                      <span className={biz.is_active ? 'badge-instock' : 'badge-out'}>
                        {biz.is_active ? 'Active' : 'Suspended'}
                      </span>
                    </div>
                    <p className="text-xs text-stone-500">
                      Owner: <strong className="text-stone-700">{biz.owner_name}</strong> •{' '}
                      {biz.city || biz.address || 'Pakistan'} •{' '}
                      <span className="font-mono-num">{biz.phone || 'No phone'}</span>
                    </p>
                    <p className="text-xs text-stone-400">
                      {biz.owner_email ? `${biz.owner_email} • ` : ''}Created {formatDate(biz.created_at)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => void handleToggleActive(biz)}
                      className={`btn-secondary text-xs px-3 ${
                        biz.is_active
                          ? 'text-[#D97706] border-amber-200 hover:bg-amber-50'
                          : 'text-[#0F766E] border-teal-200 hover:bg-teal-50'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      {biz.is_active ? 'Suspend' : 'Activate'}
                    </button>

                    <button
                      onClick={() => void handleResetClientPassword(biz)}
                      className="btn-secondary text-xs px-3"
                    >
                      <KeyRound className="w-3.5 h-3.5" /> Reset Password
                    </button>

                    <a
                      href={buildWhatsAppUrl(
                        biz.phone,
                        `Assalam-o-Alaikum ${biz.owner_name}, reaching out from Style Inn support regarding ${biz.name} (StyleInn Stock).`
                      )}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-primary text-xs px-3"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Client
                    </a>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Add New Business Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4 overflow-y-auto">
          <div className="editorial-card w-full max-w-lg p-6 my-8 space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display font-bold text-lg text-[#141619]">Add New Business</h2>
                <p className="text-xs text-stone-500">
                  Creates client login &amp; tenant record while keeping you logged in.
                </p>
              </div>
              <button
                onClick={() => setShowAddModal(false)}
                className="p-2 rounded-lg text-stone-400 hover:bg-stone-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleProvisionClient} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Business Name *</label>
                  <input
                    required
                    value={bizName}
                    onChange={(e) => setBizName(e.target.value)}
                    placeholder="e.g. Al-Madina Hardware"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">Owner Name *</label>
                  <input
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. Muhammad Bilal"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">City *</label>
                  <input
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Lahore / Karachi / Faisalabad"
                    className="input-field"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">WhatsApp Phone *</label>
                  <input
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+92 300 1234567"
                    className="input-field font-mono-num"
                  />
                </div>
              </div>

              <label className="flex items-center justify-between p-3 rounded-xl bg-[#FAF8F5] border border-stone-200 cursor-pointer">
                <div>
                  <p className="text-sm font-semibold text-[#141619]">Active Status</p>
                  <p className="text-xs text-stone-500">Allow immediate login &amp; data access</p>
                </div>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-5 h-5 accent-[#0F766E]"
                />
              </label>

              {/* Client Login Credentials Section */}
              <div className="p-4 rounded-xl bg-[#F0FDFA]/70 border border-[#CCFBF1] space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#0F766E]">
                  Client Login Credentials
                </p>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Client Login Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="client@business.pk"
                    className="input-field"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-stone-600">Assign Password *</label>
                    <button
                      type="button"
                      onClick={() => setClientPassword(generateStrongPassword(12))}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] hover:underline"
                    >
                      <Wand2 className="w-3.5 h-3.5" /> Auto-Generate Strong Password
                    </button>
                  </div>
                  <input
                    type="text"
                    required
                    minLength={6}
                    value={clientPassword}
                    onChange={(e) => setClientPassword(e.target.value)}
                    placeholder="Click auto-generate or type password"
                    className="input-field font-mono-num"
                  />
                </div>
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="btn-secondary flex-1"
                >
                  Cancel
                </button>
                <button type="submit" disabled={submitting} className="btn-primary flex-1">
                  {submitting ? 'Provisioning...' : 'Create Client & Business'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
