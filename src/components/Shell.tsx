import React, { useState } from 'react';
import {
  Activity,
  Bot,
  Brain,
  CheckSquare,
  Code2,
  Cpu,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  RefreshCw,
  Server,
  Settings,
  Target,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext.tsx';
import { t } from '../lib/i18n.ts';
import type { Language, NavPage } from '../types/index.ts';

const NAV_ITEMS: Array<{ id: NavPage; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'dashboard', icon: LayoutDashboard },
  { id: 'chat', icon: MessageSquare },
  { id: 'projects', icon: FolderKanban },
  { id: 'bots', icon: Bot },
  { id: 'prospects', icon: Target },
  { id: 'models', icon: Cpu },
  { id: 'tasks', icon: CheckSquare },
  { id: 'memory', icon: Brain },
  { id: 'servers', icon: Server },
  { id: 'devcenter', icon: Code2 },
  { id: 'settings', icon: Settings },
];

export function DjalilEmblem({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
      aria-hidden="true"
    >
      <path
        d="M18 2L32 10V26L18 34L4 26V10L18 2Z"
        stroke="url(#djalil_grad)"
        strokeWidth="2"
        fill="#0B101B"
      />
      <path d="M18 8L26 18L18 28L10 18L18 8Z" stroke="#3B82F6" strokeWidth="1.5" fill="none" />
      <circle cx="18" cy="18" r="3" fill="#EF4444" />
      <defs>
        <linearGradient id="djalil_grad" x1="4" y1="2" x2="32" y2="34" gradientUnits="userSpaceOnUse">
          <stop stopColor="#3B82F6" />
          <stop offset="1" stopColor="#EF4444" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  const {
    user,
    lang,
    setLang,
    activePage,
    setActivePage,
    handleSignOut,
    refreshAllData,
    dataLoading,
    globalError,
    setGlobalError,
    profile,
  } = usePlatform();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSelectPage = (page: NavPage) => {
    setActivePage(page);
    setMobileMenuOpen(false);
  };

  const glowClass = profile?.glowEnabled !== false
    ? 'shadow-[0_0_24px_-6px_rgba(37,99,235,0.45)]'
    : '';

  return (
    <div className="relative z-10 min-h-dvh flex bg-transparent text-[#F3F6FC]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[260px] lg:shrink-0 lg:flex-col border-e border-white/[0.08] bg-[#080B12]/90 backdrop-blur-md">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-white/[0.08]">
          <DjalilEmblem size={30} />
          <span className="font-display text-lg font-bold tracking-tight whitespace-nowrap text-white">
            {t(lang, 'brandName')}
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary Navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectPage(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all duration-150 whitespace-nowrap ${
                  active
                    ? `bg-gradient-to-r from-blue-600/20 to-red-600/10 text-white border border-blue-500/35 ${glowClass}`
                    : 'text-slate-400 hover:text-white hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-500'}`} />
                <span className="truncate">{t(lang, `nav_${item.id}`)}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span className="truncate">{user?.email}</span>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-300 hover:text-red-300 bg-white/[0.03] hover:bg-red-500/10 border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            <span>{t(lang, 'signOut')}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-[#080B12] border-e border-white/[0.1] flex flex-col h-full">
            <div className="h-14 px-4 flex items-center justify-between border-b border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <DjalilEmblem size={26} />
                <span className="font-display font-bold text-base text-white">{t(lang, 'brandName')}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-white"
                aria-label="Close menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectPage(item.id)}
                    className={`w-full flex items-center gap-3 px-3.5 py-3 min-h-[44px] rounded-lg text-sm font-medium transition-colors ${
                      active
                        ? 'bg-blue-600/20 text-white border border-blue-500/35'
                        : 'text-slate-400 hover:text-white hover:bg-white/[0.04]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-500'}`} />
                    <span className="truncate">{t(lang, `nav_${item.id}`)}</span>
                  </button>
                );
              })}
            </nav>
            <div className="p-4 border-t border-white/[0.08]">
              <button
                type="button"
                onClick={() => void handleSignOut()}
                className="w-full min-h-[44px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-red-300 bg-red-500/10 border border-red-500/20 rounded-lg"
              >
                <LogOut className="w-4 h-4" />
                <span>{t(lang, 'signOut')}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: 3 compact zones, single row, mobile <= 15% */}
        <header className="sticky top-0 z-30 h-14 lg:h-16 px-4 lg:px-8 flex items-center justify-between gap-4 border-b border-white/[0.08] bg-[#070A10]/85 backdrop-blur-md">
          {/* Zone 1: Menu toggle (mobile) + Page Context */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden min-w-[44px] min-h-[44px] -ms-2 flex items-center justify-center text-slate-300 hover:text-white"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="lg:hidden flex items-center gap-2">
              <DjalilEmblem size={22} />
            </div>
            <h1 className="text-sm lg:text-base font-semibold text-white truncate">
              {t(lang, `nav_${activePage}`)}
            </h1>
          </div>

          {/* Zone 2: Compact Language Selector */}
          <div className="hidden sm:flex items-center gap-1 p-1 bg-[#0D111A] border border-white/[0.08] rounded-lg">
            {(['ar', 'fr', 'en'] as Language[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => void setLang(code)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  lang === code
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {code === 'ar' ? 'العربية' : code === 'fr' ? 'FR' : 'EN'}
              </button>
            ))}
          </div>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void refreshAllData()}
              disabled={dataLoading}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {dataLoading ? (
                <Activity className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{t(lang, 'refresh')}</span>
            </button>
          </div>
        </header>

        {/* Global Error Banner */}
        {globalError && (
          <div className="mx-4 lg:mx-8 mt-4 p-3.5 bg-red-950/50 border border-red-500/40 rounded-lg flex items-center justify-between gap-4 text-sm text-red-200">
            <span className="break-words">{globalError}</span>
            <button
              type="button"
              onClick={() => setGlobalError(null)}
              className="p-1 text-red-300 hover:text-white shrink-0"
              aria-label="Dismiss error"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Viewport Canvas */}
        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
