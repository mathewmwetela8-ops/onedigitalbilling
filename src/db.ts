import Dexie, { type Table } from 'dexie';
import type { Client, Doc, Item, Payment, Settings, Collection } from './types';

class BillingDB extends Dexie {
  clients!: Table<Client, string>;
  items!: Table<Item, string>;
  docs!: Table<Doc, string>;
  payments!: Table<Payment, string>;
  settings!: Table<Settings, string>;
  meta!: Table<{ key: string; value: unknown }, string>;

  constructor(name: string) {
    super(name);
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

/** The database before businesses existed. Only ever held One Digital's data. */
const LEGACY_DB = 'onedigital-billing';
/** Each business gets its own database on the device, so their data never mixes. */
const TENANT_PREFIX = 'od-t-';
const DEMO_PREFIX = 'od-demo-';

/** One Digital, the first business on the platform (matches supabase/multi-tenant.sql). */
export const ONE_DIGITAL_TENANT = '0d000000-0000-4000-8000-000000000001';

/**
 * The open database for the business in use. It is reassigned when a business is opened, and the
 * whole app is re-mounted at the same time, so every screen reads the right one.
 */
export let db = new BillingDB(LEGACY_DB);

export const COLLECTIONS: Collection[] = ['settings', 'clients', 'items', 'docs', 'payments'];

async function copyLegacyInto(target: BillingDB) {
  if (!(await Dexie.exists(LEGACY_DB))) return;
  const old = new BillingDB(LEGACY_DB);
  await old.open();
  for (const c of COLLECTIONS) {
    const rows = await (old[c] as unknown as Table<{ id: string }, string>).toArray();
    if (rows.length) await (target[c] as unknown as Table<{ id: string }, string>).bulkPut(rows);
  }
  old.close();
  await Dexie.delete(LEGACY_DB);
}

/** Opens the database of one business. `local` is the single-device mode without a server. */
export async function openTenantDb(tenantId: string | 'local'): Promise<void> {
  db.close();
  if (tenantId === 'local') {
    db = new BillingDB(LEGACY_DB);
  } else {
    db = new BillingDB(TENANT_PREFIX + tenantId);
    await db.open();
    // One Digital staff upgrading from the single-business app keep anything not yet synced.
    if (tenantId === ONE_DIGITAL_TENANT) await copyLegacyInto(db);
  }
  await db.open();
}

export async function openDemoDb(key: string): Promise<boolean> {
  db.close();
  db = new BillingDB(DEMO_PREFIX + key);
  await db.open();
  return (await db.settings.count()) > 0;
}

/** Signing out removes every business's data from this device. */
export async function wipeDevice(): Promise<void> {
  db.close();
  const names = await Dexie.getDatabaseNames();
  await Promise.all(names.filter((n) => n.startsWith(TENANT_PREFIX) || n.startsWith(DEMO_PREFIX)).map((n) => Dexie.delete(n)));
}

export async function unsyncedCount(): Promise<number> {
  let n = 0;
  for (const c of COLLECTIONS) n += await (db[c] as unknown as Table<{ id: string }, string>).where('dirty').equals(1).count();
  return n;
}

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

/** Starting values for a new business: nothing about any other business. */
export const BLANK_SETTINGS: Settings = {
  id: SETTINGS_ID,
  updatedAt: 0,
  companyName: '',
  address: '',
  phone: '',
  email: '',
  website: '',
  bankName: '',
  accountName: '',
  accountNumber: '',
  branch: '',
  mobileMoney: '',
  quoteTerms: 'This quotation is valid for 30 days. Prices are in Zambian kwacha.',
  invoiceTerms: 'Please pay by the due date and use the invoice number as your reference.',
  quoteValidDays: 30,
  invoiceDueDays: 14,
  turnoverTaxRate: 5,
  quotePrefix: 'QT-',
  invoicePrefix: 'INV-'
};

/** One Digital's details, used for its own business when nothing has been saved yet. */
export const ONE_DIGITAL_SETTINGS: Settings = {
  ...BLANK_SETTINGS,
  companyName: 'One Digital',
  address: 'Plot 2063, Gizenga Road, Woodlands, Lusaka, Zambia',
  phone: '0779 017 002',
  email: 'onedigital@gmail.com',
  website: 'www.onedigital.com',
  logo: '/logo-white.png',
  logoOnDark: true,
  logoRatio: 3.94,
  brandDark: '#0e3b2e',
  brandAccent: '#2ecc71',
  setupDone: true
};

export function defaultsFor(tenantId: string | null | undefined): Settings {
  return tenantId === ONE_DIGITAL_TENANT || tenantId === 'local' ? ONE_DIGITAL_SETTINGS : BLANK_SETTINGS;
}

/** Defaults of the business that is open now. Set by the app when it opens a business. */
export let DEFAULT_SETTINGS: Settings = BLANK_SETTINGS;
export function setDefaults(s: Settings) {
  DEFAULT_SETTINGS = s;
}

export async function getSettings(): Promise<Settings> {
  const s = await db.settings.get(SETTINGS_ID);
  return { ...DEFAULT_SETTINGS, ...(s ?? {}) };
}
