import { useEffect, useState } from 'react';
import type { Factor } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { Field, Sheet, TopBar, useToast } from '../components/ui';
import { BackupEmailForm, MfaEnroll } from './Security';
import { logEvent, signOut } from '../lib/account';
import { mode } from '../lib/mode';
import { Shield } from '../components/Icons';

/** The signed-in person's own security: password, authenticator phones, backup email, sign out. */
export default function Account() {
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [backup, setBackup] = useState<string | null>(null);
  const [factors, setFactors] = useState<Factor[]>([]);
  const [adding, setAdding] = useState(false);
  const [pw, setPw] = useState<{ a: string; b: string } | null>(null);
  const [unsynced, setUnsynced] = useState<'local' | 'global' | null>(null);

  const load = async () => {
    if (!supabase) return;
    const { data: u } = await supabase.auth.getUser();
    setEmail(u.user?.email ?? '');
    const { data: f } = await supabase.auth.mfa.listFactors();
    setFactors(f?.totp ?? []);
    const { data: p } = await supabase.from('profiles').select('backup_email').eq('user_id', u.user?.id ?? '').maybeSingle();
    setBackup(p?.backup_email ?? null);
  };
  useEffect(() => {
    load();
  }, []);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !pw) return;
    if (pw.a.length < 10 || !/\d/.test(pw.a)) return toast('Use at least 10 characters with a number');
    if (pw.a !== pw.b) return toast('The two passwords are not the same');
    const { error } = await supabase.auth.updateUser({ password: pw.a });
    if (error) return toast(error.message);
    logEvent(mode.tenantId, 'password_changed');
    setPw(null);
    toast('Password changed');
  };

  const removeFactor = async (f: Factor) => {
    if (!supabase) return;
    if (factors.length < 2) return toast('Add another phone first. Two-step sign-in must stay on.');
    const { error } = await supabase.auth.mfa.unenroll({ factorId: f.id });
    if (error) return toast(error.message);
    logEvent(mode.tenantId, 'authenticator_removed');
    toast('Phone removed');
    load();
  };

  const out = async (scope: 'local' | 'global') => {
    const r = await signOut({ everywhere: scope === 'global' });
    if (r === 'unsynced') setUnsynced(scope);
  };

  return (
    <div className="page screen">
      <TopBar title="My account and security" back="/settings" />
      <div className="card row" style={{ background: 'var(--mint)' }}>
        <span className="avatar" style={{ background: 'var(--leaf)', color: 'var(--on-leaf)' }}><Shield /></span>
        <span className="grow">
          <span className="title" style={{ display: 'block' }}>{email}</span>
          <span className="sub" style={{ display: 'block' }}>Password + two-step sign-in {factors.length ? 'on' : 'off'}{backup ? ' + backup email' : ''}</span>
        </span>
      </div>

      <p className="section-label">Password</p>
      <div className="card stack">
        {pw ? (
          <form className="stack" onSubmit={changePassword}>
            <Field id="pa" label="New password">
              <input id="pa" className="input" type="password" autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} />
            </Field>
            <Field id="pb" label="Type it again">
              <input id="pb" className="input" type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
            </Field>
            <div className="grid2">
              <button type="button" className="btn ghost" onClick={() => setPw(null)}>Cancel</button>
              <button type="submit" className="btn gloss">Save</button>
            </div>
          </form>
        ) : (
          <button type="button" className="btn ghost" onClick={() => setPw({ a: '', b: '' })}>Change password</button>
        )}
      </div>

      <p className="section-label">Two-step sign-in phones</p>
      <div className="card stack">
        {factors.map((f) => (
          <div key={f.id} className="row" style={{ padding: 8 }}>
            <span className="grow">
              <span className="title" style={{ display: 'block' }}>{f.friendly_name?.replace(/ \d{4}-.*$/, '') || 'Authenticator'}</span>
              <span className="sub" style={{ display: 'block' }}>Added {new Date(f.created_at).toLocaleDateString('en-GB')}</span>
            </span>
            <button type="button" className="btn danger small" onClick={() => removeFactor(f)}>Remove</button>
          </div>
        ))}
        <p className="sub">Add a second phone (for example a spouse's or a work phone) so you are never locked out.</p>
        <button type="button" className="btn ghost" onClick={() => setAdding(true)}>Add a backup phone</button>
      </div>

      <p className="section-label">Backup email</p>
      <div className="card stack">
        <p className="sub">Used to check it is really you if you lose your phone or password.</p>
        <BackupEmailForm key={backup ?? ''} current={backup} signInEmail={email} compact onDone={(v) => { setBackup(v); toast('Backup email saved'); }} />
      </div>

      <p className="section-label">Sign out</p>
      <div className="card stack">
        <p className="sub">Signing out removes this business's data from this device. It stays safe online.</p>
        <div className="grid2">
          <button type="button" className="btn danger" onClick={() => out('local')}>Sign out here</button>
          <button type="button" className="btn danger" onClick={() => out('global')}>Sign out on all devices</button>
        </div>
      </div>

      <Sheet open={adding} onClose={() => setAdding(false)} label="Add a backup phone">
        {adding && (
          <div className="stack">
            <h2 className="h2" style={{ fontSize: 20 }}>Add a backup phone</h2>
            <MfaEnroll extra onCancel={() => setAdding(false)} onDone={() => { setAdding(false); toast('Backup phone added'); logEvent(mode.tenantId, 'authenticator_added'); load(); }} />
          </div>
        )}
      </Sheet>
      <Sheet open={!!unsynced} onClose={() => setUnsynced(null)} label="Unsynced changes">
        <div className="stack">
          <h2 className="h2" style={{ fontSize: 20 }}>Some changes are not online yet</h2>
          <p className="lead">Connect to the internet and wait a moment so nothing is lost. Signing out now deletes them from this device.</p>
          <button type="button" className="btn ghost block" onClick={() => setUnsynced(null)}>Wait</button>
          <button type="button" className="btn danger block" onClick={() => signOut({ everywhere: unsynced === 'global', force: true })}>Sign out anyway</button>
        </div>
      </Sheet>
    </div>
  );
}
