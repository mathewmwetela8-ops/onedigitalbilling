import { useState } from 'react';
import { remove, save, uid } from '../db';
import type { Item } from '../types';
import { useItems } from '../lib/hooks';
import { money } from '../lib/format';
import { Field, Sheet, TopBar, useToast } from '../components/ui';
import { Plus } from '../components/Icons';

export default function Items() {
  const items = useItems();
  const toast = useToast();
  const [it, setIt] = useState<Item | null>(null);
  const blank = (): Item => ({ id: uid(), updatedAt: 0, name: '', description: '', price: 0 });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!it) return;
    if (!it.name.trim()) return toast('Please type a name');
    await save('items', { ...it, name: it.name.trim(), price: Number(it.price) || 0 });
    toast('Saved');
    setIt(null);
  };

  return (
    <div className="page screen">
      <TopBar title="Services and prices" back="/settings" right={<button type="button" className="btn gloss small" onClick={() => setIt(blank())}><Plus size={18} /> Add</button>} />
      <p className="lead" style={{ marginBottom: 14 }}>Save what you sell once. Then add it to any quote with one tap.</p>
      {items && !items.length && (
        <div className="empty card">
          <p>No saved services yet.</p>
          <button type="button" className="btn leaf" onClick={() => setIt(blank())}>Add a service</button>
        </div>
      )}
      <div className="list stagger">
        {(items ?? []).map((i) => (
          <button type="button" key={i.id} className="row" onClick={() => setIt(i)}>
            <span className="grow">
              <span className="title" style={{ display: 'block' }}>{i.name}</span>
              {i.description && <span className="sub" style={{ display: 'block' }}>{i.description}</span>}
            </span>
            <span className="amount">{money(i.price)}</span>
          </button>
        ))}
      </div>
      <Sheet open={!!it} onClose={() => setIt(null)} label="Service">
        {it && (
          <form className="stack" onSubmit={submit}>
            <h2 className="h2" style={{ fontSize: 20 }}>{it.updatedAt ? 'Edit service' : 'Add a service'}</h2>
            <Field id="in" label="Name">
              <input id="in" className="input" value={it.name} onChange={(e) => setIt({ ...it, name: e.target.value })} placeholder="e.g. Website design" autoFocus />
            </Field>
            <Field id="id" label="Short description (optional)">
              <input id="id" className="input" value={it.description ?? ''} onChange={(e) => setIt({ ...it, description: e.target.value })} />
            </Field>
            <Field id="ip" label="Price (K)">
              <input id="ip" className="input" type="number" inputMode="decimal" min="0" step="0.01" value={it.price || ''} onChange={(e) => setIt({ ...it, price: Number(e.target.value) })} />
            </Field>
            <button className="btn gloss block" type="submit">Save</button>
            {!!it.updatedAt && (
              <button type="button" className="btn danger block" onClick={async () => { await remove('items', it.id); setIt(null); toast('Deleted'); }}>Delete</button>
            )}
          </form>
        )}
      </Sheet>
    </div>
  );
}
