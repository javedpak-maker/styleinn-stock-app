import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Boxes,
  Eye,
  EyeOff,
  ArrowRight,
  KeyRound,
  Sparkles,
  ShieldCheck,
  Mail,
  ArrowLeft,
} from 'lucide-react';
import { isSupabaseConfigured, supabase, SUPER_ADMIN_EMAIL } from '../lib/supabase';
import { useApp } from '../context/AppContext';
import { useToast } from '../context/ToastContext';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { enterDemoMode } = useApp();
  const { showToast } = useToast();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [showForgotForm, setShowForgotForm] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetLoading, setResetLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSupabaseConfigured || !supabase) {
      showToast('Supabase is not configured in .env — launching Live Demo Mode.', 'info');
      enterDemoMode();
      navigate('/?demo=true');
      return;
    }

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        showToast(error.message || 'Invalid email or password.', 'error');
        return;
      }
      showToast('Signed in successfully!', 'success');
      if (data.user?.email?.toLowerCase() === SUPER_ADMIN_EMAIL) {
        navigate('/super-admin');
      } else {
        navigate('/');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) {
      showToast('Please enter your account email address.', 'warning');
      return;
    }
    if (!isSupabaseConfigured || !supabase) {
      showToast('Password reset requires Supabase configuration.', 'warning');
      return;
    }

    setResetLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(resetEmail.trim(), {
        redirectTo: window.location.origin + '/reset-password',
      });
      if (error) {
        showToast(error.message, 'error');
      } else {
        showToast(`Password reset link sent to ${resetEmail.trim()}. Check your inbox.`, 'success');
        setShowForgotForm(false);
      }
    } finally {
      setResetLoading(false);
    }
  };

  const handleTryDemo = () => {
    enterDemoMode();
    navigate('/?demo=true');
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col justify-between px-4 py-8 md:py-12">
      <div className="max-w-md w-full mx-auto my-auto space-y-6">
        {/* Brand Header */}
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#0F766E] text-white shadow-elevated">
            <Boxes className="w-7 h-7" />
          </div>
          <div>
            <span className="inline-block text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0F766E]">
              Style Inn • styleinn.co.uk
            </span>
            <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-[#141619] mt-0.5">
              StyleInn Stock
            </h1>
            <p className="text-sm text-stone-500 mt-1">
              Inventory, Stock &amp; Supplier Ledger for Pakistani Wholesalers &amp; Traders
            </p>
          </div>
        </div>

        {/* Main Auth Card */}
        <div className="editorial-card p-6 sm:p-7 space-y-5">
          {!showForgotForm ? (
            <>
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-lg text-[#141619]">Sign in to your store</h2>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#0F766E] bg-[#F0FDFA] px-2.5 py-1 rounded-full border border-[#CCFBF1]">
                  <ShieldCheck className="w-3.5 h-3.5" /> Multi-Tenant
                </span>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-1.5">
                    Business Email
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@yourbusiness.pk"
                    className="input-field"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setResetEmail(email);
                        setShowForgotForm(true);
                      }}
                      className="text-xs font-semibold text-[#0F766E] hover:underline"
                    >
                      Forgot Password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="input-field pr-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-1 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg text-stone-400 hover:text-[#141619]"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button type="submit" disabled={loading} className="btn-primary w-full text-base">
                  {loading ? 'Signing in...' : 'Sign In'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </>
          ) : (
            <form onSubmit={handleForgotPassword} className="space-y-4">
              <button
                type="button"
                onClick={() => setShowForgotForm(false)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-[#141619]"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Sign In
              </button>
              <div>
                <h2 className="font-display font-bold text-lg text-[#141619] flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-[#0F766E]" /> Reset your password
                </h2>
                <p className="text-xs text-stone-500 mt-1">
                  Enter your registered email and we&apos;ll send a secure password reset link.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500 mb-1.5">
                  Account Email
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={resetEmail}
                    onChange={(e) => setResetEmail(e.target.value)}
                    placeholder="owner@yourbusiness.pk"
                    className="input-field pl-10"
                  />
                </div>
              </div>
              <button type="submit" disabled={resetLoading} className="btn-primary w-full">
                {resetLoading ? 'Sending Reset Link...' : 'Send Password Reset Link'}
              </button>
            </form>
          )}

          {/* Divider */}
          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-stone-200" />
            </div>
            <div className="relative flex justify-center text-xs uppercase tracking-wider">
              <span className="bg-white px-3 text-stone-400 font-medium">Or explore instantly</span>
            </div>
          </div>

          {/* Prominent Live Demo CTA */}
          <button
            type="button"
            onClick={handleTryDemo}
            className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#F0FDFA] hover:bg-[#CCFBF1]/70 border-2 border-[#0F766E]/30 text-[#0F766E] font-semibold text-sm flex items-center justify-center gap-2 transition-all"
          >
            <Sparkles className="w-4 h-4" />
            Try Live Demo (No Login Needed)
          </button>
          <p className="text-[11px] text-center text-stone-500">
            Pre-loaded with <strong>Ravi Hardware &amp; Sanitary Traders</strong> (Lahore) • Owner PIN:{' '}
            <span className="font-mono-num font-semibold text-[#141619]">1234</span>
          </p>
        </div>
      </div>

      <footer className="text-center text-xs text-stone-400 pt-6">
        © {new Date().getFullYear()} Style Inn (<a href="https://styleinn.co.uk" target="_blank" rel="noreferrer" className="underline hover:text-stone-600">styleinn.co.uk</a>) • Offline-First PWA
      </footer>
    </div>
  );
};
