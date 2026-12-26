import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Edit2,
  Search,
  Trash2,
} from 'lucide-react';
import type {
  BillEntry,
  BusinessProfile,
  CoalTrade,
  TradeParty,
  TradeType,
} from '../types/hisaab';
import { deleteCoalTrade, saveCoalTrade } from '../lib/db';
import {
  downloadCSV,
  formatDateShort,
  formatINRFixed,
  formatMT,
  todayISO,
} from '../lib/format';
import { Modal } from './Modal';

interface TradesViewProps {
  uid: string;
  profile: BusinessProfile;
  trades: CoalTrade[];
  parties: TradeParty[];
  billEntries: BillEntry[];
  quickOpenType: TradeType | null;
  onClearQuickOpen: () => void;
  onToast: (msg: string) => void;
}

export function TradesView({
  uid,
  profile,
  trades,
  parties,
  billEntries,
  quickOpenType,
  onClearQuickOpen,
  onToast,
}: TradesViewProps) {
  const [filterType, setFilterType] = useState<'all' | TradeType>('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CoalTrade | null>(null);
  const [tradeType, setTradeType] = useState<TradeType>('sale');
  const [date, setDate] = useState(todayISO());
  const [slipNo, setSlipNo] = useState('');
  const [soNumber, setSoNumber] = useState('');
  const [colliery, setColliery] = useState('');
  const [partyId, setPartyId] = useState('');
  const [partyName, setPartyName] = useState('');
  const [truckNo, setTruckNo] = useState('');
  const [quantityMT, setQuantityMT] = useState('');
  const [ratePerMT, setRatePerMT] = useState('');
  const [gstRate, setGstRate] = useState(String(profile.defaultGstRate ?? 5));
  const [cessAmount, setCessAmount] = useState('0');
  const [tcsRate, setTcsRate] = useState(String(profile.defaultTcsRate ?? 1));
  const [tcsManual, setTcsManual] = useState(false);
  const [tcsAmountInput, setTcsAmountInput] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const openModal = (type: TradeType, existing?: CoalTrade) => {
    if (existing) {
      setEditing(existing);
      setTradeType(existing.tradeType);
      setDate(existing.date);
      setSlipNo(existing.slipNo);
      setSoNumber(existing.soNumber || '');
      setColliery(existing.colliery || '');
      setPartyId(existing.partyId || '');
      setPartyName(existing.partyName);
      setTruckNo(existing.truckNo || '');
      setQuantityMT(String(existing.quantityMT));
      setRatePerMT(String(existing.ratePerMT));
      setGstRate(String(existing.gstRate));
      setCessAmount(String(existing.cessAmount || 0));
      setTcsRate(String(existing.tcsRate));
      setTcsManual(true);
      setTcsAmountInput(String(existing.tcsAmount));
      setNote(existing.note || '');
    } else {
      setEditing(null);
      setTradeType(type);
      setDate(todayISO());
      setSlipNo('');
      setSoNumber('');
      setColliery('');
      setPartyId('');
      setPartyName('');
      setTruckNo('');
      setQuantityMT('');
      setRatePerMT('');
      setGstRate(String(profile.defaultGstRate ?? 5));
      setCessAmount('0');
      setTcsRate(String(profile.defaultTcsRate ?? 1));
      setTcsManual(false);
      setTcsAmountInput('');
      setNote('');
    }
    setModalOpen(true);
  };

  useEffect(() => {
    if (quickOpenType) {
      openModal(quickOpenType);
      onClearQuickOpen();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quickOpenType]);

  const calc = useMemo(() => {
    const qty = Math.max(0, Number(quantityMT) || 0);
    const rate = Math.max(0, Number(ratePerMT) || 0);
    const taxable = Math.round(qty * rate * 100) / 100;
    const gstR = Math.max(0, Number(gstRate) || 0);
    const gst = Math.round(((taxable * gstR) / 100) * 100) / 100;
    const cess = Math.max(0, Number(cessAmount) || 0);
    const tcsR = Math.max(0, Number(tcsRate) || 0);
    const autoTcs = Math.round((((taxable + gst + cess) * tcsR) / 100) * 100) / 100;
    const tcs = tcsManual && tcsAmountInput !== '' ? Math.max(0, Number(tcsAmountInput) || 0) : autoTcs;
    const total = Math.round((taxable + gst + cess + tcs) * 100) / 100;
    return { taxable, gst, cess, autoTcs, tcs, total };
  }, [quantityMT, ratePerMT, gstRate, cessAmount, tcsRate, tcsManual, tcsAmountInput]);

  const knownSOs = useMemo(
    () => Array.from(new Set(trades.map((t) => t.soNumber).filter(Boolean) as string[])),
    [trades]
  );
  const knownCollieries = useMemo(
    () => Array.from(new Set(trades.map((t) => t.colliery).filter(Boolean) as string[])),
    [trades]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trades
      .filter((tr) => {
        if (filterType !== 'all' && tr.tradeType !== filterType) return false;
        if (!q) return true;
        return (
          tr.slipNo.toLowerCase().includes(q) ||
          tr.partyName.toLowerCase().includes(q) ||
          (tr.soNumber || '').toLowerCase().includes(q) ||
          (tr.colliery || '').toLowerCase().includes(q) ||
          (tr.truckNo || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [trades, filterType, search]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((Number(quantityMT) || 0) <= 0 || !slipNo.trim() || !partyName.trim()) return;
    setSaving(true);
    try {
      await saveCoalTrade(
        uid,
        {
          tradeType,
          date,
          slipNo,
          soNumber,
          colliery,
          partyId,
          partyName,
          truckNo,
          quantityMT: Number(quantityMT) || 0,
          ratePerMT: Number(ratePerMT) || 0,
          gstRate: Number(gstRate) || 0,
          cessAmount: Number(cessAmount) || 0,
          tcsRate: Number(tcsRate) || 0,
          tcsAmountOverride: tcsManual && tcsAmountInput !== '' ? Number(tcsAmountInput) || 0 : null,
          note,
        },
        editing || undefined,
        billEntries
      );
      setModalOpen(false);
      onToast(
        editing
          ? editing.tradeType === 'sale'
            ? 'Sale updated & linked Bill TCS synced'
            : 'Purchase entry updated'
          : tradeType === 'sale'
          ? 'Outward Sale saved'
          : 'Inward Purchase saved'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleExport = () => {
    downloadCSV(
      'maa-tara-trader-trades.csv',
      ['Date', 'Type', 'Slip/Invoice No', 'Party', 'SO No', 'Colliery', 'Truck', 'Qty MT', 'Rate/MT', 'Taxable', 'GST', 'Cess', 'TCS%', 'TCS Amt', 'Total'],
      filtered.map((tr) => [
        tr.date,
        tr.tradeType === 'sale' ? 'Outward Sale' : 'Inward Purchase',
        tr.slipNo,
        tr.partyName,
        tr.soNumber || '',
        tr.colliery || '',
        tr.truckNo || '',
        tr.quantityMT,
        tr.ratePerMT,
        tr.taxableAmount,
        tr.gstAmount,
        tr.cessAmount,
        tr.tcsRate,
        tr.tcsAmount,
        tr.totalAmount,
      ])
    );
  };

  const partyOptions = parties.filter((p) =>
    tradeType === 'sale' ? p.partyType === 'buyer' : p.partyType === 'supplier'
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Weighbridge Trades
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Inward coal purchases & outward dispatches (editing a Sale TCS auto-syncs linked Bill Entries)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => openModal('purchase')}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <ArrowDownLeft className="w-3.5 h-3.5" />
            Purchase
          </button>
          <button
            type="button"
            onClick={() => openModal('sale')}
            className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
          >
            <ArrowUpRight className="w-3.5 h-3.5" />
            Dispatch
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search slip, party, SO, truck..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-medium">
            {(
              [
                ['all', 'All'],
                ['purchase', 'Purchases'],
                ['sale', 'Dispatches'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterType(k)}
                className={`px-3 py-1 rounded-md whitespace-nowrap cursor-pointer ${
                  filterType === k
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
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

      {/* Table */}
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left font-medium px-4 py-2.5 whitespace-nowrap">Date / Slip</th>
                <th className="text-left font-medium px-3 py-2.5 whitespace-nowrap">Type</th>
                <th className="text-left font-medium px-3 py-2.5">Party</th>
                <th className="text-left font-medium px-3 py-2.5 whitespace-nowrap">SO / Colliery / Truck</th>
                <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">Qty</th>
                <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">TCS</th>
                <th className="text-right font-medium px-4 py-2.5 whitespace-nowrap">Total</th>
                <th className="text-right font-medium px-3 py-2.5 w-16"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                    No weighbridge trades found. Add an Inward Purchase or Outward Sale.
                  </td>
                </tr>
              ) : (
                filtered.map((tr) => (
                  <tr key={tr.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{formatDateShort(tr.date)}</div>
                      <div className="text-[11px] font-mono text-slate-500">{tr.slipNo}</div>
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
                    <td className="px-3 py-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {tr.partyName}
                    </td>
                    <td className="px-3 py-3 font-mono text-[11px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      {[tr.soNumber, tr.colliery, tr.truckNo].filter(Boolean).join(' · ') || '—'}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {formatMT(tr.quantityMT)}
                    </td>
                    <td className="px-3 py-3 text-right font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                      {formatINRFixed(tr.tcsAmount)} ({tr.tcsRate}%)
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums font-semibold whitespace-nowrap">
                      {formatINRFixed(tr.totalAmount)}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openModal(tr.tradeType, tr)}
                        aria-label="Edit trade"
                        className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteCoalTrade(uid, tr.id);
                          onToast('Trade deleted');
                        }}
                        aria-label="Delete trade"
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

      {/* Add / Edit Trade Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? `Edit ${editing.tradeType === 'sale' ? 'Outward Sale' : 'Inward Purchase'}`
            : tradeType === 'sale'
            ? 'New Outward Sale / Dispatch'
            : 'New Inward Coal Purchase'
        }
        subtitle={
          tradeType === 'sale'
            ? 'TCS entered here stays locked & synced to any linked Bill Entry'
            : 'Weighbridge inward coal stock purchase'
        }
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-medium">
            <button
              type="button"
              onClick={() => setTradeType('purchase')}
              className={`py-2 rounded-md cursor-pointer ${
                tradeType === 'purchase'
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Inward Purchase
            </button>
            <button
              type="button"
              onClick={() => setTradeType('sale')}
              className={`py-2 rounded-md cursor-pointer ${
                tradeType === 'sale'
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Outward Sale (Dispatch)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
            <div>
              <label className="block text-xs font-medium mb-1">
                {tradeType === 'sale' ? 'Tax Invoice / Slip No. *' : 'Slip / DO Invoice No. *'}
              </label>
              <input
                type="text"
                required
                maxLength={60}
                value={slipNo}
                onChange={(e) => setSlipNo(e.target.value)}
                placeholder={tradeType === 'sale' ? 'INV-9564' : 'ECL2426241234'}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">
                {tradeType === 'sale' ? 'Buyer Party Name *' : 'Supplier Name *'}
              </label>
              <input
                type="text"
                required
                list="trade-party-list"
                maxLength={120}
                value={partyName}
                onChange={(e) => {
                  const val = e.target.value;
                  setPartyName(val);
                  const found = partyOptions.find((p) => p.name.toLowerCase() === val.trim().toLowerCase());
                  setPartyId(found?.id || '');
                }}
                placeholder={tradeType === 'sale' ? 'e.g. Raj Traders' : 'e.g. ECL'}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <datalist id="trade-party-list">
                {partyOptions.map((p) => (
                  <option key={p.id} value={p.name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Truck No (Optional)</label>
              <input
                type="text"
                maxLength={40}
                value={truckNo}
                onChange={(e) => setTruckNo(e.target.value.toUpperCase())}
                placeholder="WB37B1234"
                className="w-full px-3 py-2 text-sm font-mono uppercase rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">SO Number</label>
              <input
                type="text"
                list="so-list"
                maxLength={60}
                value={soNumber}
                onChange={(e) => setSoNumber(e.target.value)}
                placeholder="3250012345"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <datalist id="so-list">
                {knownSOs.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Colliery</label>
              <input
                type="text"
                list="colliery-list"
                maxLength={100}
                value={colliery}
                onChange={(e) => setColliery(e.target.value)}
                placeholder="Jhanjra MIC"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <datalist id="colliery-list">
                {knownCollieries.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Qty (MT) *</label>
              <input
                type="number"
                step="0.001"
                min="0.001"
                required
                value={quantityMT}
                onChange={(e) => setQuantityMT(e.target.value)}
                placeholder="50.00"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Rate (₹/MT)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={ratePerMT}
                onChange={(e) => setRatePerMT(e.target.value)}
                placeholder="11500"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">GST %</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={gstRate}
                onChange={(e) => setGstRate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Cess (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={cessAmount}
                onChange={(e) => setCessAmount(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">TCS %</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="50"
                value={tcsRate}
                onChange={(e) => {
                  setTcsRate(e.target.value);
                  setTcsManual(false);
                  setTcsAmountInput('');
                }}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">
                TCS Amount (₹) {tcsManual ? '(Custom)' : '(Auto)'}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={tcsManual ? tcsAmountInput : String(calc.autoTcs)}
                onChange={(e) => {
                  setTcsManual(true);
                  setTcsAmountInput(e.target.value);
                }}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <div className="text-slate-500">Taxable</div>
              <div className="font-mono font-medium">{formatINRFixed(calc.taxable)}</div>
            </div>
            <div>
              <div className="text-slate-500">GST</div>
              <div className="font-mono font-medium">{formatINRFixed(calc.gst)}</div>
            </div>
            <div>
              <div className="text-slate-500">TCS</div>
              <div className="font-mono font-medium">{formatINRFixed(calc.tcs)}</div>
            </div>
            <div>
              <div className="text-slate-500">Total</div>
              <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                {formatINRFixed(calc.total)}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Note (Optional)</label>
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
              className={`px-5 py-2 text-sm font-medium rounded-lg text-white cursor-pointer disabled:opacity-60 ${
                tradeType === 'sale' ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900'
              }`}
            >
              {saving ? 'Saving...' : editing ? 'Update Trade' : 'Save Trade'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
