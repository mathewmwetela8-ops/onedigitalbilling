/**
 * Vercel server function: adds a person to a business and resets passwords.
 * These need the Supabase service role key, which must never reach the browser.
 *
 * Vercel > Project > Settings > Environment Variables:
 *   SUPABASE_SERVICE_ROLE_KEY  (Supabase > Project Settings > API > service_role secret)
 *   VITE_SUPABASE_URL          (already set for the app)
 *
 * Every request must come from a signed-in person who has passed two-step sign-in (aal2) and who is
 * an owner of that business or a One Digital platform admin. Errors never say whether an email or
 * business exists elsewhere.
 */
import { createClient } from '@supabase/supabase-js';

type Body = { action?: string; tenantId?: string; email?: string; role?: string; userId?: string };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function tempPassword(): string {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const a = new Uint32Array(12);
  crypto.getRandomValues(a);
  const s = Array.from(a, (n) => chars[n % chars.length]).join('');
  // Always has upper, lower and digit so it passes any password policy.
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-K7m`;
}

function claims(jwt: string): Record<string, unknown> {
  try {
    return JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'));
  } catch {
    return {};
  }
}

export async function POST(request: Request): Promise<Response> {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service) return json({ error: 'Adding people is not switched on yet. Ask your provider.' }, 501);

  const jwt = (request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!jwt) return json({ error: 'Please sign in again.' }, 401);
  const sb = createClient(url, service, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: me, error: meErr } = await sb.auth.getUser(jwt);
  if (meErr || !me.user) return json({ error: 'Please sign in again.' }, 401);
  if (claims(jwt).aal !== 'aal2') return json({ error: 'Confirm your two-step sign-in code first: sign out and sign in again.' }, 403);
  // A JWT-style key must be the service_role one (new-style keys start with sb_secret_).
  if (!service.startsWith('sb_secret_') && claims(service).role !== 'service_role')
    return json({ error: 'Server set-up: SUPABASE_SERVICE_ROLE_KEY in Vercel is not the service_role (secret) key.' }, 500);

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return json({ error: 'Bad request' }, 400);
  }
  const tenantId = String(body.tenantId ?? '');
  if (!UUID.test(tenantId)) return json({ error: 'Bad request' }, 400);

  const adminQ = await sb.from('platform_admins').select('user_id').eq('user_id', me.user.id).maybeSingle();
  const ownerQ = await sb.from('tenant_members').select('role').eq('tenant_id', tenantId).eq('user_id', me.user.id).eq('role', 'owner').maybeSingle();
  if (adminQ.error || ownerQ.error) {
    console.error('admin api access check', adminQ.error ?? ownerQ.error);
    return json({ error: `Server set-up: the database refused the server (${(adminQ.error ?? ownerQ.error)?.message}). Run supabase/fix-server-access.sql in Supabase.` }, 500);
  }
  const isAdmin = !!adminQ.data;
  const isOwner = !!ownerQ.data;
  if (!isAdmin && !isOwner) return json({ error: 'Only the business owner or One Digital can add people here.' }, 403);
  const denied = 'Could not add this person. Try a different email address.';

  const audit = (action: string, detail: Record<string, unknown>) =>
    sb.from('audit_log').insert({ tenant_id: tenantId, user_id: me.user.id, action, detail });

  if (body.action === 'create-user') {
    const email = String(body.email ?? '').trim().toLowerCase();
    const role = body.role === 'owner' ? 'owner' : 'staff';
    if (!EMAIL.test(email)) return json({ error: 'Enter a valid email address.' }, 400);

    const { data: existingId } = await sb.rpc('svc_user_id_by_email', { p_email: email });
    if (existingId) {
      // Only One Digital may link an existing account. An owner learns nothing about other businesses.
      const { data: elsewhere } = await sb.from('tenant_members').select('tenant_id').eq('user_id', existingId).neq('tenant_id', tenantId);
      if (!isAdmin && elsewhere?.length) return json({ error: denied }, 409);
      const { error } = await sb.from('tenant_members').upsert({ tenant_id: tenantId, user_id: existingId, role });
      if (error) return json({ error: isAdmin ? `Could not add: ${error.message}` : denied }, 409);
      await audit('team.added', { email, role });
      return json({ ok: true, existing: true });
    }

    const password = tempPassword();
    const { data: created, error } = await sb.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !created.user) return json({ error: isAdmin ? error?.message ?? denied : denied }, 400);
    await sb.from('profiles').upsert({ user_id: created.user.id, must_change_password: true });
    const { error: mErr } = await sb.from('tenant_members').insert({ tenant_id: tenantId, user_id: created.user.id, role });
    if (mErr) return json({ error: isAdmin ? `Could not add: ${mErr.message}` : denied }, 400);
    await audit('team.added', { email, role });
    return json({ ok: true, password });
  }

  if (body.action === 'reset-password') {
    const userId = String(body.userId ?? '');
    if (!UUID.test(userId)) return json({ error: 'Bad request' }, 400);
    const { data: member } = await sb.from('tenant_members').select('user_id').eq('tenant_id', tenantId).eq('user_id', userId).maybeSingle();
    if (!member) return json({ error: 'Not allowed' }, 403);
    const { data: targetAdmin } = await sb.from('platform_admins').select('user_id').eq('user_id', userId).maybeSingle();
    if (targetAdmin && !isAdmin) return json({ error: 'Not allowed' }, 403);
    const password = tempPassword();
    const { error } = await sb.auth.admin.updateUserById(userId, { password });
    if (error) return json({ error: 'Could not reset the password. Try again.' }, 400);
    await sb.from('profiles').upsert({ user_id: userId, must_change_password: true });
    await audit('team.password_reset', { user: userId });
    return json({ ok: true, password });
  }

  return json({ error: 'Bad request' }, 400);
}
