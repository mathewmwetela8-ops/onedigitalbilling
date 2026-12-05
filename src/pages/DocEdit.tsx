import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { db, save, uid } from '../db';
import type { Doc, DocKind, Line } from '../types';
import { useClients, useItems } from '../lib/hooks';
import { money } from '../lib/format';
import { newDoc, total } from '../lib/docs';
import { Field, Portal, Sheet, TopBar, useToast } from '../components/ui';
import { Plus, Trash } from '../components/Icons';
import { ClientForm } from './Clients';

export default function DocEdit() {
  const { kind, id } = useParams();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const toast = useToast();
  const clients = useClients();
  const items = useItems();
  const [doc, setDoc] = useState<Doc | null>(null);
  const [addClient, setAddClient] = useState(false);
  const [custom, setCustom] = useState<Line | null>(null);
  const [more, setMore] = useState(false);

  useEffect(() => {
    (async () => {
      if (id) setDoc((await db.docs.get(id)) ?? null);
      else setDoc(await newDoc((kind as DocKind) ?? 'quote', sp.get('client') ?? ''));
    })();
  }, [id, kind, sp]);

  if (!doc) return <div className="page" />;
  const isQ = doc.kind === 'quote';
  const set = (p: Partial<Doc>) => setDoc({ ...doc, ...p });
  const setLine = (lid: string, p: Partial<Line>) => set({ lines: doc.lines.map((l) => (l.id === lid ? { ...l, ...p } : l)) });
  const addItem = (i: { name: string; description?: string; price: number }) => {
    const ex = doc.lines.find((l) => l.name === i.name && l.price === i.price);
    if (ex) setLine(ex.id, { qty: ex.qty + 1 });
    else set({ lines: [...doc.lines, { id: uid(), name: i.name, description: i.description, price: i.price, qty: 1 }] });
  };

  const submit = async () => {
    if (!doc.clientId) return toast('Choose who it is for');
    if (!doc.lines.length) return toast('Add at least one item');
    const saved = await save('docs', doc);
    toast(isQ ? 'Quotation saved' : 'Invoice saved');
    nav(`/docs/${saved.id}`, { replace: true });
  };

  return (
    <div className="page screen" style={{ paddingBottom: 120 }}>
      <TopBar title={`${id ? 'Edit' : 'New'} ${isQ ? 'quotation' : 'invoice'}`} right={<span className="chip chip-grey">{doc.number}</span>} />

      <p className="section-label">1. Who is it for?</p>
      <div className="list">
        {(clients ?? []).map((c) => {
          const on = c.id === doc.clientId;
          return (
            <button
              key={c.id}
              type="button"
              className="row"
              aria-pressed={on}
              onClick={() => set({ clientId: c.id })}
              style={{ boxShadow: `0 0 0 ${on ? '2.5px var(--leaf)' : '1.5px #dce8e2'} inset` }}
            >
              <span style={{ width: 22, height: 22, borderRadius: '50%', flex: '0 0 auto', background: on ? 'var(--leaf)' : '#fff', boxShadow: on ? 'inset 0 0 0 5px #fff, 0 0 0 2px var(--leaf)' : '0 0 0 2px #b9ccc3' }} />
              <span className="grow">
                <span className="title" style={{ display: 'block' }}>{c.name}</span>
                <span className="sub" style={{ display: 'block' }}>{c.whatsapp || c.email || 'No contact details'}</span>
              </span>
            </button>
          );
        })}
        <button type="button" className="btn ghost block" onClick={() => setAddClient(true)}><Plus size={18} /> New client</button>
      </div>

      <p className="section-label">2. What are you selling?</p>
      <div className="card" style={{ padding: '6px 14px' }}>
        {doc.lines.map((l) => (
          <div key={l.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 0', borderBottom: '1px solid #edf2ef' }}>
            <div className="grow">
              <p className="title">{l.name}</p>
              <p className="sub">{money(l.price)} each · {money(l.price * l.qty)}</p>
            </div>
            <div className="qty">
              <button type="button" className="btn ghost" aria-label={`One less ${l.name}`} onClick={() => (l.qty > 1 ? setLine(l.id, { qty: l.qty - 1 }) : set({ lines: doc.lines.filter((x) => x.id !== l.id) }))}>
                {l.qty > 1 ? '−' : <Trash size={16} />}
              </button>
              <span>{l.qty}</span>
              <button type="button" className="btn ghost" aria-label={`One more ${l.name}`} onClick={() => setLine(l.id, { qty: l.qty + 1 })}>+</button>
            </div>
          </div>
        ))}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: '12px 0' }}>
          {(items ?? []).map((i) => (
            <button key={i.id} type="button" className="btn ghost small" style={{ borderRadius: 999 }} onClick={() => addItem(i)}>
              + {i.name} · {money(i.price)}
            </button>
          ))}
          <button type="button" className="btn leaf small" style={{ borderRadius: 999 }} onClick={() => setCustom({ id: uid(), name: '', price: 0, qty: 1 })}>
            <Plus size={16} /> Other item
          </button>
        </div>
      </div>

      <button type="button" className="btn block" style={{ background: 'transparent', color: 'var(--forest)', marginTop: 10, height: 44 }} onClick={() => setMore(!more)}>
        {more ? 'Hide extra options' : 'Dates, discount and notes'}
      </button>
      {more && (
        <div className="card stack screen">
          <div className="grid2">
            <Field id="dd" label="Date">
              <input id="dd" className="input" type="date" value={doc.date} onChange={(e) => set({ date: e.target.value })} />
            </Field>
            <Field id="du" label={isQ ? 'Valid until' : 'Due date'}>
              <input id="du" className="input" type="date" value={doc.dueDate} onChange={(e) => set({ dueDate: e.target.value })} />
            </Field>
          </div>
          <Field id="dc" label="Discount (K)">
            <input id="dc" className="input" type="number" inputMode="decimal" min="0" value={doc.discount || ''} onChange={(e) => set({ discount: Number(e.target.value) })} />
          </Field>
          <Field id="dn" label="Note to the client (optional)">
            <textarea id="dn" className="input" value={doc.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} />
          </Field>
          <Field id="dt" label="Terms">
            <textarea id="dt" className="input" value={doc.terms ?? ''} onChange={(e) => set({ terms: e.target.value })} />
          </Field>
        </div>
      )}

      <Portal>
      <div style={{ position: 'fixed', left: 0, right: 0, bottom: 'calc(76px + env(safe-area-inset-bottom))', zIndex: 30, background: 'rgba(255,255,255,.94)', backdropFilter: 'blur(10px)', boxShadow: '0 -8px 24px rgba(var(--forest-rgb),.08)' }} className="savebar">
        <div style={{ maxWidth: 760, margin: '0 auto', padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <div className="grow">
            <p className="sub" style={{ fontWeight: 600 }}>Total</p>
            <p style={{ fontSize: 20, fontWeight: 800, color: 'var(--forest)' }}>{money(total(doc))}</p>
          </div>
          <button type="button" className="btn gloss" onClick={submit}>Save &amp; preview</button>
        </div>
      </div>
      </Portal>

      <Sheet open={addClient} onClose={() => setAddClient(false)} label="New client">
        <h2 className="h2" style={{ fontSize: 20, marginBottom: 14 }}>New client</h2>
        <ClientForm initial={{ id: uid(), updatedAt: 0, name: '', email: '', whatsapp: '' }} onSaved={(c) => { set({ clientId: c.id }); setAddClient(false); }} onCancel={() => setAddClient(false)} />
      </Sheet>

      <Sheet open={!!custom} onClose={() => setCustom(null)} label="Add item">
        {custom && (
          <form
            className="stack"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!custom.name.trim()) return toast('Type what you are selling');
              set({ lines: [...doc.lines, { ...custom, name: custom.name.trim(), price: Number(custom.price) || 0, qty: Number(custom.qty) || 1 }] });
              if ((e.currentTarget.elements.namedItem('keep') as HTMLInputElement)?.checked) {
                await save('items', { id: uid(), updatedAt: 0, name: custom.name.trim(), description: custom.description, price: Number(custom.price) || 0 });
              }
              setCustom(null);
            }}
          >
            <h2 className="h2" style={{ fontSize: 20 }}>Add an item</h2>
            <Field id="ln" label="What are you selling?">
              <input id="ln" className="input" value={custom.name} onChange={(e) => setCustom({ ...custom, name: e.target.value })} autoFocus />
            </Field>
            <Field id="ld" label="Short description (optional)">
              <input id="ld" className="input" value={custom.description ?? ''} onChange={(e) => setCustom({ ...custom, description: e.target.value })} />
            </Field>
            <div className="grid2">
              <Field id="lp" label="Price each (K)">
                <input id="lp" className="input" type="number" inputMode="decimal" min="0" step="0.01" value={custom.price || ''} onChange={(e) => setCustom({ ...custom, price: Number(e.target.value) })} />
              </Field>
              <Field id="lq" label="Quantity">
                <input id="lq" className="input" type="number" inputMode="numeric" min="1" value={custom.qty} onChange={(e) => setCustom({ ...custom, qty: Number(e.target.value) })} />
              </Field>
            </div>
            <label style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 14, fontWeight: 600 }}>
              <input type="checkbox" name="keep" defaultChecked style={{ width: 20, height: 20, accentColor: 'var(--forest)' }} /> Save it for next time
            </label>
            <button className="btn gloss block" type="submit">Add to {isQ ? 'quotation' : 'invoice'}</button>
          </form>
        )}
      </Sheet>
    </div>
  );
}
