import type { Timestamp } from 'firebase/firestore';

export type TradeType = 'purchase' | 'sale';
export type PartyType = 'buyer' | 'supplier';
export type OpeningType = 'lena' | 'dena';
export type CashEntryType = 'receive' | 'payment' | 'expense';
export type PaymentMode = 'cash' | 'upi' | 'bank' | 'rtgs' | 'cheque';
export type ViewKey =
  | 'home'
  | 'trades'
  | 'stocks'
  | 'bills'
  | 'sopnl'
  | 'parties'
  | 'cash'
  | 'reports'
  | 'settings';

export const LIMITS = {
  businessName: 120,
  tagline: 160,
  proprietorName: 100,
  phone: 24,
  address: 300,
  partyAddress: 250,
  gstin: 24,
  upiId: 100,
  slipNo: 60,
  soNumber: 60,
  colliery: 100,
  partyName: 120,
  truckNo: 40,
  note: 300,
  invoiceName: 120,
  fileName: 160,
  mimeType: 80,
  city: 80,
  category: 60,
  maxCopyDataUrlChars: 750_000,
} as const;

export const DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;

export interface BusinessProfile {
  ownerId: string;
  businessName: string;
  tagline?: string;
  proprietorName?: string;
  phone?: string;
  address?: string;
  gstin?: string;
  upiId?: string;
  defaultGstRate: number;
  defaultTcsRate: number;
  sampleSeeded: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CoalTrade {
  id: string;
  ownerId: string;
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
  taxableAmount: number;
  gstRate: number;
  gstAmount: number;
  cessAmount: number;
  tcsRate: number;
  tcsAmount: number;
  totalAmount: number;
  note?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface BillEntry {
  id: string;
  ownerId: string;
  taxInvoiceNo: string;
  linkedTradeId?: string;
  linkedPartyName?: string;
  invoiceName: string;
  date: string;
  soNumber?: string;
  colliery?: string;
  quantityMT: number;
  ratePerMT?: number;
  taxableAmount: number;
  gstRate: number;
  gstAmount: number;
  tcsRate: number;
  tcsAmount: number;
  grandTotal: number;
  commissionRate?: number;
  commissionAmount?: number;
  cashToGive?: number;
  copyId?: string;
  copyFileName?: string;
  copyMimeType?: string;
  note?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface InvoiceCopy {
  id: string;
  ownerId: string;
  taxInvoiceNo: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface TradeParty {
  id: string;
  ownerId: string;
  name: string;
  partyType: PartyType;
  phone?: string;
  city?: string;
  address?: string;
  gstin?: string;
  openingBalance: number;
  openingType: OpeningType;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface CashPaymentEntry {
  id: string;
  ownerId: string;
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
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function cleanText(value: string | undefined, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

export function safeNum(value: number, min = 0, max = 10_000_000_000): number {
  const n = Number.isFinite(value) ? value : 0;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

export function safeMT(value: number): number {
  const n = Number.isFinite(value) ? value : 0;
  return Math.min(10_000_000, Math.max(0, Math.round(n * 1000) / 1000));
}
