import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getSettings, remove, save, uid } from '../db';
import type { Client, Item, Settings } from '../types';
import { Field, useToast } from '../components/ui';
import { ColourPicker, LogoPicker } from '../components/BrandEditor';
import { applyTheme } from '../lib/theme';
import { useItems } from '../lib/hooks';
import { money, today, addDays } from '../lib/format';
import { newDoc } from '../lib/docs';
import { mode } from '../lib/mode';
import { Check, Plus, Sparkle, Trash } from '../components/Icons';

const STEPS = ['Business', 'Colours', 'Location', 'Bank', 'Documents', 'Inventory', 'Done'] as const;

/** Adds a sample client, quote, invoice and payment so a demo looks alive. */
async function addSamples(items: Item[]) {
  const lines = (items.length ? items : [{ id: uid(), name: 'Sample service', price: 1500, updatedAt: 0 }]).slice(0, 3);
  const c1: Client = await save('clients', { id: uid(), updatedAt: 0, name: 'Sample Client Ltd', email: 'accounts@example.com', whatsapp: '0977 000 000', address: 'Lusaka' });
  const c2: Client = await save('clients', { id: uid(), updatedAt: 0, name: 'Demo Trading', email: 'info@example.com', whatsapp: '0966 000 000', address: 'Ndola' });
  const q = await newDoc('quote', c1.id);
  q.lines = lines.map((i, n) => ({ id: uid(), name: i.name, description: i.description, qty: n + 1, price: i.price }));
  q.sentAt = Date.now();
  await save('docs', q);
  const inv = await newDoc('invoice', c2.id);
  inv.lines = lines.slice(0, 2).map((i) => ({ id: uid(), name: i.name, description: i.description, qty: 1, price: i.price }));
  inv.sentAt = Date.now();
  inv.date = addDays(today(), -5);
  const saved = await save('docs', inv);
  const half = Math.round(inv.lines.reduce((a, l) => a + l.qty * l.price, 0) / 2);
  if (half > 0) await save('payments', { id: uid(), updatedAt: 0, docId: saved.id, amount: half, method: 'mtn', date: today() });
}

export default function Setup({ demoKind }: { demoKind: 'cloud' | 'demo' | 'local' }) {
  const nav = useNavigate();
  const toast = useToast();
  const items = useItems();
  const [s, setS] = useState<Settings | null>(null);
  const [step, setStep] = useState(0);
  const [logoColours, setLogoColours] = useState<{ dark: string; accent: string } | null>(null);
  const [item, setItem] = useState({ name: '', price: '' });
  const [samples, setSamples] = useState(false);

  useEffect(() => {
    getSettings().then(setS);
  }, []);
  useEffect(() => {
    if (s) applyTheme(s);
  }, [s?.brandDark, s?.brandAccent]); // eslint-disable-line react-hooks/exhaustive-deps

  const pct = useMemo(() => STEPS.map((_, i) => i <= step), [step]);
  if (!s) return null;
  const up = (k: keyof Settings) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setS({ ...s, [k]: typeof s[k] === 'number' ? Number(e.target.value) : e.target.value });
  const input = (k: keyof Settings, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field id={'w-' + k} label={label}>
      <input id={'w-' + k} className="input" value={String(s[k] ?? '')} onChange={up(k)} {...extra} />
    </Field>
  );

  const persist = async (patch: Partial<Settings> = {}) => {
    const next = { ...s, ...patch };
    setS(next);
    await save('settings', next);
  };
  const next = async () => {
    if (step === 0 && !s.companyName.trim()) return toast('Type the business name first');
    await persist();
    setStep((n) => Math.min(STEPS.length - 1, n + 1));
    window.scrollTo(0, 0);
  };
  const back = () => setStep((n) => Math.max(0, n - 1));
  const finish = async () => {
    await persist({ setupDone: true });
    toast('All set. Welcome!');
    nav('/');
  };

  const addItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!item.name.trim()) return;
    await save('items', { id: uid(), updatedAt: 0, name: item.name.trim(), price: Number(item.price) || 0 });
    setItem({ name: '', price: '' });
  };

  const titles: Record<(typeof STEPS)[number], [string, string]> = {
    Business: ['Let us set up the business', 'Start with the name and logo. Everything in the app will change to match.'],
    Colours: ['Brand colours', 'We picked these from the logo. Change them if you like.'],
    Location: ['Where to find the business', 'These appear at the top of every quotation and invoice.'],
    Bank: ['How clients pay', 'Shown on invoices under "How to pay". You can fill this in later.'],
    Documents: ['Quotes and invoices', 'Numbers, how long quotes are valid and when invoices are due.'],
    Inventory: ['Products and services', 'Add what the business sells now, or skip and they are saved as you go.'],
    Done: ['Ready to go', 'The app now looks and works as this business.']
  };
  const [title, lead] = titles[STEPS[step]];

  return (
    <div className="page screen" key={step}>
      <p className="section-label" style={{ margin: '0 4px' }}>Step {step + 1} of {STEPS.length} · {STEPS[step]}</p>
      <div className="steps" aria-hidden="true">
        {pct.map((on, i) => (
          <span key={i} className={on ? 'done' : ''} />
        ))}
      </div>
      <h1 className="h1">{title}</h1>
      <p className="lead" style={{ marginBottom: 16 }}>{lead}</p>

      <div className="card stack">
        {step === 0 && (
          <>
            {input('companyName', 'Business name', { placeholder: 'e.g. Kabwe Hardware Ltd', autoFocus: true })}
            <LogoPicker
              s={s}
              onChange={(n) => {
                setS(n);
                if (n.logo && n.logo !== s.logo) setLogoColours({ dark: n.brandDark!, accent: n.brandAccent! });
              }}
            />
          </>
        )}
        {step === 1 && <ColourPicker s={s} onChange={setS} logoColours={logoColours} />}
        {step === 2 && (
          <>
            {input('address', 'Office address', { placeholder: 'Plot, street, area, town' })}
            <div className="grid2">
              {input('phone', 'Phone', { type: 'tel' })}
              {input('email', 'Email', { type: 'email' })}
            </div>
            {input('website', 'Website (optional)')}
          </>
        )}
        {step === 3 && (
          <>
            {input('bankName', 'Bank name', { placeholder: 'e.g. Zanaco' })}
            {input('accountName', 'Account name')}
            <div className="grid2">
              {input('accountNumber', 'Account number', { inputMode: 'numeric' })}
              {input('branch', 'Branch and sort code')}
            </div>
            {input('mobileMoney', 'Mobile money number (optional)', { type: 'tel', placeholder: 'e.g. MTN 0961 234 567' })}
          </>
        )}
        {step === 4 && (
          <>
            <div className="grid2">
              {input('quotePrefix', 'Quote numbers start with', { placeholder: 'QT-' })}
              {input('invoicePrefix', 'Invoice numbers start with', { placeholder: 'INV-' })}
            </div>
            <div className="grid2">
              {input('quoteValidDays', 'Quotes valid for (days)', { type: 'number', min: 1 })}
              {input('invoiceDueDays', 'Invoices due in (days)', { type: 'number', min: 0 })}
            </div>
            <Field id="w-qt" label="Quotation terms">
              <textarea id="w-qt" className="input" value={s.quoteTerms} onChange={up('quoteTerms')} />
            </Field>
            <Field id="w-it" label="Invoice terms">
              <textarea id="w-it" className="input" value={s.invoiceTerms} onChange={up('invoiceTerms')} />
            </Field>
          </>
        )}
        {step === 5 && (
          <>
            <form className="grid2" onSubmit={addItem} style={{ alignItems: 'end' }}>
              <Field id="w-in" label="Name">
                <input id="w-in" className="input" value={item.name} onChange={(e) => setItem({ ...item, name: e.target.value })} placeholder="e.g. Cement 50kg" />
              </Field>
              <div style={{ display: 'flex', gap: 8, alignItems: 'end' }}>
                <Field id="w-ip" label="Price (K)">
                  <input id="w-ip" className="input" type="number" inputMode="decimal" min="0" step="0.01" value={item.price} onChange={(e) => setItem({ ...item, price: e.target.value })} />
                </Field>
                <button type="submit" className="btn leaf iconbtn" style={{ height: 50, width: 50 }} aria-label="Add">
                  <Plus />
                </button>
              </div>
            </form>
            <div className="list stagger">
              {(items ?? []).map((i) => (
                <div key={i.id} className="row" style={{ background: 'var(--mint)' }}>
                  <span className="grow title ellipsis">{i.name}</span>
                  <span className="amount" style={{ margin: 0 }}>{money(i.price)}</span>
                  <button type="button" className="btn ghost iconbtn" style={{ width: 36, height: 36 }} aria-label={`Remove ${i.name}`} onClick={() => remove('items', i.id)}>
                    <Trash size={16} />
                  </button>
                </div>
              ))}
              {items && !items.length && <p className="sub">Nothing yet. Items added here appear with one tap when making a quote.</p>}
            </div>
          </>
        )}
        {step === 6 && (
          <div className="stack" style={{ alignItems: 'center', textAlign: 'center', padding: '10px 0' }}>
            <div className="pop ring" style={{ width: 96, height: 96, borderRadius: '50%', background: 'linear-gradient(180deg,var(--leaf-2),var(--leaf))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Check size={48} stroke="var(--on-leaf)" />
            </div>
            <p className="h2">{s.companyName} is ready</p>
            <p className="sub">Logo, colours, details{items?.length ? ` and ${items.length} item${items.length === 1 ? '' : 's'}` : ''} are saved. You can change any of it later in Settings.</p>
            {mode.platformAdmin && demoKind === 'cloud' && (
              <button
                type="button"
                className="btn ghost block"
                disabled={samples}
                onClick={async () => {
                  await addSamples(items ?? []);
                  setSamples(true);
                  toast('Sample quote, invoice and payment added for the demo');
                }}
              >
                <Sparkle /> {samples ? 'Samples added' : 'Add a sample quote and invoice for the demo'}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid2" style={{ marginTop: 16 }}>
        {step > 0 ? (
          <button type="button" className="btn ghost" onClick={back}>Back</button>
        ) : (
          <span />
        )}
        {step < STEPS.length - 1 ? (
          <button type="button" className="btn gloss" onClick={next}>
            {step === 5 && !items?.length ? 'Skip for now' : step === 3 && !s.bankName && !s.accountNumber && !s.mobileMoney ? 'Skip for now' : 'Next'}
          </button>
        ) : (
          <button type="button" className="btn gloss" onClick={finish}>Start using the app</button>
        )}
      </div>
    </div>
  );
}

