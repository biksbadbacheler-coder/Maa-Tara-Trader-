import { useMemo } from 'react';
import { Download } from 'lucide-react';
import type { CashPaymentEntry, CoalTrade } from '../types/hisaab';
import { computeSOPnL } from '../lib/coalCalc';
import { downloadCSV, formatINRFixed, formatMT } from '../lib/format';

interface SOPnLViewProps {
  trades: CoalTrade[];
  cashEntries: CashPaymentEntry[];
}

export function SOPnLView({ trades, cashEntries }: SOPnLViewProps) {
  const rows = useMemo(() => computeSOPnL(trades, cashEntries), [trades, cashEntries]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => ({
        saleTotal: acc.saleTotal + r.saleTotal,
        soldCost: acc.soldCost + r.soldCost,
        expenses: acc.expenses + r.expenses,
        netPnL: acc.netPnL + r.netPnL,
      }),
      { saleTotal: 0, soldCost: 0, expenses: 0, netPnL: 0 }
    );
  }, [rows]);

  const handleExport = () => {
    downloadCSV(
      'maa-tara-trader-so-pnl.csv',
      ['SO Number', 'Colliery', 'Buy MT', 'Sale MT', 'Balance MT', 'Avg Buy/MT', 'Avg Sale/MT', 'Sale Taxable', 'Sold Cost', 'Expenses', 'Net P&L'],
      rows.map((r) => [
        r.soNumber,
        r.colliery,
        r.buyMT,
        r.saleMT,
        r.balanceMT,
        Math.round(r.avgBuyRate * 100) / 100,
        Math.round(r.avgSaleRate * 100) / 100,
        r.saleTotal,
        Math.round(r.soldCost * 100) / 100,
        r.expenses,
        Math.round(r.netPnL * 100) / 100,
      ])
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            S.O. Profit & Loss
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Per Sales Order margin on sold MT minus tagged depot expenses
          </p>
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

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Taxable Sales</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-bold">{formatINRFixed(totals.saleTotal)}</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Cost of Sold MT</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-bold">{formatINRFixed(totals.soldCost)}</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">SO Expenses</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-bold text-rose-600 dark:text-rose-400">
            {formatINRFixed(totals.expenses)}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Net S.O. Profit</div>
          <div
            className={`mt-1 font-mono tabular-nums text-lg font-bold ${
              totals.netPnL >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {totals.netPnL < 0 ? '-' : ''}
            {formatINRFixed(Math.abs(totals.netPnL))}
          </div>
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left font-medium px-4 py-3">SO / Colliery</th>
                <th className="text-right font-medium px-3 py-3 whitespace-nowrap">Buy / Sale (MT)</th>
                <th className="text-right font-medium px-3 py-3 whitespace-nowrap">Avg Buy</th>
                <th className="text-right font-medium px-3 py-3 whitespace-nowrap">Avg Sale</th>
                <th className="text-right font-medium px-3 py-3 whitespace-nowrap">Expenses</th>
                <th className="text-right font-medium px-4 py-3 whitespace-nowrap">Net P&L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-500">
                    No Sales Order profit/loss data yet.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.soNumber} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3">
                      <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {r.soNumber}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {r.colliery} · Bal {formatMT(r.balanceMT)}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                      {r.buyMT.toFixed(2)} / {r.saleMT.toFixed(2)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                      {r.avgBuyRate > 0 ? formatINRFixed(r.avgBuyRate) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs whitespace-nowrap">
                      {r.avgSaleRate > 0 ? formatINRFixed(r.avgSaleRate) : '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-xs text-rose-600 dark:text-rose-400 whitespace-nowrap">
                      {r.expenses > 0 ? formatINRFixed(r.expenses) : '—'}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        r.netPnL >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {r.netPnL < 0 ? '-' : ''}
                      {formatINRFixed(Math.abs(r.netPnL))}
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
