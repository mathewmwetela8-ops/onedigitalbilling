import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { remove, save, uid } from '../db';
import type { Client } from '../types';
import { useClients } from '../lib/hooks';
import { initials } from '../lib/format';
import { Field, Sheet, useToast } from '../components/ui';
import { Plus } from '../components/Icons';

const blank = (): Client => ({ id: uid(), updatedAt: 0, name: '', email: '', whatsapp: '', address: '' });

export function ClientForm({ initial, onSaved, onCancel }: { initial: Client; onSaved: (c: Client) => void; onCancel?: () => void }) {
  const [c, setC] = useState<Client>(initial);
  const toast = useToast();
  const up = (k: keyof Client) => (e: React.ChangeEvent<HTMLInputElement>) => setC({ ...c, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!c.name.trim()) return toast('Please type the client name');
    const saved = await save('clients', { ...c, name: c.name.trim(), email: c.email.trim(), whatsapp: c.whatsapp.trim() });
    toast('Client saved');
    onSaved(saved);
  };
  return (
    <form className="stack" onSubmit={submit}>
      <Field id="cn" label="Business or person's name">
        <input id="cn" className="input" value={c.name} onChange={up('name')} placeholder="e.g. Kabwe Hardware" autoFocus />
      </Field>
      <Field id="ce" label="Email address">
        <input id="ce" className="input" type="email" inputMode="email" value={c.email} onChange={up('email')} placeholder="name@company.co.zm" />
      </Field>
      <Field id="cw" label="WhatsApp number">
        <input id="cw" className="input" type="tel" inputMode="tel" value={c.whatsapp} onChange={up('whatsapp')} placeholder="0977 123 456" />
      </Field>
      <Field id="ca" label="Address (optional)">
        <input id="ca" className="input" value={c.address ?? ''} onChange={up('address')} placeholder="Town or street" />
      </Field>
      <button className="btn gloss block" type="submit" style={{ marginTop: 6 }}>Save client</button>
      {onCancel && <button className="btn block" type="button" style={{ background: 'transparent', color: 'var(--forest)', height: 44 }} onClick={onCancel}>Cancel</button>}
    </form>
  );
}

export default function Clients() {
  const clients = useClients();
  const nav = useNavigate();
  const toast = useToast();
  const [editing, setEditing] = useState<Client | null>(null);
  const [q, setQ] = useState('');
  const shown = (clients ?? []).filter((c) => (c.name + c.email + c.whatsapp).toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="page screen">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h1 className="h1">Clients</h1>
        <button type="button" className="btn gloss small" onClick={() => setEditing(blank())}><Plus size={18} /> Add client</button>
      </div>
      {!!clients?.length && (
        <input className="input" style={{ margin: '14px 0' }} placeholder="Search clients" aria-label="Search clients" value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      {clients && !clients.length && (
        <div className="empty card" style={{ marginTop: 16 }}>
          <p>No clients yet. Add the people and businesses you send quotes to.</p>
          <button type="button" className="btn leaf" onClick={() => setEditing(blank())}>Add your first client</button>
        </div>
      )}
      <div className="list stagger">
        {shown.map((c) => (
          <button type="button" key={c.id} className="row" onClick={() => setEditing(c)}>
            <span className="avatar">{initials(c.name)}</span>
            <span className="grow">
              <span className="title ellipsis" style={{ display: 'block' }}>{c.name}</span>
              <span className="sub" style={{ display: 'block' }}>{c.email || 'No email'}</span>
              <span className="sub" style={{ display: 'block' }}>{c.whatsapp ? 'WhatsApp ' + c.whatsapp : 'No WhatsApp number'}</span>
            </span>
          </button>
        ))}
      </div>

      <Sheet open={!!editing} onClose={() => setEditing(null)} label="Client">
        {editing && (
          <>
            <h2 className="h2" style={{ fontSize: 20, marginBottom: 14 }}>{editing.updatedAt ? 'Edit client' : 'Add a client'}</h2>
            <ClientForm key={editing.id} initial={editing} onSaved={() => setEditing(null)} />
            {!!editing.updatedAt && (
              <div className="grid2" style={{ marginTop: 10 }}>
                <button type="button" className="btn ghost" onClick={() => nav(`/new/quote?client=${editing.id}`)}>New quote</button>
                <button
                  type="button"
                  className="btn danger"
                  onClick={async () => {
                    if (!confirm(`Delete ${editing.name}? Their quotes and invoices stay.`)) return;
                    await remove('clients', editing.id);
                    setEditing(null);
                    toast('Client deleted');
                  }}
                >
                  Delete
                </button>
              </div>
            )}
          </>
        )}
      </Sheet>
    </div>
  );
}
