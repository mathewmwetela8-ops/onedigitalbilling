import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { db, getSettings, save, COLLECTIONS } from '../db';
import type { Settings as S } from '../types';
import { Field, useToast } from '../components/ui';
import { supabase, cloudEnabled } from '../lib/supabase';
import { syncNow } from '../lib/sync';
import { useSyncState } from '../lib/hooks';

const SYNC_TEXT = { local: 'This device only (cloud not set up yet)', offline: 'Offline. Changes are saved and will sync later.', syncing: 'Syncing…', synced: 'Synced with your team', error: 'Could not sync. Will try again.', 'signed-out': 'Signed out' };

export default function Settings() {
  const [s, setS] = useState<S | null>(null);
  const [email, setEmail] = useState('');
  const toast = useToast();
  const sync = useSyncState();
  useEffect(() => {
    getSettings().then(setS);
    supabase?.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''));
  }, []);
  if (!s) return <div className="page" />;
  const up = (k: keyof S) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setS({ ...s, [k]: typeof s[k] === 'number' ? Number(e.target.value) : e.target.value });
  const input = (k: keyof S, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <Field id={'s-' + k} label={label}>
      <input id={'s-' + k} className="input" value={String(s[k] ?? '')} onChange={up(k)} {...extra} />
    </Field>
  );

  const backup = async () => {
    const data: Record<string, unknown[]> = {};
    for (const c of COLLECTIONS) data[c] = await db[c].toArray();
    const blob = new Blob([JSON.stringify({ app: 'onedigital-billing', at: new Date().toISOString(), data }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `one-digital-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  const restore = async (f: File) => {
    try {
      const j = JSON.parse(await f.text());
      if (j.app !== 'onedigital-billing') throw new Error('not a backup');
      for (const c of COLLECTIONS) for (const r of j.data[c] ?? []) await db[c].put({ ...r, dirty: 1 });
      window.dispatchEvent(new Event('od-changed'));
      toast('Backup restored');
      getSettings().then(setS);
    } catch {
      toast('That file is not a One Digital backup');
    }
  };

  return (
    <div className="page screen">
      <h1 className="h1">Settings</h1>
      <p className="lead">These details appear on every quotation and invoice.</p>
      <form
        className="stack"
        onSubmit={async (e) => {
          e.preventDefault();
          await save('settings', s);
          toast('Settings saved');
        }}
      >
        <p className="section-label">Business</p>
        <div className="card stack">
          {input('companyName', 'Business name')}
          {input('address', 'Office address')}
          <div className="grid2">
            {input('phone', 'Phone', { type: 'tel' })}
            {input('email', 'Email', { type: 'email' })}
          </div>
          {input('website', 'Website')}
        </div>

        <p className="section-label">Bank details (how clients pay you)</p>
        <div className="card stack">
          {input('bankName', 'Bank name', { placeholder: 'e.g. Zanaco' })}
          {input('accountName', 'Account name')}
          <div className="grid2">
            {input('accountNumber', 'Account number', { inputMode: 'numeric' })}
            {input('branch', 'Branch and sort code')}
          </div>
          {input('mobileMoney', 'Mobile money number (optional)', { type: 'tel', placeholder: 'e.g. MTN 0961 234 567' })}
        </div>

        <p className="section-label">Quotes and invoices</p>
        <div className="card stack">
          <div className="grid2">
            {input('quoteValidDays', 'Quotes valid for (days)', { type: 'number', min: 1 })}
            {input('invoiceDueDays', 'Invoices due in (days)', { type: 'number', min: 0 })}
          </div>
          <Field id="s-qt" label="Quotation terms">
            <textarea id="s-qt" className="input" value={s.quoteTerms} onChange={up('quoteTerms')} />
          </Field>
          <Field id="s-it" label="Invoice terms">
            <textarea id="s-it" className="input" value={s.invoiceTerms} onChange={up('invoiceTerms')} />
          </Field>
          {input('turnoverTaxRate', 'Turnover tax rate for reports (%)', { type: 'number', min: 0, step: 0.5 })}
        </div>
        <button type="submit" className="btn gloss block" style={{ marginTop: 8 }}>Save settings</button>
      </form>

      <p className="section-label">Services and prices</p>
      <Link to="/items" className="row card lift">
        <span className="grow"><span className="title" style={{ display: 'block' }}>Saved services</span><span className="sub" style={{ display: 'block' }}>What you sell, with prices, for one-tap quotes</span></span>
        <span aria-hidden="true">›</span>
      </Link>

      <p className="section-label">Sync and backup</p>
      <div className="card stack">
        <p className="syncpill"><span className={'dot' + (sync === 'synced' || sync === 'syncing' ? ' pulse' : ' off')} /> {SYNC_TEXT[sync]}</p>
        {cloudEnabled && email && <p className="sub">Signed in as {email}</p>}
        <div className="grid2">
          {cloudEnabled && <button type="button" className="btn ghost" onClick={() => syncNow()}>Sync now</button>}
          <button type="button" className="btn ghost" onClick={backup}>Download backup</button>
          <label className="btn ghost" style={{ cursor: 'pointer' }}>
            Restore backup
            <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && restore(e.target.files[0])} />
          </label>
          {cloudEnabled && email && <button type="button" className="btn danger" onClick={() => supabase?.auth.signOut()}>Sign out</button>}
        </div>
      </div>
    </div>
  );
}
