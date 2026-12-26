import { useState } from 'react';
import {
  BarChart3,
  FileText,
  Layers,
  LayoutGrid,
  Moon,
  Plus,
  Settings,
  Sun,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';
import type { BusinessProfile, ViewKey } from '../types/hisaab';
import { PWAInstallButton } from './PWAInstallButton';

const EMBLEM_IMG = '/src/assets/images/maa_tara_emblem_1798276940937.jpg';

interface AppShellProps {
  profile: BusinessProfile;
  activeView: ViewKey;
  onSelectView: (view: ViewKey) => void;
  onNewEntry: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { key: ViewKey; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { key: 'home', label: 'Home', icon: LayoutGrid },
  { key: 'trades', label: 'Trades', icon: Truck },
  { key: 'stocks', label: 'Stocks', icon: Layers },
  { key: 'bills', label: 'Bills', icon: FileText },
  { key: 'sopnl', label: 'S.O. P&L', icon: TrendingUp },
  { key: 'parties', label: 'Parties', icon: Users },
  { key: 'cash', label: 'Cash', icon: Wallet },
  { key: 'reports', label: 'Reports', icon: BarChart3 },
];

export function AppShell({
  profile,
  activeView,
  onSelectView,
  onNewEntry,
  darkMode,
  onToggleDark,
  children,
}: AppShellProps) {
  const [emblemFailed, setEmblemFailed] = useState(false);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 no-print">
        <div className="flex items-center gap-3 px-4 h-14 border-b border-slate-200 dark:border-slate-800 shrink-0">
          {!emblemFailed ? (
            <img
              src={EMBLEM_IMG}
              alt="MAA TARA TRADER"
              referrerPolicy="no-referrer"
              onError={() => setEmblemFailed(true)}
              className="w-8 h-8 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center font-display font-bold text-xs shrink-0">
              MT
            </div>
          )}
          <div className="min-w-0">
            <div className="font-display font-semibold text-sm tracking-tight text-slate-900 dark:text-slate-100 truncate">
              {profile.businessName || 'MAA TARA TRADER'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Coal Trading
            </div>
          </div>
        </div>

        <nav className="flex-1 px-2.5 py-3 space-y-0.5 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
            const active = activeView === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectView(key)}
                className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => onSelectView('settings')}
            className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeView === 'settings'
                ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
            }`}
          >
            <Settings className="w-4 h-4 shrink-0" />
            <span>Settings</span>
          </button>
        </nav>

        <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0 space-y-2">
          <PWAInstallButton variant="sidebar" />
          <button
            type="button"
            onClick={onToggleDark}
            className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            <span>{darkMode ? 'Dark Theme' : 'Light Theme'}</span>
            {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Top Bar matching screenshot: "Hisaab" left, emerald "New Entry" right */}
        <header className="sticky top-0 z-30 h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 flex items-center justify-between gap-4 no-print">
          <button
            type="button"
            onClick={() => onSelectView('home')}
            className="font-display font-semibold text-lg tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Hisaab
          </button>
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={onNewEntry}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs sm:text-sm font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 hidden sm:inline" />
              New Entry
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 py-5 pb-20 lg:pb-8 max-w-5xl w-full mx-auto">
          {children}
        </main>

        {/* Bottom Navigation Bar matching screenshot 8 tabs */}
        <nav
          aria-label="Bottom navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 no-print"
        >
          <div className="grid grid-cols-8 h-14">
            {NAV_ITEMS.map(({ key, label, icon: Icon }) => {
              const active = activeView === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => onSelectView(key)}
                  className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer px-0.5 ${
                    active
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate max-w-full leading-none">{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </div>
    </div>
  );
}
