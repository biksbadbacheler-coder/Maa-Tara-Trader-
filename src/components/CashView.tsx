import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Edit2,
  Receipt,
  Trash2,
} from 'lucide-react';
import type {
  BillEntry,
  CashEntryType,
  CashPaymentEntry,
  CoalTrade,
  PaymentMode,
  TradeParty,
} from '../types/hisaab';
import { computeBillCashMap, getBillCashToGiveAmount } from '../lib/coalCalc';
import { deleteCashEntry, saveCashEntry } from '../lib/db';
import { downloadCSV, formatDateShort, formatINRFixed, todayISO } from '../lib/format';
import { Modal } from './Modal';

interface CashViewProps {
  uid: string;
  entries: CashPaymentEntry[];
  parties: TradeParty[];
  trades: CoalTrade[];
  billEntries: BillEntry[];
  onToast: (msg: string) => void;
}

const EXPENSE_CATS = ['Loading / Labour', 'Weighbridge Fee', 'Truck Freight', 'Depot Rent', 'Staff Salary', 'Other Expense'];

export function CashView({ uid, entries, parties, trades, billEntries, onToast }: CashViewProps) {
  const [filterType, setFilterType] = useState<'all' | CashEntryType>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CashPaymentEntry | null>(null);
  const [entryType, setEntryType] = useState<CashEntryType>('receive');
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState('');
  const [mode, setMode] = useState<PaymentMode>('rtgs');
  const [partyId, setPartyId] = useState('');
  const [partyName, setPartyName] = useState('');
  const [category, setCategory] = useState('Buyer Receipt');
  const [soNumber, setSoNumber] = useState('');
  const [invoiceRef, setInvoiceRef] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const knownSOs = useMemo(
    () => Array.from(new Set(trades.map((t) => t.soNumber).filter(Boolean) as string[])),
    [trades]
  );

  const invoiceNames = useMemo(
    () => Array.from(new Set(billEntries.map((b) => b.invoiceName).filter(Boolean))).sort(),
    [billEntries]
  );

  const billCashMap = useMemo(
    () => computeBillCashMap(billEntries, entries),
    [billEntries, entries]
  );

  const matchedBill = useMemo(() => {
    const key = invoiceRef.trim().toLowerCase();
    if (!key) return null;
    return billEntries.find((b) => b.taxInvoiceNo.trim().toLowerCase() === key) || null;
  }, [billEntries, invoiceRef]);

  const filtered = useMemo(
    () =>
      entries
        .filter((e) => filterType === 'all' || e.entryType === filterType)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [entries, filterType]
  );

  const summary = useMemo(() => {
    let receive = 0;
    let payment = 0;
    let expense = 0;
    for (const e of entries) {
      if (e.entryType === 'receive') receive += e.amount;
      else if (e.entryType === 'payment') payment += e.amount;
      else expense += e.amount;
    }
    return { receive, payment, expense, net: receive - payment - expense };
  }, [entries]);

  const openModal = (type: CashEntryType, existing?: CashPaymentEntry) => {
    if (existing) {
      setEditing(existing);
      setEntryType(existing.entryType);
      setDate(existing.date);
      setAmount(String(existing.amount));
      setMode(existing.mode);
      setPartyId(existing.partyId || '');
      setPartyName(existing.partyName || '');
      setCategory(existing.category);
      setSoNumber(existing.soNumber || '');
      setInvoiceRef(existing.invoiceRef || '');
      setNote(existing.note || '');
    } else {
      setEditing(null);
      setEntryType(type);
      setDate(todayISO());
      setAmount('');
      setMode('rtgs');
      setPartyId('');
      setPartyName('');
      setCategory(
        type === 'receive' ? 'Buyer Receipt' : type === 'payment' ? 'Supplier Payment' : EXPENSE_CATS[0]
      );
      setSoNumber('');
      setInvoiceRef('');
      setNote('');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((Number(amount) || 0) <= 0) return;
    setSaving(true);
    try {
      await saveCashEntry(
        uid,
        {
          entryType,
          date,
          amount: Number(amount) || 0,
          mode,
          partyId,
          partyName,
          category,
          soNumber,
          invoiceRef,
          note,
        },
        editing?.id
      );
      setModalOpen(false);
      onToast(editing ? 'Entry updated' : 'Cash entry saved');
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    downloadCSV(
      'maa-tara-trader-cash.csv',
      ['Date', 'Type', 'Party', 'Category', 'Mode', 'SO No', 'Invoice Ref', 'Amount', 'Note'],
      filtered.map((e) => [
        e.date,
        e.entryType,
        e.partyName || '',
        e.category,
        e.mode,
        e.soNumber || '',
        e.invoiceRef || '',
        e.amount,
        e.note || '',
      ])
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Cash, Payments & Expenses
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Separate from Bill Entry: record buyer receipts, supplier payments & depot expenses here.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openModal('receive')}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            Receive
          </button>
          <button
            type="button"
            onClick={() => openModal('payment')}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 whitespace-nowrap cursor-pointer"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            Payment
          </button>
          <button
            type="button"
            onClick={() => openModal('expense')}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-400 bg-white dark:bg-slate-900 whitespace-nowrap cursor-pointer"
          >
            <Receipt className="w-3.5 h-3.5" />
            Expense
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Received (Buyers)</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400">
            {formatINRFixed(summary.receive)}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Paid (Suppliers)</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-slate-100">
            {formatINRFixed(summary.payment)}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Depot Expenses</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-bold text-rose-600 dark:text-rose-400">
            {formatINRFixed(summary.expense)}
          </div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Net Cash Position</div>
          <div className="mt-1 font-mono tabular-nums text-lg font-bold">
            {summary.net < 0 ? '-' : ''}
            {formatINRFixed(Math.abs(summary.net))}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-medium">
          {(
            [
              ['all', 'All'],
              ['receive', 'Receive'],
              ['payment', 'Payment'],
              ['expense', 'Expenses'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setFilterType(k)}
              className={`px-3 py-1 rounded-md cursor-pointer ${
                filterType === k ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
        {filtered.length > 0 && (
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

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Date</th>
                <th className="text-left font-medium px-3 py-2.5">Type</th>
                <th className="text-left font-medium px-3 py-2.5">Party / Details</th>
                <th className="text-left font-medium px-3 py-2.5">Mode / Ref</th>
                <th className="text-right font-medium px-4 py-2.5">Amount</th>
                <th className="text-right font-medium px-3 py-2.5 w-16"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-slate-500">
                    No cash, payment, or expense entries recorded yet.
                  </td>
                </tr>
              ) : (
                filtered.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-mono text-xs whitespace-nowrap">{formatDateShort(e.date)}</td>
                    <td className="px-3 py-3 text-xs font-medium capitalize whitespace-nowrap">
                      <span
                        className={
                          e.entryType === 'receive'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : e.entryType === 'expense'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-700 dark:text-slate-300'
                        }
                      >
                        {e.entryType}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="font-medium text-slate-900 dark:text-slate-100">
                        {e.partyName || e.category}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {e.category}
                        {e.note ? ` · ${e.note}` : ''}
                      </div>
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {e.mode.toUpperCase()}
                      {e.invoiceRef ? ` · ${e.invoiceRef}` : ''}
                      {e.soNumber ? ` · SO ${e.soNumber}` : ''}
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap ${
                        e.entryType === 'receive'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {e.entryType === 'receive' ? '+' : '-'}
                      {formatINRFixed(e.amount)}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openModal(e.entryType, e)}
                        aria-label="Edit cash entry"
                        className="p-1.5 text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteCashEntry(uid, e.id);
                          onToast('Entry deleted');
                        }}
                        aria-label="Delete cash entry"
                        className="p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? 'Edit Cash / Payment Entry'
            : entryType === 'receive'
            ? 'Receive Payment (Buyer)'
            : entryType === 'payment'
            ? 'Send Payment (Supplier)'
            : 'Depot / SO Expense'
        }
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-medium">
            {(['receive', 'payment', 'expense'] as const).map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => {
                  setEntryType(tp);
                  if (!editing) {
                    setCategory(
                      tp === 'receive' ? 'Buyer Receipt' : tp === 'payment' ? 'Supplier Payment' : EXPENSE_CATS[0]
                    );
                  }
                }}
                className={`py-2 rounded-md capitalize cursor-pointer ${
                  entryType === tp
                    ? tp === 'receive'
                      ? 'bg-emerald-700 text-white'
                      : 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {tp}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Amount (₹) *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Date *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Payment Mode</label>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as PaymentMode)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="rtgs">RTGS / NEFT</option>
                <option value="bank">Bank Transfer</option>
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="cheque">Cheque</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              {entryType === 'expense' ? (
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {EXPENSE_CATS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  maxLength={60}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              )}
            </div>
          </div>

          {entryType !== 'expense' && (
            <div>
              <label className="block text-xs font-medium mb-1">
                {entryType === 'receive' ? 'Buyer Party' : 'Supplier Party'}
              </label>
              <input
                type="text"
                list="cash-party-list"
                maxLength={120}
                value={partyName}
                onChange={(e) => {
                  const val = e.target.value;
                  setPartyName(val);
                  const found = parties.find((p) => p.name.toLowerCase() === val.trim().toLowerCase());
                  setPartyId(found?.id || '');
                }}
                placeholder="Select or type party name"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <datalist id="cash-party-list">
                {parties.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
                {invoiceNames.map((name) => (
                  <option key={`inv-${name}`} value={name} />
                ))}
              </datalist>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">SO No. (for S.O. P&L)</label>
              <input
                type="text"
                list="cash-so-list"
                maxLength={60}
                value={soNumber}
                onChange={(e) => setSoNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <datalist id="cash-so-list">
                {knownSOs.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Tax Invoice Ref (Bill Link)</label>
              <input
                type="text"
                list="cash-bill-inv-list"
                maxLength={60}
                value={invoiceRef}
                onChange={(e) => {
                  const val = e.target.value;
                  setInvoiceRef(val);
                  const found = billEntries.find(
                    (b) => b.taxInvoiceNo.trim().toLowerCase() === val.trim().toLowerCase()
                  );
                  if (found) {
                    if (!partyName.trim()) setPartyName(found.invoiceName);
                    if (!soNumber.trim() && found.soNumber) setSoNumber(found.soNumber);
                  }
                }}
                placeholder="e.g. INV-9564"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <datalist id="cash-bill-inv-list">
                {billEntries.map((b) => (
                  <option key={b.id} value={b.taxInvoiceNo}>
                    {b.taxInvoiceNo} — {b.invoiceName}
                  </option>
                ))}
              </datalist>
            </div>
          </div>

          {matchedBill && entryType !== 'expense' && (() => {
            const adj = billCashMap.get(matchedBill.id);
            const cashDena = getBillCashToGiveAmount(matchedBill);
            return (
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-[11px] text-slate-600 dark:text-slate-300">
                {entryType === 'receive' ? (
                  <>
                    Bill <span className="font-mono font-semibold">{matchedBill.taxInvoiceNo}</span> ·
                    Tax Invoice Value: <span className="font-mono font-semibold">{formatINRFixed(matchedBill.grandTotal)}</span> ·
                    Received: <span className="font-mono">{formatINRFixed(adj?.received || 0)}</span> ·
                    Inv. Baki: <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">{formatINRFixed(adj?.invBalance ?? matchedBill.grandTotal)}</span>
                  </>
                ) : (
                  <>
                    Bill <span className="font-mono font-semibold">{matchedBill.taxInvoiceNo}</span> ·
                    Cash dena: <span className="font-mono font-semibold">{formatINRFixed(cashDena)}</span> ·
                    Paid: <span className="font-mono">{formatINRFixed(adj?.paid || 0)}</span> ·
                    Cash Baki: <span className="font-mono font-semibold text-amber-700 dark:text-amber-400">{formatINRFixed(adj?.cashBalance ?? cashDena)}</span>
                  </>
                )}
              </div>
            );
          })()}

          <div>
            <label className="block text-xs font-medium mb-1">Note</label>
            <input
              type="text"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Entry'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
