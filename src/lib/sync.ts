import type { Table } from 'dexie';
import { db, COLLECTIONS } from '../db';
import { supabase } from './supabase';
import { mode } from './mode';
import type { Base, Collection } from '../types';

/**
 * Offline-first sync. Every record lives in IndexedDB first (one database per business). When
 * online and signed in, changed rows (dirty = 1) are pushed to the `records` table under the open
 * business, then anything newer for that business is pulled. Newest edit wins. The server's Row
 * Level Security refuses any row of another business, whatever the app sends.
 */
export type SyncState = 'local' | 'offline' | 'syncing' | 'synced' | 'error' | 'signed-out';

let running = false;
let listeners: ((s: SyncState) => void)[] = [];
let state: SyncState = 'local';

function set(s: SyncState) {
  state = s;
  listeners.forEach((l) => l(s));
}
export function onSync(l: (s: SyncState) => void) {
  listeners.push(l);
  l(state);
  return () => {
    listeners = listeners.filter((x) => x !== l);
  };
}

function table(c: Collection) {
  return db[c] as unknown as Table<Base & Record<string, unknown>, string>;
}

let active: string | null = null;

export async function syncNow(): Promise<void> {
  const tenant = active;
  if (!supabase || running || !tenant || mode.kind !== 'cloud') return;
  const { data: sess } = await supabase.auth.getSession();
  if (!sess.session) return set('signed-out');
  if (!navigator.onLine) return set('offline');
  running = true;
  set('syncing');
  try {
    // push
    for (const c of COLLECTIONS) {
      const rows = await table(c).where('dirty').equals(1).toArray();
      if (!rows.length) continue;
      const payload = rows.map((r) => {
        const { dirty: _d, ...data } = r;
        void _d;
        return { tenant_id: tenant, id: r.id, collection: c, data, deleted: !!r.deleted, updated_at: new Date(r.updatedAt).toISOString() };
      });
      for (let i = 0; i < payload.length; i += 200) {
        const { error } = await supabase.from('records').upsert(payload.slice(i, i + 200), { onConflict: 'tenant_id,id' });
        if (error) throw error;
      }
      if (active !== tenant) return;
      await db.transaction('rw', table(c), async () => {
        for (const r of rows) {
          const cur = await table(c).get(r.id);
          if (cur && cur.updatedAt === r.updatedAt) await table(c).update(r.id, { dirty: 0 });
        }
      });
    }
    // pull
    const last = ((await db.meta.get('lastPull'))?.value as string) ?? '1970-01-01T00:00:00Z';
    let newest = last;
    for (let page = 0; page < 50; page++) {
      const { data, error } = await supabase
        .from('records')
        .select('id, collection, data, deleted, server_updated_at')
        .eq('tenant_id', tenant)
        .gt('server_updated_at', newest)
        .order('server_updated_at', { ascending: true })
        .limit(500);
      if (error) throw error;
      if (active !== tenant) return;
      if (!data?.length) break;
      for (const r of data as { id: string; collection: Collection; data: Base; deleted: boolean; server_updated_at: string }[]) {
        if (!COLLECTIONS.includes(r.collection)) continue;
        const t = table(r.collection);
        const cur = await t.get(r.id);
        if (!cur || (!cur.dirty && (r.data.updatedAt ?? 0) >= cur.updatedAt) || (r.data.updatedAt ?? 0) > cur.updatedAt) {
          await t.put({ ...(r.data as Base & Record<string, unknown>), deleted: r.deleted, dirty: 0 });
        }
        newest = r.server_updated_at;
      }
      if (data.length < 500) break;
    }
    await db.meta.put({ key: 'lastPull', value: newest });
    set('synced');
    window.dispatchEvent(new Event('od-synced'));
  } catch (e) {
    console.error('sync failed', e);
    set(navigator.onLine ? 'error' : 'offline');
  } finally {
    running = false;
  }
}

/** Starts syncing one business. Returns a function that stops it. */
export function startSync(tenantId: string): () => void {
  active = tenantId;
  if (!supabase) {
    set('local');
    return () => {};
  }
  let t: number | undefined;
  const soon = () => {
    clearTimeout(t);
    t = window.setTimeout(syncNow, 800);
  };
  const off = () => set('offline');
  window.addEventListener('od-changed', soon);
  window.addEventListener('online', soon);
  window.addEventListener('offline', off);
  const timer = setInterval(syncNow, 60_000);
  soon();
  return () => {
    active = null;
    clearTimeout(t);
    clearInterval(timer);
    window.removeEventListener('od-changed', soon);
    window.removeEventListener('online', soon);
    window.removeEventListener('offline', off);
  };
}

export function setLocalState() {
  set('local');
}
