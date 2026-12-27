import { useMemo } from 'react';
import { Download, Printer } from 'lucide-react';
import type {
  BillEntry,
  BusinessProfile,
  CashPaymentEntry,
  CoalTrade,
  TradeParty,
} from '../types/hisaab';
import {
  computeBillCashMap,
  computeDashboardTotals,
  computeInvoiceNameGroups,
  computeSOPnL,
  getBillCashToGiveAmount,
  getBillCommissionAmount,
} from '../lib/coalCalc';
import { downloadCSV, formatINRFixed, formatMT, todayISO } from '../lib/format';

interface CoalReportsViewProps {
  profile: BusinessProfile;
  parties: TradeParty[];
  trades: CoalTrade[];
  billEntries: BillEntry[];
  cashEntries: CashPaymentEntry[];
}

export function CoalReportsView({
  profile,
  parties,
  trades,
  billEntries,
  cashEntries,
}: CoalReportsViewProps) {
  const totals = useMemo(
    () => computeDashboardTotals(parties, trades, cashEntries),
    [parties, trades, cashEntries]
  );
  const soRows = useMemo(() => computeSOPnL(trades, cashEntries), [trades, cashEntries]);
  const invGroups = useMemo(
    () => computeInvoiceNameGroups(billEntries, cashEntries),
    [billEntries, cashEntries]
  );
  const billCashMap = useMemo(
    () => computeBillCashMap(billEntries, cashEntries),
    [billEntries, cashEntries]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Reports & Backup
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Full CSV downloads and printable summary for {profile.businessName || 'MAA TARA TRADER'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
        >
          <Printer className="w-3.5 h-3.5" />
          Print Summary PDF
        </button>
      </div>

      {/* Download Buttons Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 no-print">
        <button
          type="button"
          onClick={() =>
            downloadCSV(
              `maa-tara-trades-${todayISO()}.csv`,
              ['Date', 'Type', 'Slip No', 'Party', 'SO No', 'Colliery', 'Truck', 'Qty MT', 'Rate', 'Taxable', 'GST', 'TCS', 'Total'],
              trades.map((t) => [t.date, t.tradeType, t.slipNo, t.partyName, t.soNumber || '', t.colliery || '', t.truckNo || '', t.quantityMT, t.ratePerMT, t.taxableAmount, t.gstAmount, t.tcsAmount, t.totalAmount])
            )
          }
          className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-left hover:border-emerald-400 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 text-emerald-700 mb-2" />
          <div className="text-sm font-semibold">Trades CSV</div>
          <div className="text-xs text-slate-500">{trades.length} rows</div>
        </button>
        <button
          type="button"
          onClick={() =>
            downloadCSV(
              `maa-tara-bills-${todayISO()}.csv`,
              ['Date', 'Tax Inv No', 'Invoice Name', 'Qty MT', 'Invoice Total Value', 'Received (Inv)', 'Inv Baki', 'Basic Value', 'Commission%', 'Commission Amt', 'TCS%', 'TCS Amt', 'Cash Dena (Inv - Comm - TCS)', 'Paid (Cash)', 'Cash Dena Baki'],
              billEntries.map((b) => {
                const commRate = b.commissionRate || 0;
                const commAmt = getBillCommissionAmount(b);
                const cashDena = getBillCashToGiveAmount(b);
                const adj = billCashMap.get(b.id) || { received: 0, invBalance: b.grandTotal, paid: 0, cashBalance: cashDena };
                return [b.date, b.taxInvoiceNo, b.invoiceName, b.quantityMT, b.grandTotal, adj.received, adj.invBalance, b.taxableAmount, commRate, commAmt, b.tcsRate, b.tcsAmount, cashDena, adj.paid, adj.cashBalance];
              })
            )
          }
          className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-left hover:border-emerald-400 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 text-emerald-700 mb-2" />
          <div className="text-sm font-semibold">Bill Entries CSV</div>
          <div className="text-xs text-slate-500">{billEntries.length} rows</div>
        </button>
        <button
          type="button"
          onClick={() =>
            downloadCSV(
              `maa-tara-cash-${todayISO()}.csv`,
              ['Date', 'Type', 'Party', 'Category', 'Mode', 'SO No', 'Invoice Ref', 'Amount', 'Note'],
              cashEntries.map((c) => [c.date, c.entryType, c.partyName || '', c.category, c.mode, c.soNumber || '', c.invoiceRef || '', c.amount, c.note || ''])
            )
          }
          className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-left hover:border-emerald-400 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 text-emerald-700 mb-2" />
          <div className="text-sm font-semibold">Cash / Payments CSV</div>
          <div className="text-xs text-slate-500">{cashEntries.length} rows</div>
        </button>
        <button
          type="button"
          onClick={() =>
            downloadCSV(
              `maa-tara-so-pnl-${todayISO()}.csv`,
              ['SO No', 'Colliery', 'Buy MT', 'Sale MT', 'Balance MT', 'Sale Total', 'Sold Cost', 'Expenses', 'Net P&L'],
              soRows.map((r) => [r.soNumber, r.colliery, r.buyMT, r.saleMT, r.balanceMT, r.saleTotal, r.soldCost, r.expenses, r.netPnL])
            )
          }
          className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-left hover:border-emerald-400 transition-colors cursor-pointer"
        >
          <Download className="w-4 h-4 text-emerald-700 mb-2" />
          <div className="text-sm font-semibold">S.O. P&L CSV</div>
          <div className="text-xs text-slate-500">{soRows.length} orders</div>
        </button>
      </div>

      {/* Printable Executive Summary */}
      <div className="print-sheet p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
        <div className="flex justify-between items-start border-b border-slate-200 dark:border-slate-800 pb-4">
          <div>
            <h2 className="font-display text-lg font-bold uppercase">{profile.businessName || 'MAA TARA TRADER'}</h2>
            <p className="text-xs text-slate-500">{profile.tagline || 'Coal Trading & Depot Accounting'}</p>
          </div>
          <div className="text-right text-xs text-slate-500">Report Date: {todayISO()}</div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <div className="text-slate-500">Closing Coal Stock</div>
            <div className="font-mono text-base font-bold mt-0.5">{formatMT(totals.closingStockMT)}</div>
          </div>
          <div>
            <div className="text-slate-500">Total Sales Revenue</div>
            <div className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatINRFixed(totals.salesRevenue)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Total Purchases</div>
            <div className="font-mono text-base font-bold mt-0.5">{formatINRFixed(totals.purchaseTotal)}</div>
          </div>
          <div>
            <div className="text-slate-500">Lena hai (Buyers)</div>
            <div className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
              {formatINRFixed(totals.lenaHai)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Dena hai (Suppliers)</div>
            <div className="font-mono text-base font-bold text-rose-600 dark:text-rose-400 mt-0.5">
              {formatINRFixed(totals.denaHai)}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Net GST (Output - Input)</div>
            <div className="font-mono text-base font-bold text-amber-700 dark:text-amber-400 mt-0.5">
              {formatINRFixed(Math.abs(totals.netGst))} {totals.netGst >= 0 ? 'Payable' : 'Credit'}
            </div>
          </div>
        </div>

        {invGroups.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
              Summary by Invoice Name
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                  <tr>
                    <th className="text-left py-2 pr-2">Invoice Name</th>
                    <th className="text-right py-2 px-2">Bills</th>
                    <th className="text-right py-2 px-2">Total Inv.</th>
                    <th className="text-right py-2 px-2">Received</th>
                    <th className="text-right py-2 px-2">Inv. Baki</th>
                    <th className="text-right py-2 px-2">Cash dena</th>
                    <th className="text-right py-2 px-2">Paid</th>
                    <th className="text-right py-2 pl-2">Cash Baki</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {invGroups.map((g) => (
                    <tr key={g.invoiceName}>
                      <td className="py-2 pr-2 font-medium">{g.invoiceName}</td>
                      <td className="py-2 px-2 text-right font-mono">{g.billCount}</td>
                      <td className="py-2 px-2 text-right font-mono font-semibold">{formatINRFixed(g.grandTotal)}</td>
                      <td className="py-2 px-2 text-right font-mono text-emerald-700 dark:text-emerald-400">{formatINRFixed(g.receivedTotal)}</td>
                      <td className={`py-2 px-2 text-right font-mono font-semibold ${g.invBalanceTotal > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>{formatINRFixed(g.invBalanceTotal)}</td>
                      <td className="py-2 px-2 text-right font-mono font-semibold">{formatINRFixed(g.cashToGiveTotal)}</td>
                      <td className="py-2 px-2 text-right font-mono">{formatINRFixed(g.paidTotal)}</td>
                      <td className={`py-2 pl-2 text-right font-mono font-semibold ${g.cashBalanceTotal < 0 ? 'text-rose-600 dark:text-rose-400' : g.cashBalanceTotal > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'}`}>{formatINRFixed(g.cashBalanceTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
