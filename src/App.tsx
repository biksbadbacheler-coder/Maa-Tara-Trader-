import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, FileText, Wallet } from 'lucide-react';
import { loadLocalState, seedCoalDemoData, subscribeStore } from './lib/db';
import type { TradeType, ViewKey } from './types/hisaab';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/AppShell';
import { HomeView } from './components/HomeView';
import { TradesView } from './components/TradesView';
import { StocksView } from './components/StocksView';
import { BillEntryView } from './components/BillEntryView';
import { SOPnLView } from './components/SOPnLView';
import { TradePartiesView } from './components/TradePartiesView';
import { CashView } from './components/CashView';
import { CoalReportsView } from './components/CoalReportsView';
import { SettingsView } from './components/SettingsView';
import { Modal } from './components/Modal';
import { OfflineIndicator } from './components/OfflineIndicator';

const LOCAL_UID = 'local';

const VALID_VIEWS: ReadonlySet<ViewKey> = new Set([
  'home',
  'trades',
  'stocks',
  'bills',
  'sopnl',
  'parties',
  'cash',
  'reports',
  'settings',
]);

function getInitialView(): ViewKey {
  try {
    const param = new URLSearchParams(window.location.search).get('view') as ViewKey | null;
    if (param && VALID_VIEWS.has(param)) return param;
  } catch {
    // ignore URL parsing errors
  }
  return 'home';
}

function AppContent() {
  const [store, setStore] = useState(() => loadLocalState());
  const [activeView, setActiveView] = useState<ViewKey>(getInitialView);
  const [quickTradeType, setQuickTradeType] = useState<TradeType | null>(null);
  const [newEntryOpen, setNewEntryOpen] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('mtt_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('mtt_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    return subscribeStore(() => {
      setStore(loadLocalState());
    });
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  const handleSeedSample = async () => {
    setSeeding(true);
    try {
      await seedCoalDemoData(LOCAL_UID, store.profile);
      showToast('Sample coal depot data loaded!');
    } finally {
      setSeeding(false);
    }
  };

  const triggerQuickTrade = (type: TradeType) => {
    setQuickTradeType(type);
    setActiveView('trades');
    setNewEntryOpen(false);
  };

  return (
    <AppShell
      profile={store.profile}
      activeView={activeView}
      onSelectView={setActiveView}
      onNewEntry={() => setNewEntryOpen(true)}
      darkMode={darkMode}
      onToggleDark={() => setDarkMode((d) => !d)}
    >
      {activeView === 'home' && (
        <HomeView
          profile={store.profile}
          parties={store.parties}
          trades={store.trades}
          cashEntries={store.cashEntries}
          darkMode={darkMode}
          seeding={seeding}
          onSeedSample={handleSeedSample}
          onNavigate={setActiveView}
          onQuickTrade={triggerQuickTrade}
        />
      )}

      {activeView === 'trades' && (
        <TradesView
          uid={LOCAL_UID}
          profile={store.profile}
          trades={store.trades}
          parties={store.parties}
          billEntries={store.billEntries}
          quickOpenType={quickTradeType}
          onClearQuickOpen={() => setQuickTradeType(null)}
          onToast={showToast}
        />
      )}

      {activeView === 'stocks' && <StocksView trades={store.trades} />}

      {activeView === 'bills' && (
        <BillEntryView
          uid={LOCAL_UID}
          profile={store.profile}
          billEntries={store.billEntries}
          trades={store.trades}
          cashEntries={store.cashEntries}
          invoiceCopies={store.invoiceCopies}
          onToast={showToast}
        />
      )}

      {activeView === 'sopnl' && (
        <SOPnLView trades={store.trades} cashEntries={store.cashEntries} />
      )}

      {activeView === 'parties' && (
        <TradePartiesView
          uid={LOCAL_UID}
          parties={store.parties}
          trades={store.trades}
          cashEntries={store.cashEntries}
          onToast={showToast}
        />
      )}

      {activeView === 'cash' && (
        <CashView
          uid={LOCAL_UID}
          entries={store.cashEntries}
          parties={store.parties}
          trades={store.trades}
          billEntries={store.billEntries}
          onToast={showToast}
        />
      )}

      {activeView === 'reports' && (
        <CoalReportsView
          profile={store.profile}
          parties={store.parties}
          trades={store.trades}
          billEntries={store.billEntries}
          cashEntries={store.cashEntries}
        />
      )}

      {activeView === 'settings' && (
        <SettingsView
          uid={LOCAL_UID}
          profile={store.profile}
          darkMode={darkMode}
          onToggleDark={() => setDarkMode((d) => !d)}
          onToast={showToast}
        />
      )}

      {/* Quick New Entry Action Sheet */}
      <Modal
        open={newEntryOpen}
        onClose={() => setNewEntryOpen(false)}
        title="New Entry"
        subtitle={store.profile.businessName || 'MAA TARA TRADER'}
        maxWidth="max-w-sm"
      >
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => triggerQuickTrade('sale')}
            className="w-full flex items-center gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 text-left cursor-pointer"
          >
            <div className="p-2 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-400">
              <ArrowUpRight className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-semibold">Outward Sale / Dispatch</div>
              <div className="text-xs text-slate-500">Tax invoice, MT qty, truck & TCS</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => triggerQuickTrade('purchase')}
            className="w-full flex items-center gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left cursor-pointer"
          >
            <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              <ArrowDownLeft className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-semibold">Inward Coal Purchase</div>
              <div className="text-xs text-slate-500">Colliery / DO weighbridge slip</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveView('bills');
              setNewEntryOpen(false);
            }}
            className="w-full flex items-center gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left cursor-pointer"
          >
            <div className="p-2 rounded-lg bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-400">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-semibold">Bill Entry (Tax Invoice Copy)</div>
              <div className="text-xs text-slate-500">PDF/Photo upload, Invoice Name & synced TCS</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveView('cash');
              setNewEntryOpen(false);
            }}
            className="w-full flex items-center gap-3 p-3.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-left cursor-pointer"
          >
            <div className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              <Wallet className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm font-semibold">Receive / Payment / Expense</div>
              <div className="text-xs text-slate-500">Separate cash & bank entry</div>
            </div>
          </button>
        </div>
      </Modal>

      {toast && (
        <div
          role="status"
          className="fixed bottom-16 lg:bottom-5 right-4 lg:right-5 z-50 px-4 py-2.5 rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 text-xs font-medium shadow-lg no-print"
        >
          {toast}
        </div>
      )}

      <OfflineIndicator />
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
