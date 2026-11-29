import { useState } from 'react';
import { supabase } from '../lib/supabase';
import { Field } from '../components/ui';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [reset, setReset] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setErr('');
    if (reset) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/settings' });
      setErr(error ? error.message : 'Check your email for a link to set a new password.');
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setErr(!navigator.onLine ? 'You are offline. Connect once to sign in.' : /invalid login credentials/i.test(error.message) ? 'Wrong email or password.' : error.message);
    }
    setBusy(false);
  };

  return (
    <div className="hero" style={{ minHeight: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div className="blob" style={{ position: 'absolute', width: 300, height: 300, right: -100, top: -80, borderRadius: '50%', background: 'rgba(46,204,113,.16)' }} />
      <form onSubmit={submit} className="card screen stack" style={{ width: '100%', maxWidth: 400, padding: 24, position: 'relative' }}>
        <img src="/logo-green.png" alt="One Digital" style={{ height: 34, alignSelf: 'flex-start', marginBottom: 6 }} />
        <h1 className="h1" style={{ fontSize: 24 }}>{reset ? 'Reset your password' : 'Welcome back'}</h1>
        <p className="lead" style={{ marginTop: -4 }}>Sign in once. After that the app works even without internet.</p>
        <Field id="le" label="Email">
          <input id="le" className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        {!reset && (
          <Field id="lp" label="Password">
            <input id="lp" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
        )}
        {err && <p role="alert" style={{ color: '#9a3412', fontSize: 14, fontWeight: 600 }}>{err}</p>}
        <button className="btn gloss block" type="submit" disabled={busy}>{reset ? 'Send reset link' : 'Sign in'}</button>
        <button type="button" className="btn block" style={{ background: 'transparent', color: 'var(--forest)', height: 40 }} onClick={() => { setReset(!reset); setErr(''); }}>
          {reset ? 'Back to sign in' : 'Forgot password?'}
        </button>
      </form>
    </div>
  );
}
