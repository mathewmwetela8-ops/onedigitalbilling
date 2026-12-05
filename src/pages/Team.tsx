import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Field, Sheet, TopBar, useToast } from '../components/ui';
import { adminApi } from '../lib/account';
import { mode, canEditSettings } from '../lib/mode';
import { initials } from '../lib/format';
import { Copy, Plus, WhatsApp } from '../components/Icons';

type Member = { user_id: string; email: string; role: 'owner' | 'staff'; mfa: boolean; backup_email: string | null; last_sign_in: string | null; is_you: boolean };

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'Never');

/** Shows a new temporary password once, with buttons to copy or send it. */
function PasswordCard({ email, password, onClose }: { email: string; password: string; onClose: () => void }) {
  const toast = useToast();
  const text = `Your billing app sign-in:\n${location.origin}\nEmail: ${email}\nTemporary password: ${password}\n\nYou will choose your own password and set up two-step sign-in the first time you sign in.`;
  return (
    <div className="stack">
      <h2 className="h2" style={{ fontSize: 20 }}>Share these sign-in details</h2>
      <p className="lead">This password is shown only once. It works one time: they must choose their own password and turn on two-step sign-in.</p>
      <div className="kv"><span>Email</span><strong>{email}</strong></div>
      <p className="secret otp" style={{ letterSpacing: 2, fontSize: 20 }}>{password}</p>
      <div className="grid2">
        <button type="button" className="btn ghost" onClick={async () => { await navigator.clipboard?.writeText(text); toast('Copied'); }}><Copy /> Copy</button>
        <a className="btn wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener"><WhatsApp /> WhatsApp</a>
      </div>
      <button type="button" className="btn gloss block" onClick={onClose}>Done</button>
    </div>
  );
}

export function TeamPanel({ tenantId }: { tenantId: string }) {
  const toast = useToast();
  const [team, setTeam] = useState<Member[] | null>(null);
  const [adding, setAdding] = useState<{ email: string; role: 'owner' | 'staff' } | null>(null);
  const [shown, setShown] = useState<{ email: string; password: string } | null>(null);
  const [sel, setSel] = useState<Member | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc('tenant_team', { t: tenantId });
    setTeam(error ? [] : (data as Member[]));
  }, [tenantId]);
  useEffect(() => {
    load();
  }, [load]);

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adding) return;
    setBusy(true);
    try {
      const r = await adminApi({ action: 'create-user', tenantId, email: adding.email, role: adding.role });
      setAdding(null);
      if (r.password) setShown({ email: adding.email, password: r.password });
      else toast('Added. They sign in with their existing password.');
      load();
    } catch (err) {
      toast((err as Error).message);
    }
    setBusy(false);
  };

  const resetPassword = async (m: Member) => {
    setBusy(true);
    try {
      const r = await adminApi({ action: 'reset-password', tenantId, userId: m.user_id });
      setSel(null);
      if (r.password) setShown({ email: m.email, password: r.password });
    } catch (err) {
      toast((err as Error).message);
    }
    setBusy(false);
  };
  const reset2fa = async (m: Member) => {
    const { data } = await supabase!.rpc('reset_mfa', { t: tenantId, u: m.user_id });
    toast(data ? 'Two-step sign-in reset. They set it up again next time they sign in.' : 'Could not reset');
    setSel(null);
    load();
  };
  const removeMember = async (m: Member) => {
    const { data } = await supabase!.rpc('remove_member', { t: tenantId, u: m.user_id });
    toast(data ? 'Removed from this business' : 'Could not remove');
    setSel(null);
    load();
  };

  return (
    <div className="stack">
      <div className="list stagger">
        {(team ?? []).map((m) => (
          <button type="button" key={m.user_id} className="row card" onClick={() => !m.is_you && setSel(m)}>
            <span className="avatar">{initials(m.email.split('@')[0].replace(/[._-]/g, ' ')) || '?'}</span>
            <span className="grow">
              <span className="title ellipsis" style={{ display: 'block' }}>{m.email}{m.is_you ? ' (you)' : ''}</span>
              <span className="sub" style={{ display: 'block' }}>{m.role === 'owner' ? 'Owner' : 'Staff'} · last sign-in {when(m.last_sign_in)}</span>
            </span>
            <span className={'chip ' + (m.mfa ? 'chip-paid' : 'chip-orange')}>{m.mfa ? '2-step on' : 'No 2-step yet'}</span>
          </button>
        ))}
        {team && !team.length && <p className="sub">No one yet.</p>}
      </div>
      <button type="button" className="btn gloss block" onClick={() => setAdding({ email: '', role: 'staff' })}><Plus /> Add a person</button>

      <Sheet open={!!adding} onClose={() => setAdding(null)} label="Add a person">
        {adding && (
          <form className="stack" onSubmit={add}>
            <h2 className="h2" style={{ fontSize: 20 }}>Add a person</h2>
            <Field id="ae" label="Their email">
              <input id="ae" className="input" type="email" value={adding.email} onChange={(e) => setAdding({ ...adding, email: e.target.value })} required autoFocus />
            </Field>
            <div className="tabs" role="radiogroup" aria-label="Role">
              {(['staff', 'owner'] as const).map((r) => (
                <button key={r} type="button" role="radio" aria-checked={adding.role === r} className={adding.role === r ? 'on' : ''} onClick={() => setAdding({ ...adding, role: r })}>
                  {r === 'staff' ? 'Staff' : 'Owner'}
                </button>
              ))}
            </div>
            <p className="sub">{adding.role === 'staff' ? 'Staff make quotes, invoices and payments.' : 'Owners can also change business details, bank details, the team and see the activity log.'}</p>
            <button type="submit" className="btn gloss block" disabled={busy}>Create sign-in</button>
          </form>
        )}
      </Sheet>
      <Sheet open={!!shown} onClose={() => setShown(null)} label="Sign-in details">
        {shown && <PasswordCard email={shown.email} password={shown.password} onClose={() => setShown(null)} />}
      </Sheet>
      <Sheet open={!!sel} onClose={() => setSel(null)} label="Person">
        {sel && (
          <div className="stack">
            <h2 className="h2 ellipsis" style={{ fontSize: 20 }}>{sel.email}</h2>
            <div className="kv"><span>Role</span><strong>{sel.role === 'owner' ? 'Owner' : 'Staff'}</strong></div>
            <div className="kv"><span>Two-step sign-in</span><strong>{sel.mfa ? 'On' : 'Not set up yet'}</strong></div>
            <div className="kv"><span>Backup email</span><strong>{sel.backup_email || 'Not added'}</strong></div>
            <p className="sub">Before resetting anything, check it is really them, for example by a call or a message to their backup email.</p>
            <button type="button" className="btn ghost block" disabled={busy} onClick={() => resetPassword(sel)}>Give a new temporary password</button>
            {sel.mfa && <button type="button" className="btn ghost block" onClick={() => reset2fa(sel)}>Reset two-step sign-in (lost phone)</button>}
            <button type="button" className="btn danger block" onClick={() => removeMember(sel)}>Remove from this business</button>
          </div>
        )}
      </Sheet>
    </div>
  );
}

const ACTION_TEXT: Record<string, string> = {
  created: 'created', updated: 'changed', deleted: 'deleted', restored: 'restored'
};
const WHAT: Record<string, string> = { docs: 'Document', payments: 'Payment', clients: 'Client', items: 'Item', settings: 'Business settings' };

function describe(action: string, detail: Record<string, unknown>): string {
  const [a, b] = action.split('.');
  if (WHAT[a]) return `${WHAT[a]} ${detail.label ? `"${detail.label}" ` : ''}${ACTION_TEXT[b] ?? b}${detail.amount ? ` (K ${detail.amount})` : ''}`;
  const map: Record<string, string> = {
    'team.added': `Person added: ${detail.email ?? ''}`,
    'team.removed': 'Person removed',
    'team.2fa_reset': 'Two-step sign-in reset for a person',
    'team.password_reset': 'Temporary password given to a person',
    'app.two_step_on': 'Two-step sign-in turned on',
    'app.password_changed': 'Password changed',
    'app.authenticator_added': 'Backup phone added',
    'app.authenticator_removed': 'Authenticator phone removed',
    'app.console_opened_business': 'Opened by your provider for support',
    'console.business_created': 'Business created',
    'console.status': `Status set to ${detail.status ?? ''}`,
    'console.went_live': 'Handed over and live',
    'console.demo_link': 'Preview link created'
  };
  return map[action] ?? action;
}

type Log = { id: number; at: string; action: string; detail: Record<string, unknown>; user_id: string | null };

export function ActivityPanel({ tenantId }: { tenantId: string }) {
  const [rows, setRows] = useState<Log[] | null>(null);
  const [emails, setEmails] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!supabase) return;
    supabase
      .from('audit_log')
      .select('id, at, action, detail, user_id')
      .eq('tenant_id', tenantId)
      .order('at', { ascending: false })
      .limit(200)
      .then(({ data }) => setRows((data as Log[]) ?? []));
    supabase.rpc('tenant_team', { t: tenantId }).then(({ data }) => {
      const m: Record<string, string> = {};
      for (const r of (data as Member[]) ?? []) m[r.user_id] = r.email;
      setEmails(m);
    });
  }, [tenantId]);
  return (
    <div className="list">
      {rows?.map((r) => (
        <div key={r.id} className="row" style={{ alignItems: 'flex-start' }}>
          <span className="dot" style={{ marginTop: 6, flex: '0 0 auto' }} />
          <span className="grow">
            <span className="title" style={{ display: 'block', fontSize: 14 }}>{describe(r.action, r.detail ?? {})}</span>
            <span className="sub" style={{ display: 'block' }}>{when(r.at)} · {(r.user_id && emails[r.user_id]) || (r.user_id ? 'Support' : 'System')}</span>
          </span>
        </div>
      ))}
      {rows && !rows.length && <p className="sub">Nothing yet.</p>}
      {!rows && <p className="sub">Loading…</p>}
    </div>
  );
}

export default function TeamPage() {
  if (!canEditSettings()) return <div className="page"><TopBar title="Team" back="/settings" /><p className="lead">Only the business owner can manage the team.</p></div>;
  return (
    <div className="page screen">
      <TopBar title="Team and sign-ins" back="/settings" />
      <p className="lead" style={{ marginBottom: 14 }}>Everyone who can sign in to this business. Each person has their own password and two-step sign-in.</p>
      <TeamPanel tenantId={mode.tenantId} />
    </div>
  );
}

export function ActivityPage() {
  if (!canEditSettings()) return <div className="page"><TopBar title="Activity" back="/settings" /><p className="lead">Only the business owner can see the activity log.</p></div>;
  return (
    <div className="page screen">
      <TopBar title="Activity log" back="/settings" />
      <p className="lead" style={{ marginBottom: 14 }}>Who did what, and when. This record cannot be edited or deleted from the app.</p>
      <ActivityPanel tenantId={mode.tenantId} />
    </div>
  );
}
