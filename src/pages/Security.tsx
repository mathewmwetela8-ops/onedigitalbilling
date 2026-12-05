import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Field } from '../components/ui';
import { AuthCard, useLoginBrand } from './Login';
import { signOut } from '../lib/account';

const codeInput = (code: string, setCode: (v: string) => void, id = 'otp') => (
  <Field id={id} label="6-digit code from your authenticator app">
    <input
      id={id}
      className="input otp"
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      value={code}
      onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
      required
      autoFocus
    />
  </Field>
);

function Err({ msg }: { msg: string }) {
  return msg ? <p role="alert" style={{ color: '#9a3412', fontSize: 14, fontWeight: 600 }}>{msg}</p> : null;
}

function SignOutLink() {
  return (
    <button type="button" className="btn block" style={{ background: 'transparent', color: 'var(--muted)', height: 40, fontSize: 14 }} onClick={() => signOut({ force: true })}>
      Sign out
    </button>
  );
}

/** Second step of every sign-in: the code from the authenticator app. */
export function MfaChallenge({ onDone }: { onDone: () => void }) {
  const brand = useLoginBrand();
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setErr('');
    const { data: f } = await supabase.auth.mfa.listFactors();
    const factor = f?.totp?.[0];
    if (!factor) {
      setBusy(false);
      return onDone();
    }
    // Try each authenticator the person has set up (main phone and backup phone).
    let ok = false;
    for (const fa of f.totp) {
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: fa.id, code });
      if (!error) {
        ok = true;
        break;
      }
    }
    setBusy(false);
    if (ok) onDone();
    else setErr(navigator.onLine ? 'That code did not work. Check the time on your phone and try the newest code.' : 'You are offline. Connect to confirm your code.');
  };
  return (
    <AuthCard brand={brand} title="Two-step sign-in" lead="Open your authenticator app and type the 6-digit code.">
      <form className="stack" onSubmit={verify}>
        {codeInput(code, setCode)}
        <Err msg={err} />
        <button className="btn gloss block" type="submit" disabled={busy || code.length !== 6}>Confirm</button>
        <p className="sub" style={{ textAlign: 'center' }}>Lost your phone? Ask the owner of your business account to reset your two-step sign-in.</p>
        <SignOutLink />
      </form>
    </AuthCard>
  );
}

/** Set up the authenticator app. Required for everyone before any data can be opened. */
export function MfaEnroll({ onDone, extra = false, onCancel }: { onDone: () => void; extra?: boolean; onCancel?: () => void }) {
  const brand = useLoginBrand();
  const [factor, setFactor] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    (async () => {
      if (!supabase) return;
      // Clear any half-finished set-up first.
      const { data } = await supabase.auth.mfa.listFactors();
      for (const f of data?.all ?? []) if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
      const { data: e, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: (extra ? 'Backup phone ' : 'Phone ') + new Date().toISOString().slice(0, 16) });
      if (!live) return;
      if (error || !e) return setErr(error?.message ?? 'Could not start set-up. Check your connection.');
      setFactor({ id: e.id, qr: e.totp.qr_code, secret: e.totp.secret });
    })();
    return () => {
      live = false;
    };
  }, [extra]);

  const verify = async (ev: React.FormEvent) => {
    ev.preventDefault();
    if (!supabase || !factor) return;
    setBusy(true);
    setErr('');
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    setBusy(false);
    if (error) setErr('That code did not work. Try the newest code in the app.');
    else onDone();
  };

  const body = (
    <form className="stack" onSubmit={verify}>
      <ol className="lead" style={{ paddingLeft: 18, lineHeight: 1.6, margin: 0 }}>
        <li>Install an authenticator app, for example Google Authenticator or Microsoft Authenticator.</li>
        <li>In the app, tap <strong>+</strong> and scan this code.</li>
        <li>Type the 6-digit code the app shows.</li>
      </ol>
      <div className="qr pop">{factor ? <img src={factor.qr} alt="QR code for your authenticator app" /> : null}</div>
      {factor && (
        <details>
          <summary className="sub" style={{ cursor: 'pointer' }}>Can't scan? Type this key instead</summary>
          <p className="secret" style={{ marginTop: 8 }}>{factor.secret}</p>
        </details>
      )}
      {codeInput(code, setCode, 'otp-new')}
      <Err msg={err} />
      <button className="btn gloss block" type="submit" disabled={busy || !factor || code.length !== 6}>Turn on two-step sign-in</button>
      {onCancel ? (
        <button type="button" className="btn ghost block" onClick={onCancel}>Cancel</button>
      ) : (
        <SignOutLink />
      )}
    </form>
  );
  if (extra) return body;
  return (
    <AuthCard brand={brand} title="Protect your account" lead="Every sign-in needs your password and a code from your phone. This keeps your business data safe even if someone learns your password.">
      {body}
    </AuthCard>
  );
}

/** First sign-in with a temporary password, or after a reset link. */
export function SetPassword({ onDone }: { onDone: () => void }) {
  const brand = useLoginBrand();
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (p1.length < 10) return setErr('Use at least 10 characters.');
    if (!/[a-z]/i.test(p1) || !/\d/.test(p1)) return setErr('Use letters and at least one number.');
    if (p1 !== p2) return setErr('The two passwords are not the same.');
    setBusy(true);
    setErr('');
    const { error } = await supabase.auth.updateUser({ password: p1 });
    if (error) {
      setBusy(false);
      return setErr(/same/i.test(error.message) ? 'Choose a password you have not used before.' : error.message);
    }
    await supabase.rpc('password_changed');
    sessionStorage.removeItem('od-set-password');
    setBusy(false);
    onDone();
  };
  return (
    <AuthCard brand={brand} title="Choose your own password" lead="At least 10 characters, with letters and a number. Only you should know it.">
      <form className="stack" onSubmit={submit}>
        <Field id="np1" label="New password">
          <input id="np1" className="input" type="password" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} required />
        </Field>
        <Field id="np2" label="Type it again">
          <input id="np2" className="input" type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} required />
        </Field>
        <Err msg={err} />
        <button className="btn gloss block" type="submit" disabled={busy}>Save password</button>
        <SignOutLink />
      </form>
    </AuthCard>
  );
}

export function BackupEmailForm({ current, signInEmail, onDone, compact = false }: { current?: string | null; signInEmail?: string; onDone: (email: string) => void; compact?: boolean }) {
  const [email, setEmail] = useState(current ?? '');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    const v = email.trim().toLowerCase();
    if (signInEmail && v === signInEmail.toLowerCase()) return setErr('Use a different email from the one you sign in with.');
    setBusy(true);
    setErr('');
    // Preferred: a database function (supabase/fix-backup-email.sql). Falls back to the table.
    let { error } = await supabase.rpc('set_backup_email', { p_email: v });
    if (error && /set_backup_email|PGRST202|schema cache|does not exist/i.test(`${error.code} ${error.message}`)) {
      const { data: u } = await supabase.auth.getUser();
      ({ error } = await supabase.from('profiles').upsert({ user_id: u.user?.id, backup_email: v, updated_at: new Date().toISOString() }));
    }
    setBusy(false);
    if (error) {
      console.error('backup email', error);
      setErr(navigator.onLine ? `Could not save (${error.code || 'error'}: ${error.message}). You can skip this for now and add it later in Settings.` : 'You are offline. Connect and try again, or skip for now.');
    }
    else onDone(v);
  };
  return (
    <form className="stack" onSubmit={submit}>
      <Field id="be" label="Backup email">
        <input id="be" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="another email you can open" required />
      </Field>
      <Err msg={err} />
      <button className={'btn block ' + (compact ? 'ghost' : 'gloss')} type="submit" disabled={busy}>Save backup email</button>
    </form>
  );
}

/** Asked once after two-step sign-in is on: a second email used to prove who you are if you are locked out. */
export function BackupEmail({ signInEmail, onDone, onSkip }: { signInEmail: string; onDone: () => void; onSkip: () => void }) {
  const brand = useLoginBrand();
  return (
    <AuthCard brand={brand} title="Add a backup email" lead="If you ever lose your phone or forget your password, we use this second email to check it is really you.">
      <BackupEmailForm signInEmail={signInEmail} onDone={onDone} />
      <button type="button" className="btn block" style={{ background: 'transparent', color: 'var(--forest)', height: 44 }} onClick={onSkip}>
        Skip for now
      </button>
      <p className="sub" style={{ textAlign: 'center', marginTop: -4 }}>You can add it later in Settings, under My account and security.</p>
    </AuthCard>
  );
}
