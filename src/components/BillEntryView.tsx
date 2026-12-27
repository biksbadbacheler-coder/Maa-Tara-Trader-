import { useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  Edit2,
  Eye,
  FileText,
  Plus,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BillEntry,
  BusinessProfile,
  CashPaymentEntry,
  CoalTrade,
  InvoiceCopy,
  PaymentMode,
} from '../types/hisaab';
import {
  computeBillCashMap,
  computeInvoiceNameGroups,
  getBillCashToGiveAmount,
  getBillCommissionAmount,
} from '../lib/coalCalc';
import {
  attachInvoiceCopyToBill,
  deleteBillEntry,
  fetchInvoiceCopy,
  saveBillEntry,
  saveCashEntry,
} from '../lib/db';
import { prepareInvoiceCopyFile, type PreparedCopy } from '../lib/fileUpload';
import {
  downloadCSV,
  formatDateShort,
  formatINRFixed,
  formatMT,
  todayISO,
} from '../lib/format';
import { Modal } from './Modal';

interface BillEntryViewProps {
  uid: string;
  profile: BusinessProfile;
  billEntries: BillEntry[];
  trades: CoalTrade[];
  cashEntries: CashPaymentEntry[];
  invoiceCopies: InvoiceCopy[];
  onToast: (msg: string) => void;
}

interface CashModalTarget {
  type: 'receive' | 'payment';
  invoiceName: string;
  taxInvoiceNo?: string;
  soNumber?: string;
  targetLabel: string;
  targetAmount: number;
  alreadyDone: number;
  remaining: number;
}

export function BillEntryView({
  uid,
  profile,
  billEntries,
  trades,
  cashEntries,
  invoiceCopies,
  onToast,
}: BillEntryViewProps) {
  const [tab, setTab] = useState<'entries' | 'byInvoice'>('entries');
  const [selectedInvoiceFilter, setSelectedInvoiceFilter] = useState<string>('all');

  // Bill Form Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BillEntry | null>(null);
  const [taxInvoiceNo, setTaxInvoiceNo] = useState('');
  const [invoiceName, setInvoiceName] = useState('');
  const [date, setDate] = useState(todayISO());
  const [soNumber, setSoNumber] = useState('');
  const [colliery, setColliery] = useState('');
  const [quantityMT, setQuantityMT] = useState('');
  const [invoiceTotalValue, setInvoiceTotalValue] = useState('');
  const [basicValue, setBasicValue] = useState('');
  const [tcsRate, setTcsRate] = useState(String(profile.defaultTcsRate ?? 1));
  const [tcsAmountManual, setTcsAmountManual] = useState<string | null>(null);
  const [commissionRate, setCommissionRate] = useState('0');
  const [note, setNote] = useState('');
  const [pendingCopy, setPendingCopy] = useState<PreparedCopy | null>(null);
  const [uploadErr, setUploadErr] = useState('');
  const [saving, setSaving] = useState(false);

  // Quick Receive / Payment adjustment modal (writes directly to shared Cash ledger)
  const [cashModal, setCashModal] = useState<CashModalTarget | null>(null);
  const [cashAmount, setCashAmount] = useState('');
  const [cashDate, setCashDate] = useState(todayISO());
  const [cashMode, setCashMode] = useState<PaymentMode>('rtgs');
  const [cashNote, setCashNote] = useState('');
  const [savingCash, setSavingCash] = useState(false);

  // Quick row upload
  const rowFileRef = useRef<HTMLInputElement>(null);
  const [rowUploadTarget, setRowUploadTarget] = useState<BillEntry | null>(null);

  // Copy preview modal
  const [viewingCopy, setViewingCopy] = useState<{
    fileName: string;
    mimeType: string;
    dataUrl: string;
    taxInvoiceNo: string;
  } | null>(null);
  const [loadingCopy, setLoadingCopy] = useState(false);

  // Printable Invoice-Name Hisaab modal
  const [printGroupName, setPrintGroupName] = useState<string | null>(null);

  const saleTrades = useMemo(
    () => trades.filter((t) => t.tradeType === 'sale'),
    [trades]
  );

  const savedInvoiceNames = useMemo(
    () => Array.from(new Set(billEntries.map((b) => b.invoiceName).filter(Boolean))).sort(),
    [billEntries]
  );

  const matchedSaleTrade = useMemo(() => {
    const key = taxInvoiceNo.trim().toLowerCase();
    if (!key) return null;
    return saleTrades.find((t) => t.slipNo.trim().toLowerCase() === key) || null;
  }, [saleTrades, taxInvoiceNo]);

  const matchedExistingCopy = useMemo(() => {
    const key = taxInvoiceNo.trim().toLowerCase();
    if (!key) return null;
    return invoiceCopies.find((c) => c.taxInvoiceNo.trim().toLowerCase() === key) || null;
  }, [invoiceCopies, taxInvoiceNo]);

  const groups = useMemo(
    () => computeInvoiceNameGroups(billEntries, cashEntries),
    [billEntries, cashEntries]
  );

  const billCashMap = useMemo(
    () => computeBillCashMap(billEntries, cashEntries),
    [billEntries, cashEntries]
  );

  const filteredBills = useMemo(
    () =>
      billEntries
        .filter((b) => selectedInvoiceFilter === 'all' || b.invoiceName === selectedInvoiceFilter)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [billEntries, selectedInvoiceFilter]
  );

  const visibleGroups = useMemo(
    () =>
      selectedInvoiceFilter === 'all'
        ? groups
        : groups.filter((g) => g.invoiceName === selectedInvoiceFilter),
    [groups, selectedInvoiceFilter]
  );

  // Live adjustment KPI totals (always reflect the selected Invoice Name across both tabs)
  const kpi = useMemo(() => {
    let invTotal = 0;
    let received = 0;
    let invBalance = 0;
    let commTotal = 0;
    let tcsTotal = 0;
    let cashToGive = 0;
    let paid = 0;
    let cashBalance = 0;
    for (const g of visibleGroups) {
      invTotal += g.grandTotal;
      received += g.receivedTotal;
      invBalance += g.invBalanceTotal;
      commTotal += g.commissionTotal;
      tcsTotal += g.tcsTotal;
      cashToGive += g.cashToGiveTotal;
      paid += g.paidTotal;
      cashBalance += g.cashBalanceTotal;
    }
    return {
      invTotal: Math.round(invTotal * 100) / 100,
      received: Math.round(received * 100) / 100,
      invBalance: Math.round(invBalance * 100) / 100,
      commTotal: Math.round(commTotal * 100) / 100,
      tcsTotal: Math.round(tcsTotal * 100) / 100,
      cashToGive: Math.round(cashToGive * 100) / 100,
      paid: Math.round(paid * 100) / 100,
      cashBalance: Math.round(cashBalance * 100) / 100,
    };
  }, [visibleGroups]);

  const calc = useMemo(() => {
    const invTotal = Math.max(0, Number(invoiceTotalValue) || 0);
    const basic = Math.max(0, Number(basicValue) || 0);
    const tcsR = Math.min(100, Math.max(0, Number(tcsRate) || 0));
    const tcsBase = invTotal > 0 ? invTotal : basic;
    const tcsAmt =
      tcsAmountManual !== null
        ? Math.max(0, Number(tcsAmountManual) || 0)
        : Math.round(((tcsBase * tcsR) / 100) * 100) / 100;
    const commR = Math.min(100, Math.max(0, Number(commissionRate) || 0));
    const commAmt = Math.round(((basic * commR) / 100) * 100) / 100;
    // Exact user formula: Invoice Total Value - Commission - TCS = Cash dena
    const cashToGive = Math.round((invTotal - commAmt - tcsAmt) * 100) / 100;
    return { invTotal, basic, tcsR, tcsAmt, commR, commAmt, cashToGive };
  }, [invoiceTotalValue, basicValue, tcsRate, tcsAmountManual, commissionRate]);

  const openModal = (existing?: BillEntry) => {
    setUploadErr('');
    setPendingCopy(null);
    if (existing) {
      setEditing(existing);
      setTaxInvoiceNo(existing.taxInvoiceNo);
      setInvoiceName(existing.invoiceName);
      setDate(existing.date);
      setSoNumber(existing.soNumber || '');
      setColliery(existing.colliery || '');
      setQuantityMT(existing.quantityMT ? String(existing.quantityMT) : '');
      setInvoiceTotalValue(String(existing.grandTotal));
      setBasicValue(String(existing.taxableAmount));
      setTcsRate(String(existing.tcsRate));
      setTcsAmountManual(String(existing.tcsAmount));
      setCommissionRate(String(existing.commissionRate ?? 0));
      setNote(existing.note || '');
    } else {
      setEditing(null);
      setTaxInvoiceNo('');
      setInvoiceName('');
      setDate(todayISO());
      setSoNumber('');
      setColliery('');
      setQuantityMT('');
      setInvoiceTotalValue('');
      setBasicValue('');
      setTcsRate(String(profile.defaultTcsRate ?? 1));
      setTcsAmountManual(null);
      setCommissionRate('0');
      setNote('');
    }
    setModalOpen(true);
  };

  const openBillCashModal = (type: 'receive' | 'payment', bill: BillEntry) => {
    const adj = billCashMap.get(bill.id) || {
      received: 0,
      invBalance: bill.grandTotal,
      paid: 0,
      cashBalance: getBillCashToGiveAmount(bill),
    };
    const cashToGive = getBillCashToGiveAmount(bill);
    const targetAmount = type === 'receive' ? bill.grandTotal : cashToGive;
    const alreadyDone = type === 'receive' ? adj.received : adj.paid;
    const remaining = type === 'receive' ? adj.invBalance : adj.cashBalance;
    setCashModal({
      type,
      invoiceName: bill.invoiceName,
      taxInvoiceNo: bill.taxInvoiceNo,
      soNumber: bill.soNumber || '',
      targetLabel: type === 'receive' ? 'Tax Invoice Value' : 'Cash dena',
      targetAmount,
      alreadyDone,
      remaining,
    });
    setCashAmount(remaining > 0 ? String(remaining) : '');
    setCashDate(todayISO());
    setCashMode(type === 'receive' ? 'rtgs' : 'cash');
    setCashNote('');
  };

  const openGroupCashModal = (
    type: 'receive' | 'payment',
    grp: (typeof groups)[number]
  ) => {
    const targetAmount = type === 'receive' ? grp.grandTotal : grp.cashToGiveTotal;
    const alreadyDone = type === 'receive' ? grp.receivedTotal : grp.paidTotal;
    const remaining = type === 'receive' ? grp.invBalanceTotal : grp.cashBalanceTotal;
    setCashModal({
      type,
      invoiceName: grp.invoiceName,
      targetLabel: type === 'receive' ? 'Tax Invoice Total' : 'Total Cash dena',
      targetAmount,
      alreadyDone,
      remaining,
    });
    setCashAmount(remaining > 0 ? String(remaining) : '');
    setCashDate(todayISO());
    setCashMode(type === 'receive' ? 'rtgs' : 'cash');
    setCashNote('');
  };

  const handleSaveCash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cashModal || (Number(cashAmount) || 0) <= 0) return;
    setSavingCash(true);
    try {
      await saveCashEntry(uid, {
        entryType: cashModal.type,
        date: cashDate,
        amount: Number(cashAmount) || 0,
        mode: cashMode,
        partyName: cashModal.invoiceName,
        category: cashModal.type === 'receive' ? 'Bill Receive' : 'Bill Cash Payment',
        soNumber: cashModal.soNumber || '',
        invoiceRef: cashModal.taxInvoiceNo || '',
        note: cashNote,
      });
      onToast(
        cashModal.type === 'receive'
          ? 'Receive saved & adjusted against Tax Invoice Value'
          : 'Payment saved & adjusted against Cash dena'
      );
      setCashModal(null);
    } finally {
      setSavingCash(false);
    }
  };

  // Selecting/typing Tax Invoice No auto-fills invoice values & starting TCS% (NEVER fills Invoice Name!)
  const handleTaxInvoiceNoChange = (val: string) => {
    setTaxInvoiceNo(val);
    const key = val.trim().toLowerCase();
    const sale = saleTrades.find((t) => t.slipNo.trim().toLowerCase() === key);
    if (sale) {
      setDate(sale.date);
      setSoNumber(sale.soNumber || '');
      setColliery(sale.colliery || '');
      setQuantityMT(String(sale.quantityMT));
      setInvoiceTotalValue(String(sale.totalAmount));
      setBasicValue(String(sale.taxableAmount));
      setTcsRate(String(sale.tcsRate));
      setTcsAmountManual(String(sale.tcsAmount));
      // Deliberately DO NOT touch invoiceName — user enters/picks Invoice Name separately!
    }
  };

  const handleFormFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setUploadErr('');
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const prepared = await prepareInvoiceCopyFile(file);
      setPendingCopy(prepared);
      onToast(`Ready to attach: ${prepared.fileName}`);
    } catch (err) {
      setUploadErr(err instanceof Error ? err.message : 'Invalid file');
    } finally {
      e.target.value = '';
    }
  };

  const handleRowUploadClick = (bill: BillEntry) => {
    setRowUploadTarget(bill);
    rowFileRef.current?.click();
  };

  const handleRowFilePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = rowUploadTarget;
    e.target.value = '';
    if (!file || !target) return;
    try {
      const prepared = await prepareInvoiceCopyFile(file);
      await attachInvoiceCopyToBill(uid, target, prepared);
      onToast(`Copy uploaded for ${target.taxInvoiceNo}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setRowUploadTarget(null);
    }
  };

  const handleViewCopy = async (bill: BillEntry) => {
    if (!bill.copyId) return;
    setLoadingCopy(true);
    try {
      const copy = await fetchInvoiceCopy(uid, bill.copyId);
      if (!copy) {
        onToast('Invoice copy not found');
        return;
      }
      setViewingCopy({
        fileName: copy.fileName,
        mimeType: copy.mimeType,
        dataUrl: copy.dataUrl,
        taxInvoiceNo: copy.taxInvoiceNo,
      });
    } finally {
      setLoadingCopy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taxInvoiceNo.trim() || !invoiceName.trim()) return;
    setSaving(true);
    try {
      await saveBillEntry(
        uid,
        {
          taxInvoiceNo,
          linkedTrade: matchedSaleTrade,
          invoiceName,
          date,
          soNumber,
          colliery,
          quantityMT: Number(quantityMT) || 0,
          basicValue: calc.basic,
          invoiceTotalValue: calc.invTotal,
          tcsRate: calc.tcsR,
          tcsAmount: calc.tcsAmt,
          commissionRate: calc.commR,
          note,
          existingCopy: matchedExistingCopy,
          newCopy: pendingCopy,
        },
        editing || undefined
      );
      setModalOpen(false);
      onToast(editing ? 'Bill Entry updated' : 'Bill Entry saved');
    } finally {
      setSaving(false);
    }
  };

  const handleExportCSV = (rowsToExport: BillEntry[], suffix = 'all') => {
    downloadCSV(
      `maa-tara-trader-bills-${suffix.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`,
      [
        'Date',
        'Tax Invoice No',
        'Invoice Name',
        'Sale Party (Ref)',
        'SO No',
        'Colliery',
        'Qty MT',
        'Invoice Total Value',
        'Received (Inv)',
        'Inv Baki',
        'Basic Value',
        'Commission%',
        'Commission Amt',
        'TCS%',
        'TCS Amt',
        'Cash Dena (Inv - Comm - TCS)',
        'Paid (Cash)',
        'Cash Dena Baki',
      ],
      rowsToExport.map((b) => {
        const commAmt = getBillCommissionAmount(b);
        const cashDena = getBillCashToGiveAmount(b);
        const adj = billCashMap.get(b.id) || {
          received: 0,
          invBalance: b.grandTotal,
          paid: 0,
          cashBalance: cashDena,
        };
        return [
          b.date,
          b.taxInvoiceNo,
          b.invoiceName,
          b.linkedPartyName || '',
          b.soNumber || '',
          b.colliery || '',
          b.quantityMT,
          b.grandTotal,
          adj.received,
          adj.invBalance,
          b.taxableAmount,
          b.commissionRate || 0,
          commAmt,
          b.tcsRate,
          b.tcsAmount,
          cashDena,
          adj.paid,
          adj.cashBalance,
        ];
      })
    );
  };

  const activePrintGroup = useMemo(
    () => groups.find((g) => g.invoiceName === printGroupName) || null,
    [groups, printGroupName]
  );

  const editingAdj = editing ? billCashMap.get(editing.id) : null;

  return (
    <div className="space-y-4">
      <input
        ref={rowFileRef}
        type="file"
        accept="image/*,application/pdf"
        className="hidden"
        onChange={handleRowFilePicked}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            Bill Entry
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Receive adjusts against Tax Invoice Value; Payment adjusts against Cash dena (Invoice Value − Commission − TCS).
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {filteredBills.length > 0 && (
            <button
              type="button"
              onClick={() => handleExportCSV(filteredBills, selectedInvoiceFilter)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => openModal()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Bill Entry
          </button>
        </div>
      </div>

      {/* Live Adjustment Summary Cards */}
      {billEntries.length > 0 && (
        <div className="space-y-2">
          {selectedInvoiceFilter !== 'all' && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-xs">
              <span className="text-emerald-900 dark:text-emerald-200 font-medium truncate">
                Showing hisaab: <span className="font-bold">{selectedInvoiceFilter}</span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedInvoiceFilter('all')}
                className="text-emerald-800 dark:text-emerald-300 font-semibold hover:underline shrink-0 cursor-pointer"
              >
                Show All
              </button>
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Tax Invoice Value (Receive adjusts here)
              </span>
              <span className="font-mono text-sm font-bold text-slate-900 dark:text-slate-100">
                {formatINRFixed(kpi.invTotal)}
              </span>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 text-xs">
              <div>
                <div className="text-slate-500">Received</div>
                <div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatINRFixed(kpi.received)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-slate-500">Inv. Baki</div>
                <div
                  className={`font-mono font-bold ${
                    kpi.invBalance > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {formatINRFixed(kpi.invBalance)}
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Cash dena (Payment adjusts here)
              </span>
              <span
                className={`font-mono text-sm font-bold ${
                  kpi.cashToGive < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatINRFixed(kpi.cashToGive)}
              </span>
            </div>
            <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs">
              <div>
                <div className="text-slate-500">Paid</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {formatINRFixed(kpi.paid)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Comm.</div>
                <div className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                  {formatINRFixed(kpi.commTotal)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-slate-500">Cash Baki</div>
                <div
                  className={`font-mono font-bold ${
                    kpi.cashBalance < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : kpi.cashBalance > 0
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {formatINRFixed(kpi.cashBalance)}
                </div>
              </div>
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Tabs + Invoice Name Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg text-xs font-medium">
          <button
            type="button"
            onClick={() => setTab('entries')}
            className={`px-3 py-1.5 rounded-md cursor-pointer ${
              tab === 'entries'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-500'
            }`}
          >
            Bill Entries ({billEntries.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('byInvoice')}
            className={`px-3 py-1.5 rounded-md cursor-pointer ${
              tab === 'byInvoice'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-500'
            }`}
          >
            Invoice Name Hisaab ({groups.length})
          </button>
        </div>

        {savedInvoiceNames.length > 0 && (
          <select
            value={selectedInvoiceFilter}
            onChange={(e) => setSelectedInvoiceFilter(e.target.value)}
            aria-label="Filter by Invoice Name"
            className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
          >
            <option value="all">All Invoice Names</option>
            {savedInvoiceNames.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Tab 1: Entries Table */}
      {tab === 'entries' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5 whitespace-nowrap">Date / Tax Inv No</th>
                  <th className="text-left font-medium px-3 py-2.5">Invoice Name</th>
                  <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">Invoice Value / Rec</th>
                  <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">Basic</th>
                  <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">Comm.</th>
                  <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">TCS</th>
                  <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">Cash dena / Paid</th>
                  <th className="text-center font-medium px-3 py-2.5 whitespace-nowrap">Copy</th>
                  <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredBills.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-5 py-12 text-center text-sm text-slate-500">
                      No bill entries yet. Add your first Tax Invoice Bill Entry.
                    </td>
                  </tr>
                ) : (
                  filteredBills.map((bill) => {
                    const commAmt = getBillCommissionAmount(bill);
                    const cashDena = getBillCashToGiveAmount(bill);
                    const adj = billCashMap.get(bill.id) || {
                      received: 0,
                      invBalance: bill.grandTotal,
                      paid: 0,
                      cashBalance: cashDena,
                    };
                    return (
                      <tr key={bill.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {bill.taxInvoiceNo}
                          </div>
                          <div className="text-[11px] text-slate-500">{formatDateShort(bill.date)}</div>
                        </td>
                        <td className="px-3 py-3">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedInvoiceFilter((prev) =>
                                prev === bill.invoiceName ? 'all' : bill.invoiceName
                              )
                            }
                            className="text-left font-medium text-slate-900 dark:text-slate-100 hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline cursor-pointer"
                          >
                            {bill.invoiceName}
                          </button>
                          {bill.linkedPartyName && (
                            <div className="text-[11px] text-slate-500">
                              Sale ref: {bill.linkedPartyName}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">
                            {formatINRFixed(bill.grandTotal)}
                          </div>
                          {adj.received > 0 ? (
                            <div className="text-[10px] leading-tight mt-0.5">
                              <span className="text-emerald-700 dark:text-emerald-400">
                                Rec {formatINRFixed(adj.received)}
                              </span>
                              <span className="text-slate-400 mx-1">·</span>
                              <span
                                className={
                                  adj.invBalance > 0
                                    ? 'text-rose-600 dark:text-rose-400 font-medium'
                                    : 'text-emerald-700 dark:text-emerald-400 font-medium'
                                }
                              >
                                Baki {formatINRFixed(adj.invBalance)}
                              </span>
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Baki {formatINRFixed(adj.invBalance)}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          {formatINRFixed(bill.taxableAmount)}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-[11px] text-amber-700 dark:text-amber-400 whitespace-nowrap">
                          {(bill.commissionRate || 0) > 0 ? (
                            <>
                              <div>{formatINRFixed(commAmt)}</div>
                              <div className="text-[10px] text-slate-500">{bill.commissionRate}%</div>
                            </>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                          <div>{formatINRFixed(bill.tcsAmount)}</div>
                          <div className="text-[10px] text-slate-500">{bill.tcsRate}%</div>
                        </td>
                        <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <div
                            className={`font-semibold ${
                              cashDena < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {formatINRFixed(cashDena)}
                          </div>
                          {adj.paid > 0 ? (
                            <div className="text-[10px] leading-tight mt-0.5">
                              <span className="text-slate-600 dark:text-slate-300">
                                Paid {formatINRFixed(adj.paid)}
                              </span>
                              <span className="text-slate-400 mx-1">·</span>
                              <span
                                className={
                                  adj.cashBalance < 0
                                    ? 'text-rose-600 dark:text-rose-400 font-medium'
                                    : adj.cashBalance > 0
                                    ? 'text-amber-700 dark:text-amber-400 font-medium'
                                    : 'text-emerald-700 dark:text-emerald-400 font-medium'
                                }
                              >
                                Baki {formatINRFixed(adj.cashBalance)}
                              </span>
                            </div>
                          ) : (
                            <div className="text-[10px] text-slate-400 mt-0.5">
                              Baki {formatINRFixed(adj.cashBalance)}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3 text-center whitespace-nowrap">
                          {bill.copyId ? (
                            <button
                              type="button"
                              onClick={() => handleViewCopy(bill)}
                              disabled={loadingCopy}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              View
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRowUploadClick(bill)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                            >
                              <Upload className="w-3 h-3" />
                              Upload
                            </button>
                          )}
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openBillCashModal('receive', bill)}
                            title="Receive (adjusts Tax Invoice Value)"
                            aria-label="Receive against Tax Invoice Value"
                            className="p-1.5 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 rounded cursor-pointer"
                          >
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openBillCashModal('payment', bill)}
                            title="Payment (adjusts Cash dena)"
                            aria-label="Payment against Cash dena"
                            className="p-1.5 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/50 rounded cursor-pointer"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openModal(bill)}
                            aria-label="Edit bill entry"
                            className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await deleteBillEntry(uid, bill.id);
                              onToast('Bill entry deleted');
                            }}
                            aria-label="Delete bill entry"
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
      )}

      {/* Tab 2: Grouped Hisaab Strictly by Invoice Name */}
      {tab === 'byInvoice' && (
        <div className="space-y-3">
          {groups.length === 0 ? (
            <div className="p-10 text-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-sm text-slate-500">
              No Invoice Name summaries yet.
            </div>
          ) : (
            groups.map((grp) => {
              const isSelected = selectedInvoiceFilter === grp.invoiceName;
              return (
              <div
                key={grp.invoiceName}
                role="button"
                tabIndex={0}
                onClick={() =>
                  setSelectedInvoiceFilter((prev) =>
                    prev === grp.invoiceName ? 'all' : grp.invoiceName
                  )
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedInvoiceFilter((prev) =>
                      prev === grp.invoiceName ? 'all' : grp.invoiceName
                    );
                  }
                }}
                className={`p-5 rounded-xl border space-y-3 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-50/30 dark:bg-emerald-950/20 border-emerald-600 ring-1 ring-emerald-500/40'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-emerald-400 dark:hover:border-emerald-700'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      {grp.invoiceName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {grp.billCount} bills · {formatMT(grp.totalMT)}
                      {isSelected ? ' · Selected above' : ' · Click for top hisaab'}
                    </p>
                  </div>
                  <div
                    className="flex flex-wrap items-center gap-2"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => openGroupCashModal('receive', grp)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer"
                    >
                      <ArrowDownLeft className="w-3 h-3" />
                      Receive
                    </button>
                    <button
                      type="button"
                      onClick={() => openGroupCashModal('payment', grp)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-amber-400 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 cursor-pointer"
                    >
                      <ArrowUpRight className="w-3 h-3" />
                      Payment
                    </button>
                    <button
                      type="button"
                      onClick={() => handleExportCSV(grp.bills, grp.invoiceName)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPrintGroupName(grp.invoiceName);
                        setTimeout(() => window.print(), 150);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 cursor-pointer"
                    >
                      <Printer className="w-3 h-3" />
                      PDF / Print
                    </button>
                  </div>
                </div>

                {/* Bill Breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <div className="text-slate-500">Invoice Total</div>
                    <div className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {formatINRFixed(grp.grandTotal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Basic Value</div>
                    <div className="font-mono font-semibold mt-0.5">{formatINRFixed(grp.taxableTotal)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Commission</div>
                    <div className="font-mono font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
                      {formatINRFixed(grp.commissionTotal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">TCS</div>
                    <div className="font-mono font-semibold mt-0.5">{formatINRFixed(grp.tcsTotal)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Cash dena</div>
                    <div
                      className={`font-mono font-bold mt-0.5 ${
                        grp.cashToGiveTotal < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    >
                      {formatINRFixed(grp.cashToGiveTotal)}
                    </div>
                  </div>
                </div>

                {/* Separate Receive vs Payment Adjustments */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-slate-500">Receive vs Tax Invoice Value</div>
                      <div className="font-mono mt-0.5 text-emerald-700 dark:text-emerald-400 font-semibold">
                        Rec: {formatINRFixed(grp.receivedTotal)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-500">Inv. Baki</div>
                      <div
                        className={`font-mono font-bold mt-0.5 ${
                          grp.invBalanceTotal > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatINRFixed(grp.invBalanceTotal)}
                      </div>
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-slate-500">Payment vs Cash dena</div>
                      <div className="font-mono mt-0.5 text-slate-900 dark:text-slate-100 font-semibold">
                        Paid: {formatINRFixed(grp.paidTotal)}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] text-slate-500">Cash Baki</div>
                      <div
                        className={`font-mono font-bold mt-0.5 ${
                          grp.cashBalanceTotal < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : grp.cashBalanceTotal > 0
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }`}
                      >
                        {formatINRFixed(grp.cashBalanceTotal)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              );
            })
          )}
        </div>
      )}

      {/* Hidden Print Sheet for Invoice-Name Hisaab PDF */}
      {activePrintGroup && (
        <div className="hidden print-only print-sheet p-8 bg-white text-slate-900">
          <div className="border-b-2 border-slate-900 pb-4 mb-5 flex justify-between">
            <div>
              <h1 className="font-display text-2xl font-bold uppercase">
                {profile.businessName || 'MAA TARA TRADER'}
              </h1>
              <p className="text-xs text-slate-600">
                {profile.tagline || 'Coal Trading & Depot Accounting'}
              </p>
              {profile.gstin && <p className="text-xs font-mono">GSTIN: {profile.gstin}</p>}
            </div>
            <div className="text-right text-xs">
              <div className="font-bold">Invoice-Name Hisaab</div>
              <div className="font-semibold text-sm">{activePrintGroup.invoiceName}</div>
              <div>Date: {formatDateShort(todayISO())}</div>
            </div>
          </div>
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-400">
                <th className="text-left py-2">Date</th>
                <th className="text-left py-2">Tax Inv No</th>
                <th className="text-right py-2">Qty (MT)</th>
                <th className="text-right py-2">Invoice Value</th>
                <th className="text-right py-2">Basic</th>
                <th className="text-right py-2">Comm.</th>
                <th className="text-right py-2">TCS</th>
                <th className="text-right py-2">Cash dena</th>
              </tr>
            </thead>
            <tbody>
              {activePrintGroup.bills.map((b) => {
                const commAmt = getBillCommissionAmount(b);
                const cashDena = getBillCashToGiveAmount(b);
                return (
                  <tr key={b.id} className="border-b border-slate-200">
                    <td className="py-2">{formatDateShort(b.date)}</td>
                    <td className="py-2 font-mono">{b.taxInvoiceNo}</td>
                    <td className="py-2 text-right font-mono">{b.quantityMT.toFixed(2)}</td>
                    <td className="py-2 text-right font-mono font-semibold">
                      {formatINRFixed(b.grandTotal)}
                    </td>
                    <td className="py-2 text-right font-mono">{formatINRFixed(b.taxableAmount)}</td>
                    <td className="py-2 text-right font-mono">
                      {(b.commissionRate || 0) > 0
                        ? `${formatINRFixed(commAmt)} (${b.commissionRate}%)`
                        : '—'}
                    </td>
                    <td className="py-2 text-right font-mono">
                      {formatINRFixed(b.tcsAmount)} ({b.tcsRate}%)
                    </td>
                    <td className="py-2 text-right font-mono font-semibold">
                      {formatINRFixed(cashDena)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-900 font-bold">
                <td colSpan={2} className="py-2">
                  Total ({activePrintGroup.billCount} bills)
                </td>
                <td className="py-2 text-right font-mono">{activePrintGroup.totalMT.toFixed(2)}</td>
                <td className="py-2 text-right font-mono">
                  {formatINRFixed(activePrintGroup.grandTotal)}
                </td>
                <td className="py-2 text-right font-mono">
                  {formatINRFixed(activePrintGroup.taxableTotal)}
                </td>
                <td className="py-2 text-right font-mono">
                  {formatINRFixed(activePrintGroup.commissionTotal)}
                </td>
                <td className="py-2 text-right font-mono">
                  {formatINRFixed(activePrintGroup.tcsTotal)}
                </td>
                <td className="py-2 text-right font-mono">
                  {formatINRFixed(activePrintGroup.cashToGiveTotal)}
                </td>
              </tr>
            </tfoot>
          </table>

          <div className="mt-6 grid grid-cols-2 gap-4 text-xs border-t border-slate-300 pt-4">
            <div className="space-y-1">
              <div className="font-bold">Tax Invoice Value Adjustment</div>
              <div className="flex justify-between">
                <span>Invoice Total:</span>
                <span className="font-mono">{formatINRFixed(activePrintGroup.grandTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Received:</span>
                <span className="font-mono">− {formatINRFixed(activePrintGroup.receivedTotal)}</span>
              </div>
              <div className="flex justify-between font-bold border-t border-slate-300 pt-1">
                <span>Inv. Baki:</span>
                <span className="font-mono">{formatINRFixed(activePrintGroup.invBalanceTotal)}</span>
              </div>
            </div>
            <div className="space-y-1">
              <div className="font-bold">Cash dena Adjustment</div>
              <div className="flex justify-between">
                <span>Cash dena:</span>
                <span className="font-mono">{formatINRFixed(activePrintGroup.cashToGiveTotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Paid:</span>
                <span className="font-mono">− {formatINRFixed(activePrintGroup.paidTotal)}</span>
              </div>
              <div className="flex justify-between font-bold border-t border-slate-300 pt-1">
                <span>Cash Baki:</span>
                <span className="font-mono">{formatINRFixed(activePrintGroup.cashBalanceTotal)}</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Bill Entry Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Bill Entry' : 'New Bill Entry'}
        subtitle="Receive adjusts Tax Invoice Value; Payment adjusts Cash dena."
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Tax Invoice No. *</label>
              <input
                type="text"
                required
                list="sale-invoice-nos"
                maxLength={60}
                value={taxInvoiceNo}
                onChange={(e) => handleTaxInvoiceNoChange(e.target.value)}
                placeholder="e.g. INV-9564"
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <datalist id="sale-invoice-nos">
                {saleTrades.map((st) => (
                  <option key={st.id} value={st.slipNo}>
                    {st.slipNo} — {formatMT(st.quantityMT)}
                  </option>
                ))}
              </datalist>
              {matchedSaleTrade && (
                <p className="text-[11px] text-slate-500 mt-1">
                  Sale entry party (reference only):{' '}
                  <span className="font-medium">{matchedSaleTrade.partyName}</span>
                </p>
              )}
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

          <div>
            <label className="block text-xs font-medium mb-1">
              Invoice Name * (Name printed on Tax Invoice)
            </label>
            <input
              type="text"
              required
              list="saved-invoice-names"
              maxLength={120}
              value={invoiceName}
              onChange={(e) => setInvoiceName(e.target.value)}
              placeholder="Type new or pick saved Invoice Name"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <datalist id="saved-invoice-names">
              {savedInvoiceNames.map((name) => (
                <option key={name} value={name} />
              ))}
            </datalist>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">SO Number</label>
              <input
                type="text"
                maxLength={60}
                value={soNumber}
                onChange={(e) => setSoNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Colliery</label>
              <input
                type="text"
                maxLength={100}
                value={colliery}
                onChange={(e) => setColliery(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Qty (MT)</label>
              <input
                type="number"
                step="0.001"
                min="0"
                value={quantityMT}
                onChange={(e) => setQuantityMT(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          {/* Total Invoice Value FIRST (Rate & GST removed per request) */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Invoice Total Value (₹) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={invoiceTotalValue}
                onChange={(e) => {
                  setInvoiceTotalValue(e.target.value);
                  setTcsAmountManual(null);
                }}
                placeholder="e.g. 617635.20"
                className="w-full px-3 py-2 text-sm font-mono font-semibold tabular-nums rounded-lg border border-emerald-400 dark:border-emerald-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Basic Value (₹) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={basicValue}
                onChange={(e) => setBasicValue(e.target.value)}
                placeholder="e.g. 582400"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          {/* Commission % (changeable, on Basic Value) */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Commission % (Changeable)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={commissionRate}
                onChange={(e) => setCommissionRate(e.target.value)}
                placeholder="e.g. 2"
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Basic × Commission (₹)</label>
              <input
                type="text"
                readOnly
                value={formatINRFixed(calc.commAmt)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-amber-700 dark:text-amber-400 font-semibold"
              />
            </div>
          </div>

          {/* TCS % (changeable — NOT locked) */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">TCS % (Changeable)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={tcsRate}
                onChange={(e) => {
                  setTcsRate(e.target.value);
                  setTcsAmountManual(null);
                }}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">TCS Amount (₹)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={tcsAmountManual !== null ? tcsAmountManual : String(calc.tcsAmt)}
                onChange={(e) => setTcsAmountManual(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>

          <p className="text-[11px] text-slate-500 -mt-2">
            Formula: Invoice Total Value − (Basic Value × Commission %) − TCS = Cash dena
          </p>

          {/* Upload Tax Invoice Copy (PDF or Photo) */}
          <div className="p-3.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-medium flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-slate-500" />
                  <span>Tax Invoice Copy (PDF or Photo)</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                  {pendingCopy
                    ? `Selected: ${pendingCopy.fileName}`
                    : editing?.copyFileName
                    ? `Attached: ${editing.copyFileName}`
                    : matchedExistingCopy
                    ? `Auto-attach existing copy: ${matchedExistingCopy.fileName}`
                    : 'Upload PDF (<500 KB) or photo (auto-compressed)'}
                </p>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 cursor-pointer shrink-0">
                <Upload className="w-3.5 h-3.5" />
                Upload / Photo
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={handleFormFilePick}
                />
              </label>
            </div>
            {uploadErr && <p className="text-xs text-rose-600 mt-2">{uploadErr}</p>}
          </div>

          {/* Calculation Preview */}
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs grid grid-cols-2 sm:grid-cols-5 gap-2.5">
            <div>
              <div className="text-slate-500">Invoice Total Value</div>
              <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                {formatINRFixed(calc.invTotal)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Basic Value</div>
              <div className="font-mono font-medium">{formatINRFixed(calc.basic)}</div>
            </div>
            <div>
              <div className="text-slate-500">Commission ({calc.commR}%)</div>
              <div className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                − {formatINRFixed(calc.commAmt)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">TCS ({calc.tcsR}%)</div>
              <div className="font-mono font-medium">− {formatINRFixed(calc.tcsAmt)}</div>
            </div>
            <div>
              <div className="text-slate-500">Cash dena</div>
              <div
                className={`font-mono font-bold text-sm ${
                  calc.cashToGive < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {formatINRFixed(calc.cashToGive)}
              </div>
            </div>
          </div>

          {/* Read-only linked adjustment status when editing */}
          {editingAdj && (editingAdj.received > 0 || editingAdj.paid > 0) && (
            <div className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] grid grid-cols-2 gap-3">
              <div>
                <div className="text-slate-500">Invoice Received</div>
                <div className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                  {formatINRFixed(editingAdj.received)} (Baki {formatINRFixed(calc.invTotal - editingAdj.received)})
                </div>
              </div>
              <div>
                <div className="text-slate-500">Cash Paid</div>
                <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                  {formatINRFixed(editingAdj.paid)} (Baki {formatINRFixed(calc.cashToGive - editingAdj.paid)})
                </div>
              </div>
            </div>
          )}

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
              className="px-5 py-2 text-sm font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Update Bill Entry' : 'Save Bill Entry'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Quick Receive / Payment Modal */}
      <Modal
        open={Boolean(cashModal)}
        onClose={() => setCashModal(null)}
        title={
          cashModal?.type === 'receive'
            ? `Receive — ${cashModal.taxInvoiceNo || cashModal.invoiceName}`
            : `Payment — ${cashModal?.taxInvoiceNo || cashModal?.invoiceName || ''}`
        }
        subtitle={
          cashModal?.type === 'receive'
            ? 'Adjusts against Tax Invoice Value (saved in Cash ledger)'
            : 'Adjusts against Cash dena (saved in Cash ledger)'
        }
        maxWidth="max-w-md"
      >
        {cashModal && (
          <form onSubmit={handleSaveCash} className="space-y-4">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs grid grid-cols-3 gap-2">
              <div>
                <div className="text-slate-500">{cashModal.targetLabel}</div>
                <div className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                  {formatINRFixed(cashModal.targetAmount)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">
                  {cashModal.type === 'receive' ? 'Received' : 'Paid'}
                </div>
                <div className="font-mono font-semibold mt-0.5">
                  {formatINRFixed(cashModal.alreadyDone)}
                </div>
              </div>
              <div className="text-right">
                <div className="text-slate-500">Current Baki</div>
                <div
                  className={`font-mono font-bold mt-0.5 ${
                    cashModal.remaining > 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {formatINRFixed(cashModal.remaining)}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Amount (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={cashAmount}
                  onChange={(e) => setCashAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Date *</label>
                <input
                  type="date"
                  required
                  value={cashDate}
                  onChange={(e) => setCashDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Payment Mode</label>
                <select
                  value={cashMode}
                  onChange={(e) => setCashMode(e.target.value as PaymentMode)}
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
                <label className="block text-xs font-medium mb-1">Note (Optional)</label>
                <input
                  type="text"
                  maxLength={300}
                  value={cashNote}
                  onChange={(e) => setCashNote(e.target.value)}
                  placeholder="UTR / ref note"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="text-[11px] text-slate-500">
              After saving, Baki will be:{' '}
              <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                {formatINRFixed(Math.round((cashModal.remaining - (Number(cashAmount) || 0)) * 100) / 100)}
              </span>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCashModal(null)}
                className="px-4 py-2 text-sm rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCash}
                className={`px-5 py-2 text-sm font-medium rounded-lg text-white cursor-pointer disabled:opacity-60 ${
                  cashModal.type === 'receive'
                    ? 'bg-emerald-700 hover:bg-emerald-800'
                    : 'bg-slate-900 hover:bg-slate-800 dark:bg-amber-700 dark:hover:bg-amber-800'
                }`}
              >
                {savingCash
                  ? 'Saving...'
                  : cashModal.type === 'receive'
                  ? 'Save Receive'
                  : 'Save Payment'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Invoice Copy Preview Modal (Photo or PDF) */}
      <Modal
        open={Boolean(viewingCopy)}
        onClose={() => setViewingCopy(null)}
        title={`Invoice Copy — ${viewingCopy?.taxInvoiceNo || ''}`}
        subtitle={viewingCopy?.fileName}
        maxWidth="max-w-3xl"
      >
        {viewingCopy && (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50 dark:bg-slate-950 flex items-center justify-center min-h-[300px]">
              {viewingCopy.mimeType === 'application/pdf' ? (
                <iframe
                  src={viewingCopy.dataUrl}
                  title={viewingCopy.fileName}
                  className="w-full h-[65vh]"
                />
              ) : (
                <img
                  src={viewingCopy.dataUrl}
                  alt={viewingCopy.fileName}
                  className="max-h-[65vh] w-auto object-contain"
                />
              )}
            </div>
            <div className="flex justify-end">
              <a
                href={viewingCopy.dataUrl}
                download={viewingCopy.fileName}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
              >
                <Download className="w-3.5 h-3.5" />
                Download Copy
              </a>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
