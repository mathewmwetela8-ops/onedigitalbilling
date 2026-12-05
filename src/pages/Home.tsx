import { useState, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Arrow, Chart, Check, Gear, InvoiceIcon, NewInvoice, NewQuote, QuoteIcon, Users, WhatsApp } from '../components/Icons';
import { useOnline, useSettings, useSyncState } from '../lib/hooks';
import BrandLogo from '../components/BrandLogo';

export default function Home() {
  const nav = useNavigate();
  const online = useOnline();
  const sync = useSyncState();
  const settings = useSettings();
  const [t, setT] = useState({ x: 0, y: 0 });
  const move = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    setT({ x: (e.clientX - r.left) / r.width - 0.5, y: (e.clientY - r.top) / r.height - 0.5 });
  };
  const par = (k: number) => ({ position: 'absolute' as const, inset: 0, transition: 'transform .45s ease-out', transform: `translate(${t.x * k}px, ${t.y * k * 0.8}px)` });
  const badge = !online ? 'Offline: saving on this device' : sync === 'syncing' ? 'Syncing…' : sync === 'synced' ? 'Online and synced' : 'Works offline';

  return (
    <div className="screen">
      <div className="hero" onMouseMove={move} onMouseLeave={() => setT({ x: 0, y: 0 })}>
        <div className="blob" style={{ position: 'absolute', width: 260, height: 260, right: -90, top: -70, borderRadius: '50%', background: 'rgba(var(--leaf-rgb),.16)' }} />
        <div className="blob" style={{ position: 'absolute', width: 180, height: 180, left: -70, top: 250, borderRadius: '50%', background: 'rgba(var(--leaf-rgb),.10)', animationDelay: '-3s' }} />
        <div className="hero-inner">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative', zIndex: 2 }}>
            <BrandLogo s={settings} height={30} className="hero-logo" />
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <span className="badge"><span className={'dot pulse' + (online ? '' : ' off')} />{badge}</span>
              <Link to="/settings" className="btn iconbtn" aria-label="Settings" style={{ background: 'rgba(255,255,255,.12)', color: '#fff', width: 40, height: 40 }}>
                <Gear size={20} />
              </Link>
            </div>
          </div>

          <div style={{ position: 'relative', height: 220, marginTop: 8, maxWidth: 420, marginInline: 'auto' }} aria-hidden="true">
            <div style={par(-18)}>
              <div className="paper float" style={{ ['--r' as string]: '-8deg', left: 24, top: 26 }}>
                <p style={{ fontSize: 10, fontWeight: 800, color: 'var(--leaf-ink)', letterSpacing: 1.2 }}>QUOTATION</p>
                <div className="ln" style={{ width: '70%', marginTop: 12 }} />
                <div className="ln" style={{ width: '90%' }} />
                <div className="ln" style={{ width: '55%' }} />
                <div className="tot" style={{ background: 'var(--forest)', color: '#fff' }}>K 500</div>
              </div>
            </div>
            <div style={par(18)}>
              <div className="paper float" style={{ ['--r' as string]: '7deg', animationDelay: '-2s', right: 24, top: 40 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <p style={{ fontSize: 10, fontWeight: 800, color: 'var(--leaf-ink)', letterSpacing: 1.2 }}>INVOICE</p>
                  <span style={{ fontSize: 9, fontWeight: 800, background: 'var(--mint-2)', color: 'var(--forest)', padding: '2px 6px', borderRadius: 999 }}>PAID</span>
                </div>
                <div className="ln" style={{ width: '80%', marginTop: 12 }} />
                <div className="ln" style={{ width: '60%' }} />
                <div className="ln" style={{ width: '85%' }} />
                <div className="tot" style={{ background: 'var(--leaf)', color: 'var(--on-leaf)' }}>K 500</div>
              </div>
            </div>
            <div className="hop" style={{ position: 'absolute', left: '50%', top: 92, marginLeft: -22, width: 44, height: 44, borderRadius: '50%', background: 'linear-gradient(180deg,var(--leaf-2),var(--leaf))', boxShadow: '0 8px 20px rgba(var(--leaf-rgb),.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 3 }}>
              <Arrow stroke="var(--on-leaf)" />
            </div>
            <div style={par(30)}>
              <span className="float" style={{ position: 'absolute', left: 0, top: 168, width: 42, height: 42, borderRadius: '50%', background: 'linear-gradient(180deg,#ffe08a,#f5b700)', color: '#5a3e00', fontWeight: 800, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 18px rgba(0,0,0,.25)', animationDelay: '-1s' }}>K</span>
              <span className="float" style={{ position: 'absolute', right: 4, top: 18, width: 40, height: 40, borderRadius: 12, background: 'linear-gradient(180deg,#4be383,#25d366)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 18px rgba(0,0,0,.25)', animationDelay: '-2.5s' }}>
                <WhatsApp stroke="#04301a" />
              </span>
              <span className="float" style={{ position: 'absolute', left: 150, top: 0, width: 36, height: 36, borderRadius: '50%', background: 'rgba(255,255,255,.16)', display: 'flex', alignItems: 'center', justifyContent: 'center', animationDelay: '-4s' }}>
                <Check size={18} stroke="#fff" />
              </span>
              <span className="float" style={{ position: 'absolute', right: 20, top: 190, width: 40, height: 40, borderRadius: 12, background: 'rgba(255,255,255,.16)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', animationDelay: '-3s' }}>
                <Chart size={20} />
              </span>
            </div>
          </div>

          <div style={{ position: 'relative', zIndex: 2, marginTop: 6 }}>
            <h1 className="screen" style={{ color: '#fff', fontSize: 28, lineHeight: 1.2, fontWeight: 800 }}>
              Quotes and invoices,
              <br />
              <span style={{ color: 'var(--leaf)' }}>done in seconds.</span>
            </h1>
            <p className="screen" style={{ marginTop: 10, color: 'var(--soft)', fontSize: 14, lineHeight: 1.5, maxWidth: 460, animationDelay: '.1s' }}>
              Create a quote, send it on WhatsApp, turn it into an invoice and track who has paid. With or without internet.
            </p>
          </div>
        </div>
      </div>

      <div className="panel">
        <div className="panel-inner">
          <div className="grid2 stagger">
            <button type="button" className="btn leaf bigtile" onClick={() => nav('/new/quote')}>
              <span className="ico" style={{ background: 'rgba(255,255,255,.55)' }}><NewQuote size={22} width={2.4} /></span>
              New quotation
            </button>
            <button type="button" className="btn gloss bigtile" onClick={() => nav('/new/invoice')}>
              <span className="ico" style={{ background: 'rgba(255,255,255,.16)' }}><NewInvoice size={22} width={2.4} /></span>
              New invoice
            </button>
          </div>
          <div className="minis stagger">
            <Link to="/quotes" className="minitile">
              <span className="ico" style={{ background: 'linear-gradient(180deg,var(--mint),var(--mint-2))', color: 'var(--forest)' }}><QuoteIcon /></span>
              Quotes
            </Link>
            <Link to="/invoices" className="minitile">
              <span className="ico" style={{ background: 'linear-gradient(180deg,#e6eeff,#d3e0ff)', color: '#1e40af' }}><InvoiceIcon /></span>
              Invoices
            </Link>
            <Link to="/clients" className="minitile">
              <span className="ico" style={{ background: 'linear-gradient(180deg,#fff1d6,#ffe2a8)', color: '#7a4b00' }}><Users /></span>
              Clients
            </Link>
            <Link to="/reports" className="minitile">
              <span className="ico" style={{ background: 'linear-gradient(180deg,#f2e9ff,#e3d3ff)', color: '#5b21b6' }}><Chart /></span>
              Reports
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
