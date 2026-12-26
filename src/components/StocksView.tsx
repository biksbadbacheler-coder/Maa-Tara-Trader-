import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import type { CoalTrade } from '../types/hisaab';
import { computeDashboardTotals, computeStockSummary } from '../lib/coalCalc';
import { downloadCSV, formatINRFixed, formatMT, formatMTNum } from '../lib/format';

interface StocksViewProps {
  trades: CoalTrade[];
}

export function StocksView({ trades }: StocksViewProps) {
  const [groupBy, setGroupBy] = useState<'so' | 'colliery'>('so');

  const rows = useMemo(() => computeStockSummary(trades, groupBy), [trades, groupBy]);
  const totals = useMemo(() => computeDashboardTotals([], trades, []), [trades]);

  const handleExport = () => {
    downloadCSV(
      `maa-tara-trader-stock-by-${groupBy}.csv`,
      [groupBy === 'so' ? 'SO Number' : 'Colliery', 'Reference', 'Buy (MT)', 'Sale (MT)', 'Balance (MT)', 'Buy Value', 'Sale Value'],
      rows.map((r) => [r.primary, r.secondary, r.buyMT, r.saleMT, r.balanceMT, r.buyValue, r.saleValue])
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Coal Yard Stock
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live Metric Ton balance grouped by SO Number or Colliery
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-medium">
            <button
              type="button"
              onClick={() => setGroupBy('so')}
              className={`px-3 py-1.5 rounded-md cursor-pointer ${
                groupBy === 'so' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500'
              }`}
            >
              SO No.
            </button>
            <button
              type="button"
              onClick={() => setGroupBy('colliery')}
              className={`px-3 py-1.5 rounded-md cursor-pointer ${
                groupBy === 'colliery' ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500'
              }`}
            >
              Colliery
            </button>
          </div>
          {rows.length > 0 && (
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Total Inward (Buy)</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold">{formatMT(totals.buyMT)}</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Total Outward (Sale)</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold">{formatMT(totals.saleMT)}</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Closing Yard Stock</div>
          <div
            className={`mt-1 font-mono tabular-nums text-xl font-bold ${
              totals.closingStockMT < 0 ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatMT(totals.closingStockMT)}
          </div>
        </div>
      </div>

      {/* Detailed Stock Table */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left font-medium px-5 py-3">{groupBy === 'so' ? 'SO / Colliery' : 'Colliery / SO'}</th>
                <th className="text-right font-medium px-3 py-3">Buy (MT)</th>
                <th className="text-right font-medium px-3 py-3">Sale (MT)</th>
                <th className="text-right font-medium px-3 py-3">Balance</th>
                <th className="text-right font-medium px-3 py-3">Buy Value</th>
                <th className="text-right font-medium px-5 py-3">Sale Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-500">
                    No coal stock records yet. Add Purchase or Dispatch entries in Trades.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-5 py-3">
                      <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">{r.primary}</div>
                      <div className="text-[11px] text-slate-500">{r.secondary}</div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">{formatMTNum(r.buyMT)}</td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums">{formatMTNum(r.saleMT)}</td>
                    <td
                      className={`px-3 py-3 text-right font-mono tabular-nums font-semibold ${
                        r.balanceMT < 0 ? 'text-rose-600' : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {formatMT(r.balanceMT)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                      {formatINRFixed(r.buyValue)}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-xs font-medium">
                      {formatINRFixed(r.saleValue)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* GST Summary Footer */}
        <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/40 border-t border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
          <div className="flex justify-between sm:block">
            <span className="text-slate-500">Output GST (Sales): </span>
            <span className="font-mono font-medium">{formatINRFixed(totals.outputGst)}</span>
          </div>
          <div className="flex justify-between sm:block">
            <span className="text-slate-500">Input GST (Purchases): </span>
            <span className="font-mono font-medium">{formatINRFixed(totals.inputGst)}</span>
          </div>
          <div className="flex justify-between sm:text-right">
            <span className="text-slate-500">Net GST: </span>
            <span
              className={`font-mono font-semibold ${
                totals.netGst >= 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {formatINRFixed(Math.abs(totals.netGst))} {totals.netGst >= 0 ? 'Payable' : 'ITC Credit'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
