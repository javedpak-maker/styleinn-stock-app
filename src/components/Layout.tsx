import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  ArrowLeftRight,
  FileBarChart2,
  Settings,
  Truck,
  Shield,
  Lock,
  Unlock,
  Wifi,
  WifiOff,
  Download,
  LogOut,
  Boxes,
  MessageCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PinModal } from './PinModal';
import { buildWhatsAppUrl } from '../lib/formatters';
import { STYLEINN_WHATSAPP } from '../lib/supabase';

export const Layout: React.FC = () => {
  const navigate = useNavigate();
  const {
    business,
    isDemo,
    isSuperAdmin,
    appMode,
    isOnline,
    pendingSyncCount,
    isSyncing,
    switchToStorekeeper,
    unlockOwnerMode,
    signOut,
  } = useApp();
  const { canInstall, promptInstall } = usePWAInstall();
  const [pinModalOpen, setPinModalOpen] = useState(false);

  const handleModeToggle = () => {
    if (appMode === 'owner') {
      switchToStorekeeper();
    } else {
      setPinModalOpen(true);
    }
  };

  const navItems = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/items', label: 'Items', icon: Package },
    { to: '/stock', label: 'Stock In/Out', icon: ArrowLeftRight },
    { to: '/suppliers', label: 'Suppliers', icon: Truck, desktopOnly: true },
    { to: '/reports', label: 'Reports', icon: FileBarChart2 },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  const mobileNavItems = navItems.filter((item) => !item.desktopOnly);

  const demoCtaUrl = buildWhatsAppUrl(
    STYLEINN_WHATSAPP,
    'Assalam-o-Alaikum Style Inn! I just tried the StyleInn Stock Live Demo and want to get this Inventory & Stock Management System (Rs. 14,999) for my business.'
  );

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex flex-col">
      {/* Slim Live Demo Top Banner */}
      {isDemo && (
        <div className="no-print bg-[#141619] text-white px-3 sm:px-5 py-2 text-xs flex flex-wrap items-center justify-between gap-2 z-40">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-[#0F766E] animate-pulse" />
            <span className="font-medium">
              Live Demo Mode — <strong>Ravi Hardware Traders</strong> (Owner PIN:{' '}
              <span className="font-mono-num text-emerald-300 font-semibold">1234</span>)
            </span>
          </div>
          <a
            href={demoCtaUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5" /> Get This For Your Business
          </a>
        </div>
      )}

      <div className="flex-1 flex">
        {/* Desktop Left Sidebar */}
        <aside className="no-print hidden md:flex md:flex-col w-64 bg-white border-r border-stone-200/90 sticky top-0 h-screen shrink-0">
          <div className="p-5 border-b border-stone-100">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                <Boxes className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="font-display font-extrabold text-base text-[#141619] truncate">
                  StyleInn Stock
                </p>
                <p className="text-[11px] text-stone-500 truncate">
                  {business?.name || 'Inventory Manager'}
                </p>
              </div>
            </div>
          </div>

          <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3.5 min-h-[44px] rounded-xl text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-[#F0FDFA] text-[#0F766E] font-semibold border border-[#CCFBF1]'
                        : 'text-stone-600 hover:bg-stone-100/80 hover:text-[#141619]'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}

            {isSuperAdmin && (
              <NavLink
                to="/super-admin"
                className="flex items-center gap-3 px-3.5 min-h-[44px] rounded-xl text-sm font-medium text-stone-600 hover:bg-stone-100 mt-3 border border-dashed border-stone-300"
              >
                <Shield className="w-4 h-4 text-[#0F766E]" />
                <span>Super Admin</span>
              </NavLink>
            )}
          </nav>

          <div className="p-3 border-t border-stone-100 space-y-2">
            {canInstall && (
              <button
                onClick={() => void promptInstall()}
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#FAF8F5] border border-stone-200 hover:border-[#0F766E] text-xs font-semibold text-[#141619] flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4 text-[#0F766E]" /> Install App
              </button>
            )}
            <button
              onClick={async () => {
                await signOut();
                navigate('/login');
              }}
              className="w-full min-h-[44px] px-3.5 rounded-xl text-xs font-medium text-stone-500 hover:text-[#DC2626] hover:bg-red-50 flex items-center justify-center gap-2 transition-colors"
            >
              <LogOut className="w-4 h-4" />
              {isDemo ? 'Exit Live Demo' : 'Sign Out'}
            </button>
          </div>
        </aside>

        {/* Main Column */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Header */}
          <header className="no-print sticky top-0 z-30 bg-[#FAF8F5]/95 backdrop-blur border-b border-stone-200/80 px-4 sm:px-6 py-3">
            <div className="max-w-6xl mx-auto flex items-center justify-between gap-2">
              <div className="min-w-0 flex items-center gap-2.5">
                <div className="md:hidden w-9 h-9 rounded-xl bg-[#0F766E] text-white flex items-center justify-center shrink-0">
                  <Boxes className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm sm:text-base text-[#141619] truncate">
                    {business?.name || 'StyleInn Stock'}
                  </p>
                  <p className="text-[11px] text-stone-500 truncate hidden sm:block">
                    {business?.address || business?.city || 'Pakistan'} •{' '}
                    <span className="font-mono-num">{business?.phone}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {/* Online / Offline Sync Pill */}
                <span
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-semibold border ${
                    isOnline
                      ? 'bg-white text-[#0F766E] border-stone-200'
                      : 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A]'
                  }`}
                  title={
                    isOnline
                      ? pendingSyncCount > 0
                        ? `${pendingSyncCount} items syncing`
                        : 'Online & Synced'
                      : 'Offline Mode — Changes saved locally'
                  }
                >
                  {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">
                    {!isOnline
                      ? 'Offline Mode'
                      : isSyncing
                      ? 'Syncing...'
                      : pendingSyncCount > 0
                      ? `Pending (${pendingSyncCount})`
                      : 'Online • Synced'}
                  </span>
                </span>

                {/* Owner <-> Storekeeper Mode Toggle */}
                <button
                  onClick={handleModeToggle}
                  className={`inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-full text-xs font-semibold border transition-colors ${
                    appMode === 'owner'
                      ? 'bg-[#141619] text-white border-[#141619] hover:bg-stone-800'
                      : 'bg-[#FFFBEB] text-[#D97706] border-[#FDE68A] hover:bg-amber-100'
                  }`}
                >
                  {appMode === 'owner' ? (
                    <>
                      <Unlock className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Owner Mode</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Storekeeper</span>
                    </>
                  )}
                </button>

                {canInstall && (
                  <button
                    onClick={() => void promptInstall()}
                    className="md:hidden inline-flex items-center justify-center w-9 h-9 rounded-full bg-white border border-stone-200 text-[#0F766E]"
                    aria-label="Install App"
                    title="Install App"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </header>

          {/* Page Content */}
          <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-10">
            <Outlet />
          </main>
        </div>
      </div>

      {/* Bottom Mobile Navigation (minimum 44px touch targets) */}
      <nav className="no-print md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur border-t border-stone-200 px-1.5 py-1.5 safe-area-pb">
        <div className="grid grid-cols-5 gap-1">
          {mobileNavItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center min-h-[48px] rounded-xl text-[10px] font-semibold transition-colors ${
                    isActive ? 'text-[#0F766E] bg-[#F0FDFA]' : 'text-stone-500 hover:text-[#141619]'
                  }`
                }
              >
                <Icon className="w-5 h-5 mb-0.5" />
                <span className="truncate max-w-full px-0.5">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      <PinModal
        isOpen={pinModalOpen}
        onClose={() => setPinModalOpen(false)}
        onVerify={unlockOwnerMode}
      />
    </div>
  );
};
