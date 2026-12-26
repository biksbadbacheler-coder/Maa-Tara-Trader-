import {
  cleanText,
  DATE_REGEX,
  LIMITS,
  safeMT,
  safeNum,
  type BillEntry,
  type BusinessProfile,
  type CashEntryType,
  type CashPaymentEntry,
  type CoalTrade,
  type InvoiceCopy,
  type OpeningType,
  type PartyType,
  type PaymentMode,
  type TradeParty,
  type TradeType,
} from '../types/hisaab';
import { todayISO } from './format';
import type { PreparedCopy } from './fileUpload';

const KEYS = {
  profile: 'mtt_coal_v1_profile',
  trades: 'mtt_coal_v1_trades',
  bills: 'mtt_coal_v1_bills',
  copiesMeta: 'mtt_coal_v1_copies_meta',
  parties: 'mtt_coal_v1_parties',
  cash: 'mtt_coal_v1_cash',
} as const;

const IDB_NAME = 'mtt_invoice_copies_db';
const IDB_STORE = 'copies';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    console.warn('Local storage write failed for', key);
  }
}

// =============================================================================
// Simple pub/sub so React stays instantly in sync with local storage writes
// =============================================================================
type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeStore(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

function emit(): void {
  listeners.forEach((fn) => fn());
}

// =============================================================================
// IndexedDB helper for uploaded Tax Invoice PDF/Photo copies
// (falls back to memory Map if IndexedDB is restricted)
// =============================================================================
const memoryCopies = new Map<string, InvoiceCopy>();

function openCopiesDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
}

async function idbPutCopy(copy: InvoiceCopy): Promise<void> {
  memoryCopies.set(copy.id, copy);
  try {
    const db = await openCopiesDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(copy);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // fallback stays in memoryCopies
  }
}

async function idbGetCopy(id: string): Promise<InvoiceCopy | null> {
  if (memoryCopies.has(id)) return memoryCopies.get(id) || null;
  try {
    const db = await openCopiesDb();
    const res = await new Promise<InvoiceCopy | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => resolve((req.result as InvoiceCopy) || null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (res) memoryCopies.set(res.id, res);
    return res;
  } catch {
    return null;
  }
}

// =============================================================================
// Snapshot Loaders
// =============================================================================
const DEFAULT_PROFILE: BusinessProfile = {
  ownerId: 'local',
  businessName: 'MAA TARA TRADER',
  tagline: 'Coal Trading & Depot Accounting',
  proprietorName: '',
  phone: '',
  address: '',
  gstin: '',
  upiId: '',
  defaultGstRate: 5,
  defaultTcsRate: 1,
  sampleSeeded: false,
};

export function loadLocalState() {
  const savedProfile = readJson<Partial<BusinessProfile> | null>(KEYS.profile, null);
  const profile: BusinessProfile = {
    ...DEFAULT_PROFILE,
    ...(savedProfile || {}),
    ownerId: 'local',
    businessName: savedProfile?.businessName || 'MAA TARA TRADER',
    tagline: savedProfile?.tagline || 'Coal Trading & Depot Accounting',
  };
  if (!savedProfile) {
    writeJson(KEYS.profile, profile);
  }
  return {
    profile,
    trades: readJson<CoalTrade[]>(KEYS.trades, []),
    billEntries: readJson<BillEntry[]>(KEYS.bills, []),
    invoiceCopies: readJson<InvoiceCopy[]>(KEYS.copiesMeta, []),
    parties: readJson<TradeParty[]>(KEYS.parties, []),
    cashEntries: readJson<CashPaymentEntry[]>(KEYS.cash, []),
  };
}

export async function ensureBusinessProfile(_uid?: string): Promise<BusinessProfile> {
  return loadLocalState().profile;
}

export async function saveBusinessProfile(
  _uid: string,
  input: {
    businessName: string;
    tagline: string;
    proprietorName: string;
    phone: string;
    address: string;
    gstin: string;
    upiId: string;
    defaultGstRate: number;
    defaultTcsRate: number;
  }
): Promise<void> {
  const current = loadLocalState().profile;
  const next: BusinessProfile = {
    ...current,
    businessName: cleanText(input.businessName, LIMITS.businessName) || 'MAA TARA TRADER',
    tagline: cleanText(input.tagline, LIMITS.tagline) || 'Coal Trading & Depot Accounting',
    proprietorName: cleanText(input.proprietorName, LIMITS.proprietorName),
    phone: cleanText(input.phone, LIMITS.phone),
    address: cleanText(input.address, LIMITS.address),
    gstin: cleanText(input.gstin, LIMITS.gstin).toUpperCase(),
    upiId: cleanText(input.upiId, LIMITS.upiId),
    defaultGstRate: safeNum(input.defaultGstRate, 0, 100),
    defaultTcsRate: safeNum(input.defaultTcsRate, 0, 50),
  };
  writeJson(KEYS.profile, next);
  emit();
}

// =============================================================================
// Weighbridge Coal Trades (auto-syncs TCS changes to linked BillEntries)
// =============================================================================
export async function saveCoalTrade(
  _uid: string,
  input: {
    tradeType: TradeType;
    date: string;
    slipNo: string;
    soNumber?: string;
    colliery?: string;
    partyId?: string;
    partyName: string;
    truckNo?: string;
    quantityMT: number;
    ratePerMT: number;
    gstRate: number;
    cessAmount?: number;
    tcsRate: number;
    tcsAmountOverride?: number | null;
    note?: string;
  },
  existingTrade?: CoalTrade,
  _linkedBills: BillEntry[] = []
): Promise<string> {
  const tradeId = existingTrade?.id || makeId('trd');
  const quantityMT = safeMT(input.quantityMT);
  if (quantityMT <= 0) throw new Error('Quantity (MT) must be greater than 0.');
  const ratePerMT = safeNum(input.ratePerMT, 0, 10_000_000);
  const taxableAmount = safeNum(quantityMT * ratePerMT);
  const gstRate = safeNum(input.gstRate, 0, 100);
  const gstAmount = safeNum((taxableAmount * gstRate) / 100);
  const cessAmount = safeNum(input.cessAmount || 0);
  const tcsRate = safeNum(input.tcsRate, 0, 50);
  const tcsAmount =
    input.tcsAmountOverride !== undefined && input.tcsAmountOverride !== null
      ? safeNum(input.tcsAmountOverride)
      : safeNum(((taxableAmount + gstAmount + cessAmount) * tcsRate) / 100);
  const totalAmount = safeNum(taxableAmount + gstAmount + cessAmount + tcsAmount);
  const date = DATE_REGEX.test(input.date) ? input.date : todayISO();
  const slipNo = cleanText(input.slipNo, LIMITS.slipNo) || tradeId.slice(-6).toUpperCase();

  const record: CoalTrade = {
    id: tradeId,
    ownerId: 'local',
    tradeType: input.tradeType,
    date,
    slipNo,
    soNumber: cleanText(input.soNumber, LIMITS.soNumber),
    colliery: cleanText(input.colliery, LIMITS.colliery),
    partyId: cleanText(input.partyId, 128),
    partyName: cleanText(input.partyName, LIMITS.partyName) || 'Cash Party',
    truckNo: cleanText(input.truckNo, LIMITS.truckNo).toUpperCase(),
    quantityMT,
    ratePerMT,
    taxableAmount,
    gstRate,
    gstAmount,
    cessAmount,
    tcsRate,
    tcsAmount,
    totalAmount,
    note: cleanText(input.note, LIMITS.note),
  };

  const allTrades = readJson<CoalTrade[]>(KEYS.trades, []);
  const nextTrades = existingTrade
    ? allTrades.map((t) => (t.id === tradeId ? record : t))
    : [record, ...allTrades];
  writeJson(KEYS.trades, nextTrades);

  // Sync exact TCS (% and Amount) to any linked BillEntry
  if (existingTrade && input.tradeType === 'sale') {
    const allBills = readJson<BillEntry[]>(KEYS.bills, []);
    let changed = false;
    const nextBills = allBills.map((b) => {
      if (
        b.linkedTradeId === tradeId ||
        b.taxInvoiceNo.trim().toLowerCase() === slipNo.toLowerCase()
      ) {
        changed = true;
        const nextGrand = safeNum(b.taxableAmount + b.gstAmount + tcsAmount);
        const commRate = safeNum(b.commissionRate || 0, 0, 100);
        const nextCommAmount =
          commRate > 0 ? safeNum((b.taxableAmount * commRate) / 100) : 0;
        const nextCashToGive =
          commRate > 0 ? Math.round((nextCommAmount - tcsAmount) * 100) / 100 : 0;
        return {
          ...b,
          tcsRate,
          tcsAmount,
          grandTotal: nextGrand,
          commissionAmount: nextCommAmount,
          cashToGive: nextCashToGive,
        };
      }
      return b;
    });
    if (changed) writeJson(KEYS.bills, nextBills);
  }

  emit();
  return tradeId;
}

export async function deleteCoalTrade(_uid: string, tradeId: string): Promise<void> {
  const allTrades = readJson<CoalTrade[]>(KEYS.trades, []);
  writeJson(
    KEYS.trades,
    allTrades.filter((t) => t.id !== tradeId)
  );
  emit();
}

// =============================================================================
// Bill Entries + Tax Invoice Copies (IndexedDB)
// =============================================================================
function upsertCopyMeta(meta: InvoiceCopy): void {
  const all = readJson<InvoiceCopy[]>(KEYS.copiesMeta, []);
  // Do NOT persist large dataUrl into localStorage metadata index
  const light: InvoiceCopy = { ...meta, dataUrl: '' };
  const exists = all.some((c) => c.id === meta.id);
  writeJson(
    KEYS.copiesMeta,
    exists ? all.map((c) => (c.id === meta.id ? light : c)) : [light, ...all]
  );
}

export async function saveBillEntry(
  _uid: string,
  input: {
    taxInvoiceNo: string;
    linkedTrade?: CoalTrade | null;
    invoiceName: string;
    date: string;
    soNumber?: string;
    colliery?: string;
    quantityMT: number;
    ratePerMT: number;
    gstRate: number;
    tcsRate: number;
    tcsAmount: number;
    commissionRate?: number;
    note?: string;
    existingCopy?: InvoiceCopy | null;
    newCopy?: PreparedCopy | null;
  },
  existingBill?: BillEntry
): Promise<string> {
  const billId = existingBill?.id || makeId('bil');
  const taxInvoiceNo = cleanText(input.taxInvoiceNo, LIMITS.slipNo);
  const invoiceName = cleanText(input.invoiceName, LIMITS.invoiceName);
  const date = DATE_REGEX.test(input.date) ? input.date : todayISO();

  const quantityMT = safeMT(input.quantityMT);
  const ratePerMT = safeNum(input.ratePerMT, 0, 10_000_000);
  const taxableAmount = safeNum(quantityMT * ratePerMT);
  const gstRate = safeNum(input.gstRate, 0, 100);
  const gstAmount = safeNum((taxableAmount * gstRate) / 100);

  const tcsRate = input.linkedTrade
    ? safeNum(input.linkedTrade.tcsRate, 0, 50)
    : safeNum(input.tcsRate, 0, 50);
  const tcsAmount = input.linkedTrade
    ? safeNum(input.linkedTrade.tcsAmount)
    : safeNum(input.tcsAmount);
  const grandTotal = safeNum(taxableAmount + gstAmount + tcsAmount);
  const commissionRate = safeNum(input.commissionRate ?? 0, 0, 100);
  const commissionAmount =
    commissionRate > 0 ? safeNum((taxableAmount * commissionRate) / 100) : 0;
  const cashToGive =
    commissionRate > 0 ? Math.round((commissionAmount - tcsAmount) * 100) / 100 : 0;

  let copyId = existingBill?.copyId || input.existingCopy?.id || '';
  let copyFileName = existingBill?.copyFileName || input.existingCopy?.fileName || '';
  let copyMimeType = existingBill?.copyMimeType || input.existingCopy?.mimeType || '';

  if (input.newCopy) {
    copyId = makeId('cpy');
    copyFileName = cleanText(input.newCopy.fileName, LIMITS.fileName);
    copyMimeType = cleanText(input.newCopy.mimeType, LIMITS.mimeType);
    const fullCopy: InvoiceCopy = {
      id: copyId,
      ownerId: 'local',
      taxInvoiceNo,
      fileName: copyFileName,
      mimeType: copyMimeType,
      dataUrl: input.newCopy.dataUrl,
      sizeBytes: Math.max(1, Math.floor(input.newCopy.sizeBytes)),
    };
    await idbPutCopy(fullCopy);
    upsertCopyMeta(fullCopy);
  }

  const record: BillEntry = {
    id: billId,
    ownerId: 'local',
    taxInvoiceNo,
    linkedTradeId: input.linkedTrade?.id || existingBill?.linkedTradeId || '',
    linkedPartyName: cleanText(
      input.linkedTrade?.partyName || existingBill?.linkedPartyName,
      LIMITS.partyName
    ),
    invoiceName,
    date,
    soNumber: cleanText(input.soNumber, LIMITS.soNumber),
    colliery: cleanText(input.colliery, LIMITS.colliery),
    quantityMT,
    ratePerMT,
    taxableAmount,
    gstRate,
    gstAmount,
    tcsRate,
    tcsAmount,
    grandTotal,
    commissionRate,
    commissionAmount,
    cashToGive,
    copyId,
    copyFileName,
    copyMimeType,
    note: cleanText(input.note, LIMITS.note),
  };

  const allBills = readJson<BillEntry[]>(KEYS.bills, []);
  const nextBills = existingBill
    ? allBills.map((b) => (b.id === billId ? record : b))
    : [record, ...allBills];
  writeJson(KEYS.bills, nextBills);
  emit();
  return billId;
}

export async function attachInvoiceCopyToBill(
  _uid: string,
  bill: BillEntry,
  copy: PreparedCopy
): Promise<string> {
  const copyId = makeId('cpy');
  const copyFileName = cleanText(copy.fileName, LIMITS.fileName);
  const copyMimeType = cleanText(copy.mimeType, LIMITS.mimeType);
  const fullCopy: InvoiceCopy = {
    id: copyId,
    ownerId: 'local',
    taxInvoiceNo: cleanText(bill.taxInvoiceNo, LIMITS.slipNo),
    fileName: copyFileName,
    mimeType: copyMimeType,
    dataUrl: copy.dataUrl,
    sizeBytes: Math.max(1, Math.floor(copy.sizeBytes)),
  };
  await idbPutCopy(fullCopy);
  upsertCopyMeta(fullCopy);

  const allBills = readJson<BillEntry[]>(KEYS.bills, []);
  writeJson(
    KEYS.bills,
    allBills.map((b) =>
      b.id === bill.id ? { ...b, copyId, copyFileName, copyMimeType } : b
    )
  );
  emit();
  return copyId;
}

export async function fetchInvoiceCopy(_uid: string, copyId: string): Promise<InvoiceCopy | null> {
  return idbGetCopy(copyId);
}

export async function deleteBillEntry(_uid: string, billId: string): Promise<void> {
  const allBills = readJson<BillEntry[]>(KEYS.bills, []);
  writeJson(
    KEYS.bills,
    allBills.filter((b) => b.id !== billId)
  );
  emit();
}

// =============================================================================
// Buyers & Suppliers
// =============================================================================
export async function saveTradeParty(
  _uid: string,
  input: {
    name: string;
    partyType: PartyType;
    phone?: string;
    city?: string;
    address?: string;
    gstin?: string;
    openingBalance: number;
    openingType: OpeningType;
  },
  existingId?: string
): Promise<string> {
  const id = existingId || makeId('pty');
  const record: TradeParty = {
    id,
    ownerId: 'local',
    name: cleanText(input.name, LIMITS.partyName) || 'Unnamed Party',
    partyType: input.partyType,
    phone: cleanText(input.phone, LIMITS.phone),
    city: cleanText(input.city, LIMITS.city),
    address: cleanText(input.address, LIMITS.partyAddress),
    gstin: cleanText(input.gstin, LIMITS.gstin).toUpperCase(),
    openingBalance: safeNum(input.openingBalance, 0, 1_000_000_000),
    openingType: input.openingType,
  };
  const all = readJson<TradeParty[]>(KEYS.parties, []);
  writeJson(
    KEYS.parties,
    existingId ? all.map((p) => (p.id === id ? record : p)) : [record, ...all]
  );
  emit();
  return id;
}

export async function deleteTradeParty(_uid: string, partyId: string): Promise<void> {
  const all = readJson<TradeParty[]>(KEYS.parties, []);
  writeJson(
    KEYS.parties,
    all.filter((p) => p.id !== partyId)
  );
  emit();
}

// =============================================================================
// Separate Cash / Payment / Receive / Depot Expense Entries
// =============================================================================
export async function saveCashEntry(
  _uid: string,
  input: {
    entryType: CashEntryType;
    date: string;
    amount: number;
    mode: PaymentMode;
    partyId?: string;
    partyName?: string;
    category: string;
    soNumber?: string;
    invoiceRef?: string;
    note?: string;
  },
  existingId?: string
): Promise<string> {
  const id = existingId || makeId('csh');
  const record: CashPaymentEntry = {
    id,
    ownerId: 'local',
    entryType: input.entryType,
    date: DATE_REGEX.test(input.date) ? input.date : todayISO(),
    amount: safeNum(input.amount, 0.01, 1_000_000_000),
    mode: input.mode,
    partyId: cleanText(input.partyId, 128),
    partyName: cleanText(input.partyName, LIMITS.partyName),
    category: cleanText(input.category, LIMITS.category) || 'General',
    soNumber: cleanText(input.soNumber, LIMITS.soNumber),
    invoiceRef: cleanText(input.invoiceRef, LIMITS.slipNo),
    note: cleanText(input.note, LIMITS.note),
  };
  const all = readJson<CashPaymentEntry[]>(KEYS.cash, []);
  writeJson(
    KEYS.cash,
    existingId ? all.map((e) => (e.id === id ? record : e)) : [record, ...all]
  );
  emit();
  return id;
}

export async function deleteCashEntry(_uid: string, entryId: string): Promise<void> {
  const all = readJson<CashPaymentEntry[]>(KEYS.cash, []);
  writeJson(
    KEYS.cash,
    all.filter((e) => e.id !== entryId)
  );
  emit();
}

// =============================================================================
// Optional One-Click Sample Coal Depot Data
// =============================================================================
export async function seedCoalDemoData(_uid: string, profile: BusinessProfile): Promise<void> {
  if (profile.sampleSeeded) return;
  const today = todayISO();

  const parties: TradeParty[] = [
    {
      id: 'demo_buyer_raj',
      ownerId: 'local',
      name: 'Raj Traders',
      partyType: 'buyer',
      phone: '9830112233',
      city: 'Raniganj',
      address: 'Depot Road',
      gstin: '',
      openingBalance: 0,
      openingType: 'lena',
    },
    {
      id: 'demo_supplier_ecl',
      ownerId: 'local',
      name: 'ECL',
      partyType: 'supplier',
      phone: '',
      city: 'Sanctoria',
      address: 'Jhanjra Area',
      gstin: '',
      openingBalance: 0,
      openingType: 'dena',
    },
  ];

  const trades: CoalTrade[] = [
    {
      id: 'demo_trd_sale2',
      ownerId: 'local',
      tradeType: 'sale',
      date: today,
      slipNo: 'INV-9564',
      soNumber: '3250012345',
      colliery: 'Jhanjra MIC',
      partyId: 'demo_buyer_raj',
      partyName: 'Raj Traders',
      truckNo: 'WB37C9182',
      quantityMT: 49.97,
      ratePerMT: 11622.64,
      taxableAmount: 580783.32,
      gstRate: 5,
      gstAmount: 29039.17,
      cessAmount: 0,
      tcsRate: 1,
      tcsAmount: 6098.22,
      totalAmount: 615920.71,
      note: 'Outward dispatch',
    },
    {
      id: 'demo_trd_sale1',
      ownerId: 'local',
      tradeType: 'sale',
      date: today,
      slipNo: 'INV-6648',
      soNumber: '3250012345',
      colliery: 'Jhanjra MIC',
      partyId: 'demo_buyer_raj',
      partyName: 'Raj Traders',
      truckNo: 'WB37B4412',
      quantityMT: 50,
      ratePerMT: 11648,
      taxableAmount: 582400,
      gstRate: 5,
      gstAmount: 29120,
      cessAmount: 0,
      tcsRate: 1,
      tcsAmount: 6115.2,
      totalAmount: 617635.2,
      note: 'Outward dispatch',
    },
    {
      id: 'demo_trd_buy1',
      ownerId: 'local',
      tradeType: 'purchase',
      date: today,
      slipNo: 'ECL2426241234',
      soNumber: '3250012345',
      colliery: 'Jhanjra MIC',
      partyId: 'demo_supplier_ecl',
      partyName: 'ECL',
      truckNo: '',
      quantityMT: 100,
      ratePerMT: 10800,
      taxableAmount: 1080000,
      gstRate: 5,
      gstAmount: 54000,
      cessAmount: 0,
      tcsRate: 1,
      tcsAmount: 11340,
      totalAmount: 1145340,
      note: 'Inward coal purchase against SO',
    },
  ];

  const cash: CashPaymentEntry[] = [
    {
      id: 'demo_csh_rec1',
      ownerId: 'local',
      entryType: 'receive',
      date: today,
      amount: 1138455.91,
      mode: 'rtgs',
      partyId: 'demo_buyer_raj',
      partyName: 'Raj Traders',
      category: 'Buyer Receipt',
      soNumber: '3250012345',
      invoiceRef: 'INV-6648',
      note: 'RTGS received from buyer',
    },
    {
      id: 'demo_csh_pay1',
      ownerId: 'local',
      entryType: 'payment',
      date: today,
      amount: 1078040,
      mode: 'rtgs',
      partyId: 'demo_supplier_ecl',
      partyName: 'ECL',
      category: 'Supplier Payment',
      soNumber: '3250012345',
      invoiceRef: 'ECL2426241234',
      note: 'RTGS paid to supplier',
    },
  ];

  const bills: BillEntry[] = [
    {
      id: 'demo_bil_2',
      ownerId: 'local',
      taxInvoiceNo: 'INV-9564',
      linkedTradeId: 'demo_trd_sale2',
      linkedPartyName: 'Raj Traders',
      invoiceName: 'MAA SHAKTI INDUSTRIES',
      date: today,
      soNumber: '3250012345',
      colliery: 'Jhanjra MIC',
      quantityMT: 49.97,
      ratePerMT: 11622.64,
      taxableAmount: 580783.32,
      gstRate: 5,
      gstAmount: 29039.17,
      tcsRate: 1,
      tcsAmount: 6098.22,
      grandTotal: 615920.71,
      copyId: '',
      copyFileName: '',
      copyMimeType: '',
      note: 'Tax invoice billed under invoice name',
    },
    {
      id: 'demo_bil_1',
      ownerId: 'local',
      taxInvoiceNo: 'INV-6648',
      linkedTradeId: 'demo_trd_sale1',
      linkedPartyName: 'Raj Traders',
      invoiceName: 'MAA SHAKTI INDUSTRIES',
      date: today,
      soNumber: '3250012345',
      colliery: 'Jhanjra MIC',
      quantityMT: 50,
      ratePerMT: 11648,
      taxableAmount: 582400,
      gstRate: 5,
      gstAmount: 29120,
      tcsRate: 1,
      tcsAmount: 6115.2,
      grandTotal: 617635.2,
      copyId: '',
      copyFileName: '',
      copyMimeType: '',
      note: 'Tax invoice billed under invoice name',
    },
  ];

  writeJson(KEYS.parties, parties);
  writeJson(KEYS.trades, trades);
  writeJson(KEYS.cash, cash);
  writeJson(KEYS.bills, bills);
  writeJson(KEYS.profile, { ...profile, sampleSeeded: true });
  emit();
}
