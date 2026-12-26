import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronRight,
  Settings,
  Sparkles,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  BusinessProfile,
  CashPaymentEntry,
  CoalTrade,
  TradeParty,
  TradeType,
  ViewKey,
} from '../types/hisaab';
import {
  computeDashboardTotals,
  computeMonthlyFlow,
  computeStockSummary,
} from '../lib/coalCalc';
import {
  formatCompactINR,
  formatDateShort,
  formatINRFixed,
  formatMT,
  formatMTNum,
} from '../lib/format';

interface HomeViewProps {
  profile: BusinessProfile;
  parties: TradeParty[];
  trades: CoalTrade[];
  cashEntries: CashPaymentEntry[];
  darkMode: boolean;
  seeding: boolean;
  onSeedSample: () => void;
  onNavigate: (view: ViewKey) => void;
  onQuickTrade: (type: TradeType) => void;
}

export function HomeView({
  profile,
  parties,
  trades,
  cashEntries,
  darkMode,
  seeding,
  onSeedSample,
  onNavigate,
  onQuickTrade,
}: HomeViewProps) {
  const [stockGroup, setStockGroup] = useState<'so' | 'colliery'>('so');

  const totals = useMemo(
    () => computeDashboardTotals(parties, trades, cashEntries),
    [parties, trades, cashEntries]
  );

  const monthlyFlow = useMemo(
    () => computeMonthlyFlow(trades, cashEntries),
    [trades, cashEntries]
  );

  const stockRows = useMemo(
    () => computeStockSummary(trades, stockGroup).slice(0, 5),
    [trades, stockGroup]
  );

  const recentTrades = useMemo(
    () => [...trades].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6),
    [trades]
  );

  const hasMonthlyData = monthlyFlow.some((m) => m.sales > 0 || m.purchases > 0);
  const axisColor = darkMode ? '#94a3b8' : '#64748b';
  const gridColor = darkMode ? '#1e293b' : '#f1f5f9';

  return (
    <div className="space-y-4">
      {/* Business Header matching screenshot: MAA TARA TRADER + Coal Trading & Depot Accounting + Settings */}
      <div className="flex items-start justify-between gap-4 pt-1 pb-1">
        <div className="min-w-0">
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 uppercase">
            {profile.businessName || 'MAA TARA TRADER'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {profile.tagline || 'Coal Trading & Depot Accounting'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Settings className="w-3.5 h-3.5" />
          Settings
        </button>
      </div>

      {/* Optional Demo Seed Banner when empty */}
      {!profile.sampleSeeded && trades.length === 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-amber-700/60">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Sample coal depot data load karein?
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                SO 3250012345 (Jhanjra MIC), ECL purchase, Raj dispatch aur Bill Entry ek click me dekhein.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSeedSample}
            disabled={seeding}
            className="px-3.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {seeding ? 'Loading...' : 'Load Sample'}
          </button>
        </div>
      )}

      {/* 2x2 KPI Cards Grid matching screenshot */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('stocks')}
          className="text-left p-4 sm:p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">Closing Coal Stock</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-50">
            {formatMT(totals.closingStockMT)}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
            In {formatMT(totals.buyMT)} · Out {formatMT(totals.saleMT)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('trades')}
          className="text-left p-4 sm:p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">Total Sales Revenue</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-xl sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatCompactINR(totals.salesRevenue)}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 truncate">
            {formatINRFixed(totals.salesRevenue)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('parties')}
          className="text-left p-4 sm:p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">Lena hai (Buyers)</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-xl sm:text-2xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatCompactINR(totals.lenaHai)}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-emerald-700/80 dark:text-emerald-400/80 truncate">
            To collect · Tap for details
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('parties')}
          className="text-left p-4 sm:p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">Dena hai (Suppliers)</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          </div>
          <div className="mt-2 font-mono tabular-nums text-xl sm:text-2xl font-bold text-rose-600 dark:text-rose-400">
            {formatCompactINR(totals.denaHai)}
          </div>
          <div className="mt-1 text-[11px] sm:text-xs text-rose-600/80 dark:text-rose-400/80 truncate">
            Due to pay · Tap for details
          </div>
        </button>
      </div>

      {/* Monthly Coal Trade Flow Chart Card */}
      <div className="p-4 sm:p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
              Monthly Coal Trade Flow
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sales vs Purchases & Depot Expenses
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400 shrink-0">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-700 inline-block" />
              Sales
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-slate-700 dark:bg-slate-400 inline-block" />
              Purchases
            </span>
          </div>
        </div>

        {hasMonthlyData ? (
          <div className="h-[180px] sm:h-[210px]">
            <ResponsiveContainer width="100%" height={190}>
              <BarChart data={monthlyFlow} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: axisColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v === 0 ? '0' : `${Math.round(v / 100000)}L`)}
                />
                <Tooltip
                  formatter={(val: unknown, name: unknown) => [
                    formatCompactINR(Number(val) || 0),
                    name === 'sales' ? 'Sales' : 'Purchases & Expenses',
                  ]}
                  contentStyle={{
                    backgroundColor: darkMode ? '#0f172a' : '#ffffff',
                    borderColor: darkMode ? '#334155' : '#e2e8f0',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="sales" fill="#047857" radius={[3, 3, 0, 0]} maxBarSize={26} />
                <Bar
                  dataKey="purchases"
                  fill={darkMode ? '#94a3b8' : '#334155'}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={26}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="h-[92px] flex items-center justify-center text-xs text-slate-400">
            Add your first coal purchase or dispatch to visualize monthly flow.
          </div>
        )}
      </div>

      {/* Stock by SO Number Card matching screenshot */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-4 sm:px-5 pt-4 pb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
              {stockGroup === 'so' ? 'Stock by SO Number' : 'Stock by Colliery'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Live yard balance in Metric Tons
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setStockGroup('so')}
                className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  stockGroup === 'so'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                SO No.
              </button>
              <button
                type="button"
                onClick={() => setStockGroup('colliery')}
                className={`px-2.5 py-1 rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  stockGroup === 'colliery'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                Colliery
              </button>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('stocks')}
              className="text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:underline whitespace-nowrap cursor-pointer"
            >
              Full
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="border-y border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
              <tr>
                <th className="text-left font-medium px-4 sm:px-5 py-2">SO / Colliery</th>
                <th className="text-right font-medium px-3 py-2 whitespace-nowrap">Buy (MT)</th>
                <th className="text-right font-medium px-3 py-2 whitespace-nowrap">Sale (MT)</th>
                <th className="text-right font-medium px-4 sm:px-5 py-2 whitespace-nowrap">Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {stockRows.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-6 text-center text-xs text-slate-400">
                    No coal stock recorded yet.
                  </td>
                </tr>
              ) : (
                stockRows.map((row) => (
                  <tr key={row.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 sm:px-5 py-3">
                      <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {row.primary}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[180px]">
                        {row.secondary}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatMTNum(row.buyMT)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatMTNum(row.saleMT)}
                    </td>
                    <td
                      className={`px-4 sm:px-5 py-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        row.balanceMT < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {formatMT(row.balanceMT)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Net GST Footer Strip */}
        <div className="px-4 sm:px-5 py-3 bg-slate-50/70 dark:bg-slate-800/40 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
          <span className="text-slate-500 dark:text-slate-400 font-medium">
            Net GST (Output - Input)
          </span>
          <span
            className={`font-mono tabular-nums font-semibold ${
              totals.netGst >= 0
                ? 'text-amber-700 dark:text-amber-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatINRFixed(Math.abs(totals.netGst))}{' '}
            {totals.netGst >= 0 ? 'Payable' : 'ITC Credit'}
          </span>
        </div>
      </div>

      {/* Recent Weighbridge Activity Card matching screenshot */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800">
          <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-slate-100">
            Recent Weighbridge Activity
          </h2>
          <div className="flex items-center gap-3 text-xs font-medium shrink-0">
            <button
              type="button"
              onClick={() => onQuickTrade('purchase')}
              className="inline-flex items-center gap-0.5 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 whitespace-nowrap cursor-pointer"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              Purchase
            </button>
            <button
              type="button"
              onClick={() => onQuickTrade('sale')}
              className="inline-flex items-center gap-0.5 text-emerald-700 hover:text-emerald-800 dark:text-emerald-400 whitespace-nowrap cursor-pointer"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              Dispatch
            </button>
            <button
              type="button"
              onClick={() => onNavigate('trades')}
              className="text-slate-900 dark:text-slate-100 hover:underline whitespace-nowrap cursor-pointer"
            >
              View All
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-slate-50/70 dark:bg-slate-800/40 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
              <tr>
                <th className="text-left font-medium px-4 sm:px-5 py-2 whitespace-nowrap">Date / Slip</th>
                <th className="text-left font-medium px-3 py-2 whitespace-nowrap">Type</th>
                <th className="text-left font-medium px-3 py-2 whitespace-nowrap">Party</th>
                <th className="text-left font-medium px-4 sm:px-5 py-2 whitespace-nowrap">SO / Colliery / Truck</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentTrades.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-5 py-8 text-center text-xs text-slate-400">
                    No weighbridge entries yet. Tap Purchase or Dispatch to add one.
                  </td>
                </tr>
              ) : (
                recentTrades.map((tr) => (
                  <tr
                    key={tr.id}
                    onClick={() => onNavigate('trades')}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                  >
                    <td className="px-4 sm:px-5 py-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {formatDateShort(tr.date)}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                        {tr.slipNo}
                      </div>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap text-xs font-medium">
                      <span
                        className={
                          tr.tradeType === 'sale'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }
                      >
                        {tr.tradeType === 'sale' ? 'Outward Sale' : 'Inward Purchase'}
                      </span>
                    </td>
                    <td className="px-3 py-3 text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {tr.partyName}
                    </td>
                    <td className="px-4 sm:px-5 py-3 text-[11px] sm:text-xs font-mono text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {[tr.soNumber, tr.colliery, tr.truckNo].filter(Boolean).join(' · ') || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
