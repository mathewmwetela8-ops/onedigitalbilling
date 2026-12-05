import { supabase } from './supabase';
import { wipeDevice, unsyncedCount } from '../db';
import { forgetBrand } from './theme';
import { syncNow } from './sync';

export interface TenantRef {
  id: string;
  name: string;
  role: 'owner' | 'staff';
  status: 'demo' | 'active' | 'suspended';
}
export interface Ctx {
  userId: string;
  admin: boolean;
  tenants: TenantRef[];
  profile: { backup_email: string | null; must_change_password: boolean } | null;
}

const CTX_KEY = 'od-ctx';
const ACTIVE_KEY = 'od-active';

export function cachedCtx(userId: string): Ctx | null {
  try {
    const c = JSON.parse(localStorage.getItem(CTX_KEY) ?? 'null') as Ctx | null;
    return c && c.userId === userId ? c : null;
  } catch {
    return null;
  }
}

/** Asks the server which business(es) this person belongs to. Works from cache when offline. */
export async function loadCtx(userId: string): Promise<Ctx | 'needs-update'> {
  if (!supabase) throw new Error('no server');
  const { data, error } = await supabase.rpc('my_context');
  if (error) {
    if (/my_context|PGRST202|does not exist/i.test(error.message + error.code)) return 'needs-update';
    const c = cachedCtx(userId);
    if (c) return c;
    throw error;
  }
  const ctx: Ctx = { userId, admin: !!data.admin, tenants: data.tenants ?? [], profile: data.profile ?? null };
  localStorage.setItem(CTX_KEY, JSON.stringify(ctx));
  return ctx;
}

export function getActive(): string | null {
  return localStorage.getItem(ACTIVE_KEY);
}
export function setActive(id: string | null) {
  if (id) localStorage.setItem(ACTIVE_KEY, id);
  else localStorage.removeItem(ACTIVE_KEY);
}

export function logEvent(tenant: string | null, action: string, detail: Record<string, unknown> = {}) {
  supabase?.rpc('log_event', { p_tenant: tenant, p_action: action, p_detail: detail }).then(
    () => {},
    () => {}
  );
}

/** Server function for adding people and resetting passwords (see api/admin.ts). */
export async function adminApi<T = { ok: boolean; password?: string; existing?: boolean }>(body: Record<string, unknown>): Promise<T> {
  if (!supabase) throw new Error('Not connected');
  const { data } = await supabase.auth.getSession();
  const res = await fetch('/api/admin', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` },
    body: JSON.stringify(body)
  });
  let out: { error?: string } & T;
  try {
    out = await res.json();
  } catch {
    throw new Error('Adding people is not switched on yet.');
  }
  if (!res.ok) throw new Error(out.error || 'Something went wrong. Try again.');
  return out;
}

/**
 * Signs out and removes every business's data from this device, so the next person on this phone
 * or computer sees nothing. Tries to send unsynced changes first.
 */
export async function signOut(opts: { everywhere?: boolean; force?: boolean } = {}): Promise<'unsynced' | 'done'> {
  if (navigator.onLine) await syncNow();
  if (!opts.force && (await unsyncedCount()) > 0) return 'unsynced';
  await supabase?.auth.signOut({ scope: opts.everywhere ? 'global' : 'local' }).catch(() => {});
  await wipeDevice();
  localStorage.removeItem(CTX_KEY);
  localStorage.removeItem(ACTIVE_KEY);
  forgetBrand();
  location.replace('/');
  return 'done';
}

/** "Skip for now" on the backup email step, remembered per person on this device. */
const skipKey = (userId: string) => `od-skip-backup-${userId}`;
export const backupSkipped = (userId: string) => localStorage.getItem(skipKey(userId)) === '1';
export const skipBackup = (userId: string) => localStorage.setItem(skipKey(userId), '1');
export function noteBackupSaved(email: string) {
  try {
    const c = JSON.parse(localStorage.getItem(CTX_KEY) ?? 'null') as Ctx | null;
    if (c) localStorage.setItem(CTX_KEY, JSON.stringify({ ...c, profile: { must_change_password: false, ...(c.profile ?? {}), backup_email: email } }));
  } catch {
    /* ignore */
  }
}
/** True when the signed-in person has no backup email yet (from the last server answer). */
export function missingBackup(): boolean {
  try {
    const c = JSON.parse(localStorage.getItem(CTX_KEY) ?? 'null') as Ctx | null;
    return !!c && !c.profile?.backup_email;
  } catch {
    return false;
  }
}
