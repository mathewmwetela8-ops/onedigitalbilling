import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { db, DEFAULT_SETTINGS, SETTINGS_ID } from '../db';
import type { Client, Doc, Item, Payment, Settings } from '../types';
import { onSync, type SyncState } from './sync';

const alive = <T extends { deleted?: boolean }>(rows: T[]) => rows.filter((r) => !r.deleted);

export function useClients(): Client[] | undefined {
  return useLiveQuery(async () => alive(await db.clients.toArray()).sort((a, b) => a.name.localeCompare(b.name)), []);
}
export function useItems(): Item[] | undefined {
  return useLiveQuery(async () => alive(await db.items.toArray()).sort((a, b) => a.name.localeCompare(b.name)), []);
}
export function useDocs(): Doc[] | undefined {
  return useLiveQuery(async () => alive(await db.docs.toArray()).sort((a, b) => (b.date + b.number).localeCompare(a.date + a.number)), []);
}
export function usePayments(): Payment[] | undefined {
  return useLiveQuery(async () => alive(await db.payments.toArray()), []);
}
export function useSettings(): Settings {
  const s = useLiveQuery(() => db.settings.get(SETTINGS_ID), []);
  return { ...DEFAULT_SETTINGS, ...(s ?? {}) };
}
/** undefined while loading, then the saved settings merged over this business's defaults, plus whether any were saved. */
export function useSettingsState(): { s: Settings; saved: boolean } | undefined {
  const r = useLiveQuery(async () => ({ row: await db.settings.get(SETTINGS_ID) }), []);
  return r ? { s: { ...DEFAULT_SETTINGS, ...(r.row ?? {}) }, saved: !!r.row } : undefined;
}
export function useDoc(id: string | undefined) {
  return useLiveQuery(async () => (id ? db.docs.get(id) : undefined), [id]);
}
export function useSyncState(): SyncState {
  const [s, setS] = useState<SyncState>('local');
  useEffect(() => {
    const off = onSync(setS);
    return off;
  }, []);
  return s;
}
export function useOnline(): boolean {
  const [on, setOn] = useState(navigator.onLine);
  useEffect(() => {
    const a = () => setOn(true);
    const b = () => setOn(false);
    window.addEventListener('online', a);
    window.addEventListener('offline', b);
    return () => {
      window.removeEventListener('online', a);
      window.removeEventListener('offline', b);
    };
  }, []);
  return on;
}
