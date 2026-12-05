import { useCallback, useEffect, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { Session } from '@supabase/supabase-js';
import Home from './pages/Home';
import DocList from './pages/DocList';
import DocEdit from './pages/DocEdit';
import DocView from './pages/DocView';
import Pay from './pages/Pay';
import Clients from './pages/Clients';
import Items from './pages/Items';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Login, { AuthCard } from './pages/Login';
import PublicDoc from './pages/PublicDoc';
import Setup from './pages/Setup';
import Account from './pages/Account';
import TeamPage, { ActivityPage } from './pages/Team';
import Admin from './pages/Admin';
import { BackupEmail, MfaChallenge, MfaEnroll, SetPassword } from './pages/Security';
import { Building, Chart, Gear, Home as HomeI, InvoiceIcon, QuoteIcon, Users } from './components/Icons';
import BrandLogo from './components/BrandLogo';
import { supabase } from './lib/supabase';
import { demoToken, setMode, mode, type Role } from './lib/mode';
import { BLANK_SETTINGS, db, defaultsFor, openDemoDb, openTenantDb, setDefaults } from './db';
import { setLocalState, startSync, syncNow } from './lib/sync';
import { applyTheme, rememberBrand } from './lib/theme';
import { useSettingsState } from './lib/hooks';
import { backupSkipped, cachedCtx, getActive, loadCtx, logEvent, setActive, signOut, skipBackup, type Ctx } from './lib/account';
import type { Collection } from './types';

function Nav({ admin }: { admin: boolean }) {
  const { pathname } = useLocation();
  const st = useSettingsState();
  const isQuote = pathname.startsWith('/quotes') || pathname === '/new/quote';
  const isInv = pathname.startsWith('/invoices') || pathname === '/new/invoice';
  return (
    <nav className="nav" aria-label="Main">
      <div className="brand">{st && <BrandLogo s={st.s} height={30} />}</div>
      <NavLink to="/" end><HomeI /> Home</NavLink>
      <NavLink to="/quotes" className={() => (isQuote ? 'active' : '')}><QuoteIcon /> Quotes</NavLink>
      <NavLink to="/invoices" className={() => (isInv ? 'active' : '')}><InvoiceIcon /> Invoices</NavLink>
      <NavLink to="/clients"><Users /> Clients</NavLink>
      <NavLink to="/reports"><Chart /> Reports</NavLink>
      <NavLink to="/settings" className={({ isActive }) => 'desktop-only' + (isActive ? ' active' : '')}><Gear /> Settings</NavLink>
      {admin && <NavLink to="/admin" className={({ isActive }) => 'desktop-only' + (isActive ? ' active' : '')}><Building /> Console</NavLink>}
    </nav>
  );
}

/** The billing app for one business. Everything inside reads only that business's database. */
function Shell({ kind, admin, foreign, tenantName, tenantStatus, onSwitch }: { kind: 'cloud' | 'demo' | 'local'; admin: boolean; foreign: boolean; tenantName?: string; tenantStatus?: string; onSwitch: (id: string | null) => void }) {
  const { pathname } = useLocation();
  const st = useSettingsState();

  useEffect(() => {
    if (!st) return;
    applyTheme(st.s);
    document.title = st.s.companyName && st.s.companyName !== 'One Digital' ? `${st.s.companyName} · One Digital Billing` : 'One Digital Billing';
    if (kind === 'cloud' && !foreign && st.s.companyName) rememberBrand(st.s);
  }, [st, kind, foreign]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  if (!st) return null;
  const canSetUp = mode.role !== 'staff';
  const needsSetup = !st.s.setupDone && canSetUp && !pathname.startsWith('/admin');

  return (
    <>
      {kind === 'demo' && (
        <div className="ribbon" role="note">
          <span>Preview of your billing app. Try anything: changes stay on this device only.</span>
        </div>
      )}
      {kind === 'cloud' && admin && (foreign || tenantStatus === 'demo') && (
        <div className="ribbon" role="note">
          <span>Console: you are working inside {tenantName || st.s.companyName || 'a business'}{tenantStatus === 'demo' ? ' (demo, not handed over yet)' : ''}.</span>
          {foreign && <button type="button" className="btn" onClick={() => onSwitch(null)}>Back to my business</button>}
          <Link className="btn" to="/admin">Console</Link>
        </div>
      )}
      {needsSetup ? (
        <main className="main" style={{ paddingBottom: 0 }}>
          <Setup demoKind={kind} />
        </main>
      ) : (
        <div className="shell">
          <Nav admin={admin && kind === 'cloud'} />
          <main className="main">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/quotes" element={<DocList kind="quote" />} />
              <Route path="/invoices" element={<DocList kind="invoice" />} />
              <Route path="/new/:kind" element={<DocEdit key={pathname} />} />
              <Route path="/docs/:id" element={<DocView />} />
              <Route path="/docs/:id/edit" element={<DocEdit />} />
              <Route path="/docs/:id/pay" element={<Pay />} />
              <Route path="/clients" element={<Clients />} />
              <Route path="/items" element={<Items />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/setup" element={<Setup demoKind={kind} />} />
              {kind === 'cloud' && <Route path="/account" element={<Account />} />}
              {kind === 'cloud' && <Route path="/team" element={<TeamPage />} />}
              {kind === 'cloud' && <Route path="/activity" element={<ActivityPage />} />}
              {kind === 'cloud' && admin && <Route path="/admin/*" element={<Admin onOpen={onSwitch} />} />}
              <Route path="*" element={<Home />} />
            </Routes>
          </main>
        </div>
      )}
    </>
  );
}

/** Opens one business's database, starts its sync, then shows the app. */
function Workspace(props: { kind: 'cloud' | 'local'; tenantId: string; role: Role; admin: boolean; foreign: boolean; tenantName?: string; tenantStatus?: string; onSwitch: (id: string | null) => void }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let stop = () => {};
    let live = true;
    (async () => {
      setMode({ kind: props.kind, tenantId: props.tenantId, role: props.role, platformAdmin: props.admin });
      setDefaults(defaultsFor(props.tenantId));
      await openTenantDb(props.kind === 'local' ? 'local' : props.tenantId);
      if (!live) return;
      if (props.kind === 'cloud') {
        stop = startSync(props.tenantId);
        // First time on this device: fetch the business before deciding whether it needs setting up.
        if (!(await db.meta.get('lastPull')) && navigator.onLine) await syncNow();
        if (props.foreign) logEvent(props.tenantId, 'console_opened_business');
      } else setLocalState();
      if (live) setReady(true);
    })();
    return () => {
      live = false;
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (!ready) return <Loading />;
  return <Shell kind={props.kind} admin={props.admin} foreign={props.foreign} tenantName={props.tenantName} tenantStatus={props.tenantStatus} onSwitch={props.onSwitch} />;
}

function Loading() {
  return (
    <div className="center-screen">
      <span className="dot pulse" style={{ width: 14, height: 14 }} />
    </div>
  );
}

/** Demo / preview link: the business's look and sample data, kept on this device only. */
function DemoGate({ token }: { token: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'ended'>('loading');
  useEffect(() => {
    (async () => {
      setMode({ kind: 'demo', tenantId: 'demo', role: 'owner', platformAdmin: false });
      setDefaults(BLANK_SETTINGS);
      const key = token.slice(0, 24);
      const seeded = await openDemoDb(key);
      if (!supabase) return setState('ended');
      const { data, error } = await supabase.rpc('get_demo', { p_token: token });
      if (error || !data) {
        if (seeded && !navigator.onLine) return setState('ready');
        return setState('ended');
      }
      if (!seeded) {
        for (const r of data.rows as { collection: Collection; data: { id: string } }[]) {
          await (db[r.collection] as unknown as { put: (x: unknown) => Promise<unknown> }).put({ ...r.data, dirty: 0 });
        }
      }
      setLocalState();
      setState('ready');
    })();
  }, [token]);
  if (state === 'loading') return <Loading />;
  if (state === 'ended')
    return (
      <AuthCard title="This preview has ended" lead="Ask the person who sent it for a new link.">
        <span />
      </AuthCard>
    );
  return <Shell kind="demo" admin={false} foreign={false} onSwitch={() => {}} />;
}

type Step = 'loading' | 'challenge' | 'enroll' | 'password' | 'backup' | 'ready' | 'needs-update' | 'no-business' | 'error';

/** Signed-in flow: password, then two-step code, then the business this person belongs to. */
function CloudGate() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [step, setStep] = useState<Step>('loading');
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [active, setActiveState] = useState<string | null>(null);
  const [foreign, setForeign] = useState<{ name: string; status: string } | null>(null);
  const [tick, setTick] = useState(0);
  const again = useCallback(() => setTick((t) => t + 1), []);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      setSession(s);
      if (e === 'MFA_CHALLENGE_VERIFIED') again();
    });
    return () => data.subscription.unsubscribe();
  }, [again]);

  const userId = session?.user.id;
  useEffect(() => {
    if (!supabase || !userId) return;
    let live = true;
    (async () => {
      const sb = supabase!;
      const { data: aal } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      if (!live) return;
      if (aal?.currentLevel !== 'aal2' && aal?.nextLevel === 'aal2') return setStep('challenge');
      let c: Ctx | 'needs-update';
      try {
        c = await loadCtx(userId);
      } catch {
        return setStep('error');
      }
      if (!live) return;
      if (c === 'needs-update') return setStep('needs-update');
      setCtx(c);
      const mustChange = !!c.profile?.must_change_password || sessionStorage.getItem('od-set-password') === '1';
      if (mustChange && navigator.onLine) return setStep('password');
      if (aal?.currentLevel !== 'aal2') return setStep('enroll');
      if (!c.profile?.backup_email && navigator.onLine && !backupSkipped(userId)) return setStep('backup');
      const ids = c.tenants.map((t) => t.id);
      let a = getActive();
      if (!a || (!ids.includes(a) && !c.admin)) a = ids[0] ?? null;
      if (a && !ids.includes(a) && c.admin) {
        const { data: t } = await sb.from('tenants').select('name, status').eq('id', a).maybeSingle();
        if (!t) a = ids[0] ?? null;
        else setForeign(t as { name: string; status: string });
      } else setForeign(null);
      if (!a && !c.admin) return setStep('no-business');
      setActiveState(a);
      setStep('ready');
    })();
    return () => {
      live = false;
    };
  }, [userId, tick]);

  const onSwitch = useCallback(
    (id: string | null) => {
      setActive(id);
      setStep('loading');
      again();
    },
    [again]
  );

  if (session === undefined) return <Loading />;
  if (!session) return <Login />;
  switch (step) {
    case 'loading':
      return <Loading />;
    case 'challenge':
      return <MfaChallenge onDone={again} />;
    case 'password':
      return <SetPassword onDone={again} />;
    case 'enroll':
      return <MfaEnroll onDone={() => { logEvent(null, 'two_step_on'); again(); }} />;
    case 'backup':
      return <BackupEmail signInEmail={session.user.email ?? ''} onDone={again} onSkip={() => { skipBackup(session.user.id); again(); }} />;
    case 'needs-update':
      return (
        <AuthCard title="One last step on the server" lead="The database needs the multi-business update. Run supabase/multi-tenant.sql in Supabase, then reload this page.">
          <button className="btn gloss block" type="button" onClick={() => location.reload()}>Reload</button>
        </AuthCard>
      );
    case 'no-business':
      return (
        <AuthCard title="Your account is not linked yet" lead="Ask the person who set up your account to add you to your business.">
          <button className="btn ghost block" type="button" onClick={() => signOut({ force: true })}>Sign out</button>
        </AuthCard>
      );
    case 'error':
      return (
        <AuthCard title="Could not connect" lead="Check your internet connection and try again.">
          <button className="btn gloss block" type="button" onClick={again}>Try again</button>
        </AuthCard>
      );
  }
  const c = ctx ?? cachedCtx(session.user.id);
  if (!c) return <Loading />;
  if (!active)
    return (
      <div className="page screen">
        <Admin onOpen={onSwitch} standalone />
      </div>
    );
  const mine = c.tenants.find((t) => t.id === active);
  const role: Role = c.admin ? 'admin' : mine?.role ?? 'staff';
  return (
    <Workspace
      key={active}
      kind="cloud"
      tenantId={active}
      role={role}
      admin={c.admin}
      foreign={!mine}
      tenantName={mine?.name ?? foreign?.name}
      tenantStatus={mine?.status ?? foreign?.status}
      onSwitch={onSwitch}
    />
  );
}

export default function App() {
  const { pathname } = useLocation();
  if (demoToken) return <DemoGate token={demoToken} />;
  if (pathname.startsWith('/d/'))
    return (
      <Routes>
        <Route path="/d/:token" element={<PublicDoc />} />
      </Routes>
    );
  if (!supabase) return <Workspace kind="local" tenantId="local" role="owner" admin={false} foreign={false} onSwitch={() => {}} />;
  if (pathname === '/demo' || pathname.startsWith('/demo/')) return <Navigate to="/" replace />;
  return <CloudGate />;
}
