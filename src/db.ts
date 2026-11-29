import Dexie, { type Table } from 'dexie';
import type { Client, Doc, Item, Payment, Settings, Collection } from './types';

class BillingDB extends Dexie {
  clients!: Table<Client, string>;
  items!: Table<Item, string>;
  docs!: Table<Doc, string>;
  payments!: Table<Payment, string>;
  settings!: Table<Settings, string>;
  meta!: Table<{ key: string; value: unknown }, string>;

  constructor() {
    super('onedigital-billing');
    this.version(1).stores({
      clients: 'id, name, dirty, updatedAt',
      items: 'id, name, dirty, updatedAt',
      docs: 'id, kind, clientId, number, date, dirty, updatedAt, publicToken',
      payments: 'id, docId, date, dirty, updatedAt',
      settings: 'id, dirty, updatedAt',
      meta: 'key'
    });
  }
}

export const db = new BillingDB();

export const COLLECTIONS: Collection[] = ['settings', 'clients', 'items', 'docs', 'payments'];

export function uid(): string {
  return crypto.randomUUID();
}

export function token(): string {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 18);
}

/** Save a record locally, mark it for sync, and nudge the sync loop. */
export async function save<T extends { id: string }>(collection: Collection, rec: T): Promise<T> {
  const row = { ...rec, updatedAt: Date.now(), dirty: 1 as const };
  await (db[collection] as unknown as Table<typeof row, string>).put(row);
  window.dispatchEvent(new Event('od-changed'));
  return row;
}

export async function remove(collection: Collection, id: string): Promise<void> {
  const t = db[collection] as unknown as Table<{ id: string }, string>;
  const row = await t.get(id);
  if (row) await save(collection, { ...row, deleted: true });
}

export const SETTINGS_ID = '00000000-0000-4000-8000-000000000001';

export const DEFAULT_SETTINGS: Settings = {
  id: SETTINGS_ID,
  updatedAt: 0,
  companyName: 'One Digital',
  address: 'Plot 2063, Gizenga Road, Woodlands, Lusaka, Zambia',
  phone: '0779 017 002',
  email: 'onedigital@gmail.com',
  website: 'www.onedigital.com',
  bankName: '',
  accountName: '',
  accountNumber: '',
  branch: '',
  mobileMoney: '',
  quoteTerms: 'This quotation is valid for 30 days. Prices are in Zambian kwacha.',
  invoiceTerms: 'Please pay by the due date and use the invoice number as your reference.',
  quoteValidDays: 30,
  invoiceDueDays: 14,
  turnoverTaxRate: 5
};

export async function getSettings(): Promise<Settings> {
  const s = await db.settings.get(SETTINGS_ID);
  return { ...DEFAULT_SETTINGS, ...(s ?? {}) };
}
