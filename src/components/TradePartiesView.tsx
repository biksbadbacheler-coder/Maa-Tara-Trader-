import { useMemo, useState } from 'react';
import { Edit2, Plus, Search, Trash2 } from 'lucide-react';
import type {
  CashPaymentEntry,
  CoalTrade,
  OpeningType,
  PartyType,
  TradeParty,
} from '../types/hisaab';
import { computeDashboardTotals, computePartyLedgers } from '../lib/coalCalc';
import { deleteTradeParty, saveTradeParty } from '../lib/db';
import { formatCompactINR, formatDateShort, formatINRFixed } from '../lib/format';
import { Modal } from './Modal';

interface TradePartiesViewProps {
  uid: string;
  parties: TradeParty[];
  trades: CoalTrade[];
  cashEntries: CashPaymentEntry[];
  onToast: (msg: string) => void;
}

export function TradePartiesView({
  uid,
  parties,
  trades,
  cashEntries,
  onToast,
}: TradePartiesViewProps) {
  const [tab, setTab] = useState<'all' | PartyType>('all');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TradeParty | null>(null);
  const [name, setName] = useState('');
  const [partyType, setPartyType] = useState<PartyType>('buyer');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [gstin, setGstin] = useState('');
  const [openingBalance, setOpeningBalance] = useState('');
  const [openingType, setOpeningType] = useState<OpeningType>('lena');
  const [saving, setSaving] = useState(false);

  const ledgers = useMemo(
    () => computePartyLedgers(parties, trades, cashEntries),
    [parties, trades, cashEntries]
  );

  const totals = useMemo(
    () => computeDashboardTotals(parties, trades, cashEntries),
    [parties, trades, cashEntries]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ledgers
      .filter((l) => {
        if (tab !== 'all' && l.party.partyType !== tab) return false;
        if (!q) return true;
        return (
          l.party.name.toLowerCase().includes(q) ||
          (l.party.city || '').toLowerCase().includes(q) ||
          (l.party.phone || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));
  }, [ledgers, tab, search]);

  const openModal = (party?: TradeParty) => {
    if (party) {
      setEditing(party);
      setName(party.name);
      setPartyType(party.partyType);
      setPhone(party.phone || '');
      setCity(party.city || '');
      setGstin(party.gstin || '');
      setOpeningBalance(party.openingBalance > 0 ? String(party.openingBalance) : '');
      setOpeningType(party.openingType);
    } else {
      setEditing(null);
      setName('');
      setPartyType('buyer');
      setPhone('');
      setCity('');
      setGstin('');
      setOpeningBalance('');
      setOpeningType('lena');
    }
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      await saveTradeParty(
        uid,
        {
          name,
          partyType,
          phone,
          city,
          gstin,
          openingBalance: Number(openingBalance) || 0,
          openingType,
        },
        editing?.id
      );
      setModalOpen(false);
      onToast(editing ? 'Party updated' : 'Party added');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Parties (Buyers & Suppliers)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Auto-calculated from Trades and separate Receive/Payment entries in Cash
          </p>
        </div>
        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Add Party
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Lena hai (Buyers)</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-emerald-700 dark:text-emerald-400">
            {formatCompactINR(totals.lenaHai)}
          </div>
          <div className="text-[11px] font-mono text-slate-500">{formatINRFixed(totals.lenaHai)}</div>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <div className="text-xs text-slate-500">Dena hai (Suppliers)</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-bold text-rose-600 dark:text-rose-400">
            {formatCompactINR(totals.denaHai)}
          </div>
          <div className="text-[11px] font-mono text-slate-500">{formatINRFixed(totals.denaHai)}</div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px] max-w-xs">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search party, city, phone..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-medium">
          {(
            [
              ['all', 'All'],
              ['buyer', 'Buyers'],
              ['supplier', 'Suppliers'],
            ] as const
          ).map(([k, lbl]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-3 py-1 rounded-md cursor-pointer ${
                tab === k ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm' : 'text-slate-500'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/50 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="text-left font-medium px-4 py-2.5">Party</th>
                <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">Trades</th>
                <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">Cash / Paid</th>
                <th className="text-right font-medium px-4 py-2.5 whitespace-nowrap">Balance</th>
                <th className="text-right font-medium px-3 py-2.5 w-16"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-sm text-slate-500">
                    No parties added yet. Add buyers or colliery suppliers.
                  </td>
                </tr>
              ) : (
                filtered.map((item) => {
                  const isBuyer = item.party.partyType === 'buyer';
                  const due = item.balance > 0.01;
                  return (
                    <tr key={item.party.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {item.party.name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {isBuyer ? 'Buyer' : 'Supplier'}
                          {item.party.city ? ` · ${item.party.city}` : ''}
                          {item.lastDate ? ` · ${formatDateShort(item.lastDate)}` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-xs">
                        {formatINRFixed(item.tradeTotal)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                        {formatINRFixed(item.cashTotal)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div
                          className={`font-mono tabular-nums font-semibold ${
                            !due
                              ? 'text-slate-500'
                              : isBuyer
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {formatINRFixed(Math.abs(item.balance))}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          {Math.abs(item.balance) <= 0.01
                            ? 'Settled'
                            : isBuyer
                            ? due ? 'Lena hai' : 'Advance'
                            : due ? 'Dena hai' : 'Advance'}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openModal(item.party)}
                          aria-label="Edit party"
                          className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await deleteTradeParty(uid, item.party.id);
                            onToast('Party removed');
                          }}
                          aria-label="Delete party"
                          className="p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Party' : 'Add Party'}>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setPartyType('buyer');
                if (!editing) setOpeningType('lena');
              }}
              className={`py-2 rounded-md cursor-pointer ${
                partyType === 'buyer' ? 'bg-emerald-700 text-white' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Buyer (Lena hai)
            </button>
            <button
              type="button"
              onClick={() => {
                setPartyType('supplier');
                if (!editing) setOpeningType('dena');
              }}
              className={`py-2 rounded-md cursor-pointer ${
                partyType === 'supplier' ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900' : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Supplier (Dena hai)
            </button>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Party Name *</label>
            <input
              type="text"
              required
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Phone</label>
              <input
                type="tel"
                maxLength={24}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">City</label>
              <input
                type="text"
                maxLength={80}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Opening Balance (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Opening Type</label>
              <select
                value={openingType}
                onChange={(e) => setOpeningType(e.target.value as OpeningType)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="lena">Lena hai</option>
                <option value="dena">Dena hai</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">GSTIN (Optional)</label>
            <input
              type="text"
              maxLength={24}
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              className="w-full px-3 py-2 text-sm font-mono uppercase rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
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
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
