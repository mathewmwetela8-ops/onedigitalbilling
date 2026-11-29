import { useEffect, useState } from 'react';
import { NavLink, Route, Routes, useLocation } from 'react-router-dom';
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
import Login from './pages/Login';
import PublicDoc from './pages/PublicDoc';
import { Chart, Gear, Home as HomeI, InvoiceIcon, QuoteIcon, Users } from './components/Icons';
import { supabase } from './lib/supabase';

function Nav() {
  const { pathname } = useLocation();
  const isQuote = pathname.startsWith('/quotes') || pathname === '/new/quote';
  const isInv = pathname.startsWith('/invoices') || pathname === '/new/invoice';
  return (
    <nav className="nav" aria-label="Main">
      <div className="brand"><img src="/logo-white.png" alt="One Digital" /></div>
      <NavLink to="/" end><HomeI /> Home</NavLink>
      <NavLink to="/quotes" className={() => (isQuote ? 'active' : '')}><QuoteIcon /> Quotes</NavLink>
      <NavLink to="/invoices" className={() => (isInv ? 'active' : '')}><InvoiceIcon /> Invoices</NavLink>
      <NavLink to="/clients"><Users /> Clients</NavLink>
      <NavLink to="/reports"><Chart /> Reports</NavLink>
      <NavLink to="/settings" className={({ isActive }) => 'desktop-only' + (isActive ? ' active' : '')}><Gear /> Settings</NavLink>
    </nav>
  );
}

export default function App() {
  const { pathname } = useLocation();
  const [session, setSession] = useState<Session | null | undefined>(supabase ? undefined : null);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  if (pathname.startsWith('/d/'))
    return (
      <Routes>
        <Route path="/d/:token" element={<PublicDoc />} />
      </Routes>
    );
  if (session === undefined) return null;
  if (supabase && !session) return <Login />;

  return (
    <div className="shell">
      <Nav />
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
          <Route path="*" element={<Home />} />
        </Routes>
      </main>
    </div>
  );
}
