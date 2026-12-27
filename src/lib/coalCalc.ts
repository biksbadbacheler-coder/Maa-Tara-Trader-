import type { BillEntry, CashPaymentEntry, CoalTrade, TradeParty } from '../types/hisaab';
import { formatMonthShort } from './format';

export interface StockRow {
  key: string;
  primary: string;
  secondary: string;
  buyMT: number;
  saleMT: number;
  balanceMT: number;
  buyValue: number;
  saleValue: number;
}

export interface SOPnLRow {
  soNumber: string;
  colliery: string;
  buyMT: number;
  saleMT: number;
  balanceMT: number;
  avgBuyRate: number;
  avgSaleRate: number;
  purchaseTotal: number;
  saleTotal: number;
  expenses: number;
  soldCost: number;
  grossMargin: number;
  netPnL: number;
}

export interface PartyComputed {
  party: TradeParty;
  tradeTotal: number;
  cashTotal: number;
  openingSigned: number;
  /** +ve = Lena hai (buyer owes us), -ve = Advance / credit */
  /** For supplier: +ve = Dena hai (we owe supplier) */
  balance: number;
  tradeCount: number;
  cashCount: number;
  lastDate: string;
}

export interface InvoiceNameSummary {
  invoiceName: string;
  billCount: number;
  totalMT: number;
  taxableTotal: number;
  gstTotal: number;
  tcsTotal: number;
  grandTotal: number;
  commissionTotal: number;
  cashToGiveTotal: number;
  receivedTotal: number;
  invBalanceTotal: number;
  paidTotal: number;
  cashBalanceTotal: number;
  bills: BillEntry[];
}

export interface BillCashAdjustment {
  received: number;
  invBalance: number;
  paid: number;
  cashBalance: number;
}

export function computeStockSummary(
  trades: CoalTrade[],
  groupBy: 'so' | 'colliery'
): StockRow[] {
  const map = new Map<string, StockRow>();
  for (const tr of trades) {
    const so = (tr.soNumber || '').trim() || 'General';
    const col = (tr.colliery || '').trim() || 'Depot';
    const key = groupBy === 'so' ? so : col;
    let row = map.get(key);
    if (!row) {
      row = {
        key,
        primary: groupBy === 'so' ? so : col,
        secondary: groupBy === 'so' ? col : so,
        buyMT: 0,
        saleMT: 0,
        balanceMT: 0,
        buyValue: 0,
        saleValue: 0,
      };
      map.set(key, row);
    } else if (groupBy === 'so' && row.secondary === 'Depot' && col !== 'Depot') {
      row.secondary = col;
    } else if (groupBy === 'colliery' && !row.secondary.includes(so) && row.secondary.length < 36) {
      row.secondary = row.secondary === 'General' ? so : `${row.secondary}, ${so}`;
    }

    if (tr.tradeType === 'purchase') {
      row.buyMT += tr.quantityMT;
      row.buyValue += tr.totalAmount;
    } else {
      row.saleMT += tr.quantityMT;
      row.saleValue += tr.totalAmount;
    }
    row.balanceMT = Math.round((row.buyMT - row.saleMT) * 1000) / 1000;
  }
  return Array.from(map.values()).sort((a, b) => b.buyMT - a.buyMT);
}

export function computeSOPnL(
  trades: CoalTrade[],
  cashEntries: CashPaymentEntry[]
): SOPnLRow[] {
  const map = new Map<string, SOPnLRow>();

  const ensure = (soRaw: string | undefined, colRaw?: string) => {
    const so = (soRaw || '').trim() || 'General';
    let row = map.get(so);
    if (!row) {
      row = {
        soNumber: so,
        colliery: (colRaw || '').trim() || '—',
        buyMT: 0,
        saleMT: 0,
        balanceMT: 0,
        avgBuyRate: 0,
        avgSaleRate: 0,
        purchaseTotal: 0,
        saleTotal: 0,
        expenses: 0,
        soldCost: 0,
        grossMargin: 0,
        netPnL: 0,
      };
      map.set(so, row);
    } else if (row.colliery === '—' && colRaw?.trim()) {
      row.colliery = colRaw.trim();
    }
    return row;
  };

  for (const tr of trades) {
    const row = ensure(tr.soNumber, tr.colliery);
    if (tr.tradeType === 'purchase') {
      row.buyMT += tr.quantityMT;
      row.purchaseTotal += tr.taxableAmount;
    } else {
      row.saleMT += tr.quantityMT;
      row.saleTotal += tr.taxableAmount;
    }
  }

  for (const ce of cashEntries) {
    if (ce.entryType === 'expense' && (ce.soNumber || '').trim()) {
      const row = ensure(ce.soNumber);
      row.expenses += ce.amount;
    }
  }

  return Array.from(map.values())
    .map((r) => {
      r.balanceMT = Math.round((r.buyMT - r.saleMT) * 1000) / 1000;
      r.avgBuyRate = r.buyMT > 0 ? r.purchaseTotal / r.buyMT : 0;
      r.avgSaleRate = r.saleMT > 0 ? r.saleTotal / r.saleMT : 0;
      r.soldCost = r.avgBuyRate * r.saleMT;
      r.grossMargin = r.saleTotal - r.soldCost;
      r.netPnL = r.grossMargin - r.expenses;
      return r;
    })
    .sort((a, b) => b.saleTotal + b.purchaseTotal - (a.saleTotal + a.purchaseTotal));
}

export function computePartyLedgers(
  parties: TradeParty[],
  trades: CoalTrade[],
  cashEntries: CashPaymentEntry[]
): PartyComputed[] {
  return parties.map((party) => {
    const nameKey = party.name.trim().toLowerCase();
    const matchedTrades = trades.filter(
      (tr) =>
        (tr.partyId && tr.partyId === party.id) ||
        (!tr.partyId && tr.partyName.trim().toLowerCase() === nameKey)
    );
    const matchedCash = cashEntries.filter(
      (ce) =>
        ce.entryType !== 'expense' &&
        ((ce.partyId && ce.partyId === party.id) ||
          (!ce.partyId && (ce.partyName || '').trim().toLowerCase() === nameKey))
    );

    let lastDate = '';
    let tradeTotal = 0;
    for (const tr of matchedTrades) {
      if (tr.date > lastDate) lastDate = tr.date;
      if (party.partyType === 'buyer' && tr.tradeType === 'sale') tradeTotal += tr.totalAmount;
      if (party.partyType === 'supplier' && tr.tradeType === 'purchase') tradeTotal += tr.totalAmount;
    }

    let cashTotal = 0;
    for (const ce of matchedCash) {
      if (ce.date > lastDate) lastDate = ce.date;
      if (party.partyType === 'buyer' && ce.entryType === 'receive') cashTotal += ce.amount;
      if (party.partyType === 'supplier' && ce.entryType === 'payment') cashTotal += ce.amount;
    }

    const openingSigned =
      party.partyType === 'buyer'
        ? party.openingType === 'lena' ? party.openingBalance : -party.openingBalance
        : party.openingType === 'dena' ? party.openingBalance : -party.openingBalance;

    const balance = Math.round((openingSigned + tradeTotal - cashTotal) * 100) / 100;

    return {
      party,
      tradeTotal,
      cashTotal,
      openingSigned,
      balance,
      tradeCount: matchedTrades.length,
      cashCount: matchedCash.length,
      lastDate,
    };
  });
}

export function computeDashboardTotals(
  parties: TradeParty[],
  trades: CoalTrade[],
  cashEntries: CashPaymentEntry[]
) {
  let buyMT = 0;
  let saleMT = 0;
  let salesRevenue = 0;
  let purchaseTotal = 0;
  let outputGst = 0;
  let inputGst = 0;

  for (const tr of trades) {
    if (tr.tradeType === 'purchase') {
      buyMT += tr.quantityMT;
      purchaseTotal += tr.totalAmount;
      inputGst += tr.gstAmount;
    } else {
      saleMT += tr.quantityMT;
      salesRevenue += tr.totalAmount;
      outputGst += tr.gstAmount;
    }
  }

  const closingStockMT = Math.round((buyMT - saleMT) * 1000) / 1000;
  const netGst = Math.round((outputGst - inputGst) * 100) / 100;

  const computedParties = computePartyLedgers(parties, trades, cashEntries);
  let lenaHai = 0;
  let denaHai = 0;

  // Include balances from registered parties
  for (const cp of computedParties) {
    if (cp.party.partyType === 'buyer' && cp.balance > 0) lenaHai += cp.balance;
    if (cp.party.partyType === 'supplier' && cp.balance > 0) denaHai += cp.balance;
  }

  // Also include unregistered trade parties (where user typed name directly)
  const registeredNames = new Set(parties.map((p) => p.name.trim().toLowerCase()));
  const unregisteredBuyers = new Map<string, number>();
  const unregisteredSuppliers = new Map<string, number>();

  for (const tr of trades) {
    const key = tr.partyName.trim().toLowerCase();
    if (registeredNames.has(key)) continue;
    if (tr.tradeType === 'sale') {
      unregisteredBuyers.set(key, (unregisteredBuyers.get(key) || 0) + tr.totalAmount);
    } else {
      unregisteredSuppliers.set(key, (unregisteredSuppliers.get(key) || 0) + tr.totalAmount);
    }
  }
  for (const ce of cashEntries) {
    const key = (ce.partyName || '').trim().toLowerCase();
    if (!key || registeredNames.has(key)) continue;
    if (ce.entryType === 'receive') {
      unregisteredBuyers.set(key, (unregisteredBuyers.get(key) || 0) - ce.amount);
    } else if (ce.entryType === 'payment') {
      unregisteredSuppliers.set(key, (unregisteredSuppliers.get(key) || 0) - ce.amount);
    }
  }
  for (const bal of unregisteredBuyers.values()) {
    if (bal > 0) lenaHai += bal;
  }
  for (const bal of unregisteredSuppliers.values()) {
    if (bal > 0) denaHai += bal;
  }

  return {
    buyMT,
    saleMT,
    closingStockMT,
    salesRevenue,
    purchaseTotal,
    outputGst,
    inputGst,
    netGst,
    lenaHai: Math.round(lenaHai * 100) / 100,
    denaHai: Math.round(denaHai * 100) / 100,
  };
}

export function computeMonthlyFlow(
  trades: CoalTrade[],
  cashEntries: CashPaymentEntry[]
): { month: string; sales: number; purchases: number }[] {
  const map = new Map<string, { month: string; sales: number; purchases: number }>();
  const now = new Date();
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    map.set(key, { month: formatMonthShort(key), sales: 0, purchases: 0 });
  }
  for (const tr of trades) {
    const row = map.get(tr.date.slice(0, 7));
    if (row) {
      if (tr.tradeType === 'sale') row.sales += tr.totalAmount;
      else row.purchases += tr.totalAmount;
    }
  }
  for (const ce of cashEntries) {
    if (ce.entryType === 'expense') {
      const row = map.get(ce.date.slice(0, 7));
      if (row) row.purchases += ce.amount;
    }
  }
  return Array.from(map.values());
}

export function getBillCommissionAmount(b: BillEntry): number {
  const commRate = b.commissionRate || 0;
  return commRate > 0
    ? Math.round(((b.taxableAmount * commRate) / 100) * 100) / 100
    : b.commissionAmount || 0;
}

export function getBillCashToGiveAmount(b: BillEntry): number {
  return Math.round((b.grandTotal - getBillCommissionAmount(b) - b.tcsAmount) * 100) / 100;
}

export function computeBillCashMap(
  bills: BillEntry[],
  cashEntries: CashPaymentEntry[]
): Map<string, BillCashAdjustment> {
  const byInvNo = new Map<string, { received: number; paid: number }>();
  for (const ce of cashEntries) {
    if (ce.entryType === 'expense') continue;
    const refKey = (ce.invoiceRef || '').trim().toLowerCase();
    if (!refKey) continue;
    const cur = byInvNo.get(refKey) || { received: 0, paid: 0 };
    if (ce.entryType === 'receive') cur.received = Math.round((cur.received + ce.amount) * 100) / 100;
    else if (ce.entryType === 'payment') cur.paid = Math.round((cur.paid + ce.amount) * 100) / 100;
    byInvNo.set(refKey, cur);
  }

  const result = new Map<string, BillCashAdjustment>();
  for (const b of bills) {
    const refKey = b.taxInvoiceNo.trim().toLowerCase();
    const matched = byInvNo.get(refKey) || { received: 0, paid: 0 };
    const cashToGive = getBillCashToGiveAmount(b);
    result.set(b.id, {
      received: matched.received,
      invBalance: Math.round((b.grandTotal - matched.received) * 100) / 100,
      paid: matched.paid,
      cashBalance: Math.round((cashToGive - matched.paid) * 100) / 100,
    });
  }
  return result;
}

export function computeInvoiceNameGroups(
  bills: BillEntry[],
  cashEntries: CashPaymentEntry[] = []
): InvoiceNameSummary[] {
  const map = new Map<string, InvoiceNameSummary>();
  for (const b of bills) {
    const name = b.invoiceName.trim() || 'Unnamed';
    let grp = map.get(name);
    if (!grp) {
      grp = {
        invoiceName: name,
        billCount: 0,
        totalMT: 0,
        taxableTotal: 0,
        gstTotal: 0,
        tcsTotal: 0,
        grandTotal: 0,
        commissionTotal: 0,
        cashToGiveTotal: 0,
        receivedTotal: 0,
        invBalanceTotal: 0,
        paidTotal: 0,
        cashBalanceTotal: 0,
        bills: [],
      };
      map.set(name, grp);
    }
    const comm = getBillCommissionAmount(b);
    const cashVal = getBillCashToGiveAmount(b);
    grp.billCount += 1;
    grp.totalMT += b.quantityMT;
    grp.taxableTotal += b.taxableAmount;
    grp.gstTotal += b.gstAmount;
    grp.tcsTotal += b.tcsAmount;
    grp.grandTotal += b.grandTotal;
    grp.commissionTotal = Math.round((grp.commissionTotal + comm) * 100) / 100;
    grp.cashToGiveTotal = Math.round((grp.cashToGiveTotal + cashVal) * 100) / 100;
    grp.bills.push(b);
  }

  for (const grp of map.values()) {
    const invNoSet = new Set(
      grp.bills.map((b) => b.taxInvoiceNo.trim().toLowerCase()).filter(Boolean)
    );
    const nameKey = grp.invoiceName.trim().toLowerCase();
    let received = 0;
    let paid = 0;
    for (const ce of cashEntries) {
      if (ce.entryType === 'expense') continue;
      const refKey = (ce.invoiceRef || '').trim().toLowerCase();
      const partyKey = (ce.partyName || '').trim().toLowerCase();
      // Match strictly by Tax Invoice No. first; if no invoiceRef, match by Invoice Name
      const belongs =
        (refKey && invNoSet.has(refKey)) ||
        (!refKey && partyKey && partyKey === nameKey);
      if (!belongs) continue;
      if (ce.entryType === 'receive') received += ce.amount;
      else if (ce.entryType === 'payment') paid += ce.amount;
    }
    grp.receivedTotal = Math.round(received * 100) / 100;
    grp.paidTotal = Math.round(paid * 100) / 100;
    grp.invBalanceTotal = Math.round((grp.grandTotal - grp.receivedTotal) * 100) / 100;
    grp.cashBalanceTotal = Math.round((grp.cashToGiveTotal - grp.paidTotal) * 100) / 100;
  }

  return Array.from(map.values()).sort((a, b) => b.grandTotal - a.grandTotal);
}
