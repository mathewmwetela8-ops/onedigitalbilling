import { useEffect, useState, type ReactNode } from 'react';
import { supabase } from '../lib/supabase';
import { Field } from '../components/ui';
import BrandLogo from '../components/BrandLogo';
import { applyTheme, rememberedBrand, type Brand } from '../lib/theme';

/** Shared layout for the sign-in and security screens. Shows the business's own brand when known. */
export function AuthCard({ brand, title, lead, children }: { brand?: Brand | null; title: string; lead?: ReactNode; children: ReactNode }) {
  return (
    <div className="hero center-screen">
      <div className="blob" style={{ position: 'absolute', width: 300, height: 300, right: -100, top: -80, borderRadius: '50%', background: 'rgba(var(--leaf-rgb),.16)' }} />
      <div className="blob" style={{ position: 'absolute', width: 200, height: 200, left: -80, bottom: -60, borderRadius: '50%', background: 'rgba(var(--leaf-rgb),.1)', animationDelay: '-4s' }} />
      <div className="card screen stack" style={{ width: '100%', maxWidth: 420, padding: 24, position: 'relative' }}>
        {brand?.logo || brand?.companyName ? (
          <div style={{ alignSelf: 'flex-start', marginBottom: 6 }}>
            <BrandLogo s={brand as Required<Brand>} on="light" height={36} />
          </div>
        ) : (
          <span className="pop" aria-hidden="true" style={{ width: 52, height: 52, borderRadius: 16, background: 'linear-gradient(180deg,var(--forest-2),var(--forest))', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 10px 22px rgba(var(--forest-rgb),.3)' }}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="10" width="16" height="11" rx="2.5" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></svg>
          </span>
        )}
        <h1 className="h1" style={{ fontSize: 24 }}>{title}</h1>
        {lead && <p className="lead" style={{ marginTop: -4 }}>{lead}</p>}
        {children}
      </div>
    </div>
  );
}

export function useLoginBrand(): Brand | null {
  const [brand, setBrand] = useState<Brand | null>(() => rememberedBrand());
  useEffect(() => {
    if (brand) {
      applyTheme(brand);
      return;
    }
    // A business on its own web address (for example billing.theirbusiness.com) gets its own sign-in page.
    const host = location.hostname;
    if (!supabase || host === 'localhost' || host.endsWith('.vercel.app')) return;
    supabase.rpc('brand_for_host', { p_host: host }).then(({ data }) => {
      if (data) {
        setBrand(data as Brand);
        applyTheme(data as Brand);
      }
    });
  }, [brand]);
  return brand;
}

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [reset, setReset] = useState(false);
  const brand = useLoginBrand();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setErr('');
    if (reset) {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/' });
      // Same answer whether or not the email exists.
      setErr(error && !/rate|limit/i.test(error.message) ? 'Could not send the email. Try again in a few minutes.' : error ? error.message : 'If that email has an account, a link to set a new password is on its way.');
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setErr(!navigator.onLine ? 'You are offline. Connect once to sign in.' : /invalid login credentials/i.test(error.message) ? 'Wrong email or password.' : error.message);
    }
    setBusy(false);
  };

  return (
    <AuthCard brand={brand} title={reset ? 'Reset your password' : brand?.companyName ? `Welcome back` : 'Sign in'} lead={reset ? 'We will email you a link.' : 'Sign in once. After that the app works even without internet.'}>
      <form onSubmit={submit} className="stack">
        <Field id="le" label="Email">
          <input id="le" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
        </Field>
        {!reset && (
          <Field id="lp" label="Password">
            <input id="lp" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
        )}
        {err && <p role="alert" style={{ color: reset && !/could not/i.test(err) ? 'var(--leaf-ink)' : '#9a3412', fontSize: 14, fontWeight: 600 }}>{err}</p>}
        <button className="btn gloss block" type="submit" disabled={busy}>{reset ? 'Send reset link' : 'Sign in'}</button>
        <button type="button" className="btn block" style={{ background: 'transparent', color: 'var(--forest)', height: 40 }} onClick={() => { setReset(!reset); setErr(''); }}>
          {reset ? 'Back to sign in' : 'Forgot password?'}
        </button>
      </form>
    </AuthCard>
  );
}
