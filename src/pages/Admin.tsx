import { useCallback, useEffect, useState } from 'react';
import { Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { Field, Sheet, TopBar, useToast } from '../components/ui';
import { ActivityPanel, TeamPanel } from './Team';
import { signOut } from '../lib/account';
import { Building, Copy, Plus, Sparkle, WhatsApp } from '../components/Icons';

/**
 * One Digital console. Only platform admins reach it: the menu item is hidden for everyone else,
 * and every query and function behind it is refused by the database unless the caller is a
 * platform admin who passed two-step sign-in.
 */
type Tenant = { id: string; name: string; status: 'demo' | 'active' | 'suspended'; domain: string | null; created_at: string };
type DemoLink = { token: string; created_at: string; expires_at: string; revoked: boolean; opened_count: number; last_opened_at: string | null };

const STATUS_TEXT = { demo: 'Demo', active: 'Live', suspended: 'Suspended' };
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const demoUrl = (t: string) => `${location.origin}/demo/${t}`;

function TenantList({ onOpen, standalone }: { onOpen: (id: string) => void; standalone?: boolean }) {
  const nav = useNavigate();
  const toast = useToast();
  const [rows, setRows] = useState<Tenant[] | null>(null);
  const [q, setQ] = useState('');
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    supabase
      ?.from('tenants')
      .select('id, name, status, domain, created_at')
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (error) toast('Could not load businesses');
        setRows((data as Tenant[]) ?? []);
      });
  }, [toast]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !name?.trim()) return;
    const { data, error } = await supabase.rpc('admin_create_tenant', { p_name: name.trim() });
    if (error) return toast('Could not create the business');
    setName(null);
    toast('Business created. Set it up step by step.');
    onOpen(data as string);
  };

  const shown = (rows ?? []).filter((t) => t.name.toLowerCase().includes(q.toLowerCase()));
  const count = (s: Tenant['status']) => (rows ?? []).filter((t) => t.status === s).length;

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h1 className="h1">Console</h1>
        <button type="button" className="btn gloss small" onClick={() => setName('')}><Plus size={18} /> New business</button>
      </div>
      <p className="lead">Only One Digital sees this page. Each business only ever sees its own app.</p>
      <div className="grid2" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))', marginTop: 14 }}>
        <div className="card stat"><p className="k">Live</p><p className="v">{count('active')}</p></div>
        <div className="card stat"><p className="k">In demo</p><p className="v">{count('demo')}</p></div>
        <div className="card stat"><p className="k">Suspended</p><p className="v">{count('suspended')}</p></div>
      </div>
      {!!rows?.length && <input className="input" style={{ margin: '14px 0' }} placeholder="Search businesses" aria-label="Search businesses" value={q} onChange={(e) => setQ(e.target.value)} />}
      <div className="list stagger">
        {shown.map((t) => (
          <button type="button" key={t.id} className="row card lift" onClick={() => nav(`/admin/${t.id}`)}>
            <span className="avatar" style={{ background: 'var(--forest-2)' }}><Building /></span>
            <span className="grow">
              <span className="title ellipsis" style={{ display: 'block' }}>{t.name}</span>
              <span className="sub" style={{ display: 'block' }}>Since {day(t.created_at)}{t.domain ? ` · ${t.domain}` : ''}</span>
            </span>
            <span className={'chip chip-' + t.status}>{STATUS_TEXT[t.status]}</span>
          </button>
        ))}
        {rows && !rows.length && <div className="empty card">No businesses yet.</div>}
      </div>
      {standalone && (
        <button type="button" className="btn danger block" style={{ marginTop: 20 }} onClick={() => signOut({ force: true })}>Sign out</button>
      )}
      <Sheet open={name !== null} onClose={() => setName(null)} label="New business">
        <form className="stack" onSubmit={create}>
          <h2 className="h2" style={{ fontSize: 20 }}>New business</h2>
          <p className="lead">It starts in demo. You set it up for them, send a preview link, then hand it over.</p>
          <Field id="nb" label="Business name">
            <input id="nb" className="input" value={name ?? ''} onChange={(e) => setName(e.target.value)} autoFocus required />
          </Field>
          <button type="submit" className="btn gloss block">Create and set up</button>
        </form>
      </Sheet>
    </>
  );
}

function TenantDetail({ onOpen }: { onOpen: (id: string) => void }) {
  const { id = '' } = useParams();
  const toast = useToast();
  const [t, setT] = useState<Tenant | null>(null);
  const [links, setLinks] = useState<DemoLink[]>([]);
  const [days, setDays] = useState(14);
  const [domain, setDomain] = useState('');
  const [golive, setGolive] = useState(false);
  const [tab, setTab] = useState<'setup' | 'team' | 'activity'>('setup');

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from('tenants').select('id, name, status, domain, created_at').eq('id', id).maybeSingle();
    setT(data as Tenant);
    setDomain((data as Tenant | null)?.domain ?? '');
    const { data: l } = await supabase.from('demo_links').select('token, created_at, expires_at, revoked, opened_count, last_opened_at').eq('tenant_id', id).order('created_at', { ascending: false });
    setLinks((l as DemoLink[]) ?? []);
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);

  if (!t) return <p className="lead">Loading…</p>;

  const newLink = async () => {
    const { data, error } = await supabase!.rpc('admin_create_demo_link', { t: id, p_days: days });
    if (error) return toast('Could not create the link');
    await navigator.clipboard?.writeText(demoUrl(data as string)).catch(() => {});
    toast('Preview link created and copied');
    load();
  };
  const revoke = async (token: string) => {
    await supabase!.from('demo_links').update({ revoked: true }).eq('token', token);
    toast('Link switched off');
    load();
  };
  const setStatus = async (s: Tenant['status']) => {
    await supabase!.rpc('admin_set_status', { t: id, p_status: s });
    toast(s === 'suspended' ? 'Suspended: nobody in this business can sign in to its data' : 'Status updated');
    load();
  };
  const goLive = async (clear: boolean) => {
    await supabase!.rpc('admin_go_live', { t: id, clear_samples: clear });
    setGolive(false);
    toast('Live! Add the owner in the Team tab if you have not yet.');
    load();
  };
  const saveDomain = async (e: React.FormEvent) => {
    e.preventDefault();
    const { error } = await supabase!.rpc('admin_set_domain', { t: id, p_domain: domain });
    toast(error ? 'That web address is already used' : 'Saved');
    load();
  };
  const live = links.filter((l) => !l.revoked && new Date(l.expires_at) > new Date());

  return (
    <>
      <TopBar title={t.name} back="/admin" right={<span className={'chip chip-' + t.status}>{STATUS_TEXT[t.status]}</span>} />
      <div className="grid2">
        <button type="button" className="btn gloss" onClick={() => onOpen(id)}><Sparkle /> Open and set up</button>
        {t.status === 'demo' ? (
          <button type="button" className="btn leaf" onClick={() => setGolive(true)}>Hand over (go live)</button>
        ) : t.status === 'active' ? (
          <button type="button" className="btn danger" onClick={() => setStatus('suspended')}>Suspend</button>
        ) : (
          <button type="button" className="btn leaf" onClick={() => setStatus('active')}>Reactivate</button>
        )}
      </div>

      <div className="tabs">
        {(['setup', 'team', 'activity'] as const).map((k) => (
          <button key={k} type="button" className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {k === 'setup' ? 'Demo and access' : k === 'team' ? 'Team' : 'Activity'}
          </button>
        ))}
      </div>

      {tab === 'setup' && (
        <div className="stack">
          <p className="section-label" style={{ marginTop: 4 }}>Preview links for the client</p>
          <div className="card stack">
            {t.status !== 'demo' ? (
              <p className="sub">Preview links only work while a business is in demo. This one is {STATUS_TEXT[t.status].toLowerCase()}.</p>
            ) : (
              <>
                <p className="sub">The client opens the link and tries their own branded app with your sample data. Nothing they do there is saved online.</p>
                <div style={{ display: 'flex', gap: 10, alignItems: 'end' }}>
                  <Field id="dd" label="Link works for (days)">
                    <input id="dd" className="input" type="number" min={1} max={90} value={days} onChange={(e) => setDays(Number(e.target.value))} />
                  </Field>
                  <button type="button" className="btn gloss" style={{ flex: '0 0 auto' }} onClick={newLink}>Create link</button>
                </div>
              </>
            )}
            {live.map((l) => (
              <div key={l.token} className="card stack" style={{ background: 'var(--mint)' }}>
                <p className="secret" style={{ background: '#fff' }}>{demoUrl(l.token)}</p>
                <p className="sub">Until {day(l.expires_at)} · opened {l.opened_count} time{l.opened_count === 1 ? '' : 's'}{l.last_opened_at ? `, last ${day(l.last_opened_at)}` : ''}</p>
                <div className="grid2" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
                  <button type="button" className="btn ghost small" onClick={async () => { await navigator.clipboard?.writeText(demoUrl(l.token)); toast('Copied'); }}><Copy size={16} /> Copy</button>
                  <a className="btn wa small" target="_blank" rel="noopener" href={`https://wa.me/?text=${encodeURIComponent(`Here is a preview of your new billing app for ${t.name}. Open it on your phone and try making a quote:\n${demoUrl(l.token)}`)}`}><WhatsApp size={16} /> Send</a>
                  <button type="button" className="btn danger small" onClick={() => revoke(l.token)}>Switch off</button>
                </div>
              </div>
            ))}
          </div>

          <p className="section-label">Own web address (optional)</p>
          <form className="card stack" onSubmit={saveDomain}>
            <p className="sub">If the business points its own address (for example billing.theirbusiness.com) at this app in Vercel, its sign-in page shows its logo and colours.</p>
            <Field id="dm" label="Web address">
              <input id="dm" className="input" value={domain} onChange={(e) => setDomain(e.target.value)} placeholder="billing.example.co.zm" />
            </Field>
            <button type="submit" className="btn ghost">Save address</button>
          </form>
        </div>
      )}
      {tab === 'team' && (
        <>
          <p className="lead" style={{ margin: '4px 0 12px' }}>Create the owner's sign-in here when you hand over. They choose their own password and turn on two-step sign-in the first time.</p>
          <TeamPanel tenantId={id} />
        </>
      )}
      {tab === 'activity' && <ActivityPanel tenantId={id} />}

      <Sheet open={golive} onClose={() => setGolive(false)} label="Hand over">
        <div className="stack">
          <h2 className="h2" style={{ fontSize: 20 }}>Hand over {t.name}</h2>
          <p className="lead">Preview links stop working. The logo, details, colours and inventory stay.</p>
          <button type="button" className="btn gloss block" onClick={() => goLive(true)}>Go live and remove the sample quotes, invoices and clients</button>
          <button type="button" className="btn ghost block" onClick={() => goLive(false)}>Go live and keep everything</button>
        </div>
      </Sheet>
    </>
  );
}

export default function Admin({ onOpen, standalone }: { onOpen: (id: string | null) => void; standalone?: boolean }) {
  const nav = useNavigate();
  const open = (id: string) => {
    onOpen(id);
    nav('/');
  };
  if (standalone)
    return (
      <Routes>
        <Route path="/admin/:id" element={<TenantDetail onOpen={open} />} />
        <Route path="*" element={<TenantList onOpen={open} standalone />} />
      </Routes>
    );
  return (
    <div className="page screen">
      <Routes>
        <Route index element={<TenantList onOpen={open} />} />
        <Route path=":id" element={<TenantDetail onOpen={open} />} />
      </Routes>
    </div>
  );
}
