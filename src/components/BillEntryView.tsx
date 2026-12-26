import { useMemo, useRef, useState } from 'react';
import {
  Download,
  Edit2,
  Eye,
  FileText,
  Lock,
  Plus,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  BillEntry,
  BusinessProfile,
  CoalTrade,
  InvoiceCopy,
} from '../types/hisaab';
import { computeInvoiceNameGroups } from '../lib/coalCalc';
import {
  attachInvoiceCopyToBill,
  deleteBillEntry,
  fetchInvoiceCopy,
  saveBillEntry,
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
  invoiceCopies: InvoiceCopy[];
  onToast: (msg: string) => void;
}

export function BillEntryView({
  uid,
  profile,
  billEntries,
  trades,
  invoiceCopies,
  onToast,
}: BillEntryViewProps) {
  const [tab, setTab] = useState<'entries' | 'byInvoice'>('entries');
  const [selectedInvoiceFilter, setSelectedInvoiceFilter] = useState<string>('all');

  // Form Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BillEntry | null>(null);
  const [taxInvoiceNo, setTaxInvoiceNo] = useState('');
  const [invoiceName, setInvoiceName] = useState('');
  const [date, setDate] = useState(todayISO());
  const [soNumber, setSoNumber] = useState('');
  const [colliery, setColliery] = useState('');
  const [quantityMT, setQuantityMT] = useState('');
  const [ratePerMT, setRatePerMT] = useState('');
  const [gstRate, setGstRate] = useState(String(profile.defaultGstRate ?? 5));
  const [tcsRate, setTcsRate] = useState(String(profile.defaultTcsRate ?? 1));
  const [tcsAmountManual, setTcsAmountManual] = useState('0');
  const [commissionRate, setCommissionRate] = useState('0');
  const [note, setNote] = useState('');
  const [pendingCopy, setPendingCopy] = useState<PreparedCopy | null>(null);
  const [uploadErr, setUploadErr] = useState('');
  const [saving, setSaving] = useState(false);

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

  // Match linked Sale trade strictly by taxInvoiceNo
  const matchedSaleTrade = useMemo(() => {
    const key = taxInvoiceNo.trim().toLowerCase();
    if (!key) return null;
    return saleTrades.find((t) => t.slipNo.trim().toLowerCase() === key) || null;
  }, [saleTrades, taxInvoiceNo]);

  // Match previously uploaded copy for auto-attachment
  const matchedExistingCopy = useMemo(() => {
    const key = taxInvoiceNo.trim().toLowerCase();
    if (!key) return null;
    return invoiceCopies.find((c) => c.taxInvoiceNo.trim().toLowerCase() === key) || null;
  }, [invoiceCopies, taxInvoiceNo]);

  const groups = useMemo(() => computeInvoiceNameGroups(billEntries), [billEntries]);

  const filteredBills = useMemo(
    () =>
      billEntries
        .filter((b) => selectedInvoiceFilter === 'all' || b.invoiceName === selectedInvoiceFilter)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [billEntries, selectedInvoiceFilter]
  );

  const calc = useMemo(() => {
    const qty = Math.max(0, Number(quantityMT) || 0);
    const rate = Math.max(0, Number(ratePerMT) || 0);
    const taxable = Math.round(qty * rate * 100) / 100;
    const gstR = Math.max(0, Number(gstRate) || 0);
    const gst = Math.round(((taxable * gstR) / 100) * 100) / 100;
    // Locked TCS from linked Sale Tax Invoice when matched!
    const effTcsRate = matchedSaleTrade ? matchedSaleTrade.tcsRate : Math.max(0, Number(tcsRate) || 0);
    const effTcsAmount = matchedSaleTrade
      ? matchedSaleTrade.tcsAmount
      : Math.max(0, Number(tcsAmountManual) || 0);
    const grand = Math.round((taxable + gst + effTcsAmount) * 100) / 100;
    const commR = Math.min(100, Math.max(0, Number(commissionRate) || 0));
    const commissionAmount = Math.round(((taxable * commR) / 100) * 100) / 100;
    const cashToGive = commR > 0 ? Math.round((commissionAmount - effTcsAmount) * 100) / 100 : 0;
    return { taxable, gst, effTcsRate, effTcsAmount, grand, commR, commissionAmount, cashToGive };
  }, [quantityMT, ratePerMT, gstRate, tcsRate, tcsAmountManual, commissionRate, matchedSaleTrade]);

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
      setQuantityMT(String(existing.quantityMT));
      setRatePerMT(String(existing.ratePerMT));
      setGstRate(String(existing.gstRate));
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
      setRatePerMT('');
      setGstRate(String(profile.defaultGstRate ?? 5));
      setTcsRate(String(profile.defaultTcsRate ?? 1));
      setTcsAmountManual('0');
      setCommissionRate('0');
      setNote('');
    }
    setModalOpen(true);
  };

  // Selecting/typing Tax Invoice No auto-fills trade numbers + TCS (NEVER fills Invoice Name!)
  const handleTaxInvoiceNoChange = (val: string) => {
    setTaxInvoiceNo(val);
    const key = val.trim().toLowerCase();
    const sale = saleTrades.find((t) => t.slipNo.trim().toLowerCase() === key);
    if (sale) {
      setDate(sale.date);
      setSoNumber(sale.soNumber || '');
      setColliery(sale.colliery || '');
      setQuantityMT(String(sale.quantityMT));
      setRatePerMT(String(sale.ratePerMT));
      setGstRate(String(sale.gstRate));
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
          ratePerMT: Number(ratePerMT) || 0,
          gstRate: Number(gstRate) || 0,
          tcsRate: calc.effTcsRate,
          tcsAmount: calc.effTcsAmount,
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

  const getBillCashToGive = (b: BillEntry) =>
    b.cashToGive !== undefined
      ? b.cashToGive
      : (b.commissionRate || 0) > 0
      ? Math.round(((b.commissionAmount || 0) - b.tcsAmount) * 100) / 100
      : 0;

  const handleExportCSV = (rowsToExport: BillEntry[], suffix = 'all') => {
    downloadCSV(
      `maa-tara-trader-bills-${suffix.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`,
      ['Date', 'Tax Invoice No', 'Invoice Name', 'Sale Party (Ref)', 'SO No', 'Colliery', 'Qty MT', 'Rate/MT', 'Basic (Taxable)', 'GST', 'TCS%', 'TCS Amt', 'Total Tax Inv Value', 'Custom %', 'Comm on Basic', 'Cash Dena (Comm - TCS)'],
      rowsToExport.map((b) => {
        const commAmt = b.commissionAmount || 0;
        const cashDena = getBillCashToGive(b);
        return [
          b.date,
          b.taxInvoiceNo,
          b.invoiceName,
          b.linkedPartyName || '',
          b.soNumber || '',
          b.colliery || '',
          b.quantityMT,
          b.ratePerMT,
          b.taxableAmount,
          b.gstAmount,
          b.tcsRate,
          b.tcsAmount,
          b.grandTotal,
          b.commissionRate || 0,
          commAmt,
          cashDena,
        ];
      })
    );
  };

  const activePrintGroup = useMemo(
    () => groups.find((g) => g.invoiceName === printGroupName) || null,
    [groups, printGroupName]
  );

  return (
    <div className="space-y-4">
      {/* Hidden shared file input for quick row Upload */}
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
            Tax invoice copies (PDF/Photo), independent Invoice Name & auto-synced TCS from Sale invoices.
            Payments/receipts are tracked separately in Cash.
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

        {tab === 'entries' && savedInvoiceNames.length > 0 && (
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

      {/* Tab 1: Entries Table with Copy Column (Upload / View) */}
      {tab === 'entries' && (
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50 text-[11px] text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="text-left font-medium px-4 py-2.5 whitespace-nowrap">Date / Tax Inv No</th>
                  <th className="text-left font-medium px-3 py-2.5">Invoice Name</th>
                  <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">Qty</th>
                  <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">TCS (Synced)</th>
                  <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">Comm. (Basic)</th>
                  <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">Total Inv.</th>
                  <th className="text-right font-medium px-3 py-2.5 whitespace-nowrap">Cash dena</th>
                  <th className="text-center font-medium px-3 py-2.5 whitespace-nowrap">Copy</th>
                  <th className="text-right font-medium px-3 py-2.5 w-16"></th>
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
                    const cashDena = getBillCashToGive(bill);
                    const hasComm = (bill.commissionRate || 0) > 0;
                    return (
                    <tr key={bill.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {bill.taxInvoiceNo}
                        </div>
                        <div className="text-[11px] text-slate-500">{formatDateShort(bill.date)}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {bill.invoiceName}
                        </div>
                        {bill.linkedPartyName && (
                          <div className="text-[11px] text-slate-500">
                            Sale ref: {bill.linkedPartyName}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {formatMT(bill.quantityMT)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatINRFixed(bill.tcsAmount)} ({bill.tcsRate}%)
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums text-[11px] text-amber-700 dark:text-amber-400 whitespace-nowrap">
                        {hasComm ? (
                          <>
                            <div>{formatINRFixed(bill.commissionAmount || 0)}</div>
                            <div className="text-[10px] text-slate-500">
                              {bill.commissionRate}% of Basic
                            </div>
                          </>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap font-semibold text-slate-900 dark:text-slate-100">
                        {formatINRFixed(bill.grandTotal)}
                      </td>
                      <td className={`px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap font-semibold ${
                        !hasComm
                          ? 'text-slate-400'
                          : cashDena < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }`}>
                        {hasComm ? formatINRFixed(cashDena) : '—'}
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
            groups.map((grp) => (
              <div
                key={grp.invoiceName}
                className="p-5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                      {grp.invoiceName}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {grp.billCount} bills · {formatMT(grp.totalMT)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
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
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <div>
                    <div className="text-slate-500">Basic (Taxable)</div>
                    <div className="font-mono font-semibold mt-0.5">{formatINRFixed(grp.taxableTotal)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">GST</div>
                    <div className="font-mono font-semibold mt-0.5">{formatINRFixed(grp.gstTotal)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">TCS</div>
                    <div className="font-mono font-semibold mt-0.5">{formatINRFixed(grp.tcsTotal)}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Total Tax Inv.</div>
                    <div className="font-mono font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {formatINRFixed(grp.grandTotal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Comm. (Basic)</div>
                    <div className="font-mono font-semibold text-amber-700 dark:text-amber-400 mt-0.5">
                      {formatINRFixed(grp.commissionTotal)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Cash dena (Comm−TCS)</div>
                    <div className={`font-mono font-bold mt-0.5 ${grp.cashToGiveTotal < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                      {formatINRFixed(grp.cashToGiveTotal)}
                    </div>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Hidden Print Sheet for Invoice-Name Hisaab PDF */}
      {activePrintGroup && (
        <div className="hidden print-only print-sheet p-8 bg-white text-slate-900">
          <div className="border-b-2 border-slate-900 pb-4 mb-5 flex justify-between">
            <div>
              <h1 className="font-display text-2xl font-bold uppercase">{profile.businessName || 'MAA TARA TRADER'}</h1>
              <p className="text-xs text-slate-600">{profile.tagline || 'Coal Trading & Depot Accounting'}</p>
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
                <th className="text-right py-2">Taxable</th>
                <th className="text-right py-2">GST</th>
                <th className="text-right py-2">TCS</th>
                <th className="text-right py-2">Total Inv.</th>
                <th className="text-right py-2">Comm.</th>
                <th className="text-right py-2">Cash dena</th>
              </tr>
            </thead>
            <tbody>
              {activePrintGroup.bills.map((b) => {
                const commAmt = b.commissionAmount || 0;
                const cashDena = getBillCashToGive(b);
                const hasComm = (b.commissionRate || 0) > 0;
                return (
                  <tr key={b.id} className="border-b border-slate-200">
                    <td className="py-2">{formatDateShort(b.date)}</td>
                    <td className="py-2 font-mono">{b.taxInvoiceNo}</td>
                    <td className="py-2 text-right font-mono">{b.quantityMT.toFixed(2)}</td>
                    <td className="py-2 text-right font-mono">{formatINRFixed(b.taxableAmount)}</td>
                    <td className="py-2 text-right font-mono">{formatINRFixed(b.gstAmount)}</td>
                    <td className="py-2 text-right font-mono">{formatINRFixed(b.tcsAmount)}</td>
                    <td className="py-2 text-right font-mono font-semibold">{formatINRFixed(b.grandTotal)}</td>
                    <td className="py-2 text-right font-mono">
                      {hasComm ? `${formatINRFixed(commAmt)} (${b.commissionRate || 0}%)` : '—'}
                    </td>
                    <td className="py-2 text-right font-mono font-semibold">
                      {hasComm ? formatINRFixed(cashDena) : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-900 font-bold">
                <td colSpan={2} className="py-2">Total ({activePrintGroup.billCount} bills)</td>
                <td className="py-2 text-right font-mono">{activePrintGroup.totalMT.toFixed(2)}</td>
                <td className="py-2 text-right font-mono">{formatINRFixed(activePrintGroup.taxableTotal)}</td>
                <td className="py-2 text-right font-mono">{formatINRFixed(activePrintGroup.gstTotal)}</td>
                <td className="py-2 text-right font-mono">{formatINRFixed(activePrintGroup.tcsTotal)}</td>
                <td className="py-2 text-right font-mono">{formatINRFixed(activePrintGroup.grandTotal)}</td>
                <td className="py-2 text-right font-mono">{formatINRFixed(activePrintGroup.commissionTotal)}</td>
                <td className="py-2 text-right font-mono">{formatINRFixed(activePrintGroup.cashToGiveTotal)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}

      {/* Add / Edit Bill Entry Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Bill Entry' : 'New Bill Entry'}
        subtitle="Payments & receipts are entered separately in Cash tab."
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
                  Sale entry party (reference only): <span className="font-medium">{matchedSaleTrade.partyName}</span>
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
          </div>

          <div className="grid grid-cols-3 gap-3">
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
            <div>
              <label className="block text-xs font-medium mb-1">Rate (₹/MT)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={ratePerMT}
                onChange={(e) => setRatePerMT(e.target.value)}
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
          </div>

          {/* TCS Fields — LOCKED when synced to a Sale Tax Invoice */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="flex items-center gap-1 text-xs font-medium mb-1">
                <span>TCS %</span>
                {matchedSaleTrade && <Lock className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="50"
                readOnly={Boolean(matchedSaleTrade)}
                value={String(calc.effTcsRate)}
                onChange={(e) => setTcsRate(e.target.value)}
                className={`w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border ${
                  matchedSaleTrade
                    ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700'
                }`}
              />
            </div>
            <div>
              <label className="flex items-center gap-1 text-xs font-medium mb-1">
                <span>TCS Amount (₹)</span>
                {matchedSaleTrade && <Lock className="w-3 h-3 text-emerald-700 dark:text-emerald-400" />}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                readOnly={Boolean(matchedSaleTrade)}
                value={String(calc.effTcsAmount)}
                onChange={(e) => setTcsAmountManual(e.target.value)}
                className={`w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border ${
                  matchedSaleTrade
                    ? 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    : 'bg-white dark:bg-slate-950 border-slate-300 dark:border-slate-700'
                }`}
              />
            </div>
          </div>
          {matchedSaleTrade && (
            <p className="text-[11px] text-emerald-700 dark:text-emerald-400 -mt-2">
              TCS locked & synced from linked Sale Tax Invoice ({matchedSaleTrade.slipNo}). Edit TCS in Trades to update both.
            </p>
          )}

          {/* Custom Percentage on Basic Amount -> Cash dena = (Basic × Custom %) − TCS */}
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Custom % (on Basic)</label>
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
              <label className="block text-xs font-medium mb-1">% on Basic (₹)</label>
              <input
                type="text"
                readOnly
                value={formatINRFixed(calc.commissionAmount)}
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-amber-700 dark:text-amber-400 font-medium"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Cash dena (₹)</label>
              <input
                type="text"
                readOnly
                value={calc.commR > 0 ? formatINRFixed(calc.cashToGive) : '—'}
                className={`w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 font-bold ${
                  calc.cashToGive < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-700 dark:text-emerald-400'
                }`}
              />
            </div>
          </div>
          <p className="text-[11px] text-slate-500 -mt-2">
            Formula: (Basic Amount × Custom %) − TCS = Cash dena (sirf Bill Entry par lagu, Sales/Purchase par nahi).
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
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <div>
              <div className="text-slate-500">Basic (Taxable)</div>
              <div className="font-mono font-medium">{formatINRFixed(calc.taxable)}</div>
            </div>
            <div>
              <div className="text-slate-500">GST</div>
              <div className="font-mono font-medium">{formatINRFixed(calc.gst)}</div>
            </div>
            <div>
              <div className="text-slate-500">TCS</div>
              <div className="font-mono font-medium">{formatINRFixed(calc.effTcsAmount)}</div>
            </div>
            <div>
              <div className="text-slate-500">Total Tax Inv.</div>
              <div className="font-mono font-bold text-slate-900 dark:text-slate-100">
                {formatINRFixed(calc.grand)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">{calc.commR}% of Basic</div>
              <div className="font-mono font-semibold text-amber-700 dark:text-amber-400">
                {formatINRFixed(calc.commissionAmount)}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Cash dena (Comm−TCS)</div>
              <div className={`font-mono font-bold ${calc.cashToGive < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-700 dark:text-emerald-400'}`}>
                {calc.commR > 0 ? formatINRFixed(calc.cashToGive) : '—'}
              </div>
            </div>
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
              className="px-5 py-2 text-sm font-medium rounded-lg bg-emerald-700 text-white hover:bg-emerald-800 cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Saving...' : editing ? 'Update Bill Entry' : 'Save Bill Entry'}
            </button>
          </div>
        </form>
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
