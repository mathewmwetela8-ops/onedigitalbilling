import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, save, uid } from '../db';
import type { PayMethod } from '../types';
import { useDoc, usePayments } from '../lib/hooks';
import { money, today } from '../lib/format';
import { paidFor, total } from '../lib/docs';
import { Field, TopBar, useToast } from '../components/ui';
import { Check } from '../components/Icons';

const METHODS: [PayMethod, string][] = [['mtn', 'MTN MoMo'], ['airtel', 'Airtel Money'], ['zamtel', 'Zamtel Kwacha'], ['bank', 'Bank transfer'], ['cash', 'Cash'], ['card', 'Card']];

export default function Pay() {
  const { id } = useParams();
  const doc = useDoc(id);
  const payments = usePayments() ?? [];
  const client = useLiveQuery(async () => (doc?.clientId ? db.clients.get(doc.clientId) : undefined), [doc?.clientId]);
  const nav = useNavigate();
  const toast = useToast();
  const [method, setMethod] = useState<PayMethod>('mtn');
  const [amount, setAmount] = useState<string>('');
  const [date, setDate] = useState(today());
  const [note, setNote] = useState('');
  const [done, setDone] = useState<null | { full: boolean }>(null);

  if (!doc) return <div className="page" />;
  const balance = Math.max(0, total(doc) - paidFor(doc.id, payments));
  const value = amount === '' ? balance : Number(amount);

  if (done)
    return (
      <div className="page screen" style={{ paddingTop: 70, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
        <div className="pop ring" style={{ width: 110, height: 110, borderRadius: '50%', background: 'linear-gradient(180deg,var(--leaf-2),var(--leaf))', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Check size={56} stroke="var(--on-leaf)" />
        </div>
        <h1 className="h1" style={{ marginTop: 26 }}>Payment saved</h1>
        <p className="lead" style={{ fontSize: 15 }}>{done.full ? `${doc.number} for ${client?.name ?? ''} is now marked Paid.` : `Part payment saved. ${money(balance)} still to pay.`}</p>
        <button type="button" className="btn gloss block" style={{ marginTop: 30, maxWidth: 420 }} onClick={() => nav(`/docs/${doc.id}`, { replace: true })}>Back to invoice</button>
        <button type="button" className="btn block" style={{ background: 'transparent', color: 'var(--forest)', maxWidth: 420 }} onClick={() => nav('/', { replace: true })}>Home</button>
      </div>
    );

  return (
    <div className="page screen">
      <TopBar title="Record a payment" />
      <div className="card" style={{ textAlign: 'center' }}>
        <p className="sub" style={{ fontWeight: 600, fontSize: 13 }}>{client?.name ?? 'Client'} paid</p>
        <label htmlFor="amt" className="sr-only" style={{ position: 'absolute', left: -9999 }}>Amount</label>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 6 }}>
          <span style={{ fontSize: 30, fontWeight: 800, color: 'var(--forest)' }}>K</span>
          <input
            id="amt"
            inputMode="decimal"
            type="number"
            min="0"
            step="0.01"
            value={amount}
            placeholder={balance.toFixed(2)}
            onChange={(e) => setAmount(e.target.value)}
            style={{ width: '60%', fontSize: 34, fontWeight: 800, color: 'var(--forest)', border: 0, borderBottom: '2px dashed #cfe0d8', textAlign: 'center', background: 'transparent', outline: 'none' }}
          />
        </div>
        <p className="sub" style={{ marginTop: 8 }}>Balance on {doc.number} is {money(balance)}. Type a smaller amount for a part payment.</p>
      </div>
      <p className="section-label">How did they pay?</p>
      <div className="grid2" role="radiogroup" aria-label="Payment method">
        {METHODS.map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={method === k}
            onClick={() => setMethod(k)}
            className="btn"
            style={method === k ? { background: 'var(--forest)', color: '#fff', boxShadow: '0 8px 18px rgba(var(--forest-rgb),.3)', height: 56 } : { background: '#fff', color: 'var(--forest)', boxShadow: '0 0 0 1.5px #cfe0d8 inset', height: 56 }}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid2" style={{ marginTop: 16 }}>
        <Field id="pd" label="Date paid">
          <input id="pd" className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field id="pn" label="Reference (optional)">
          <input id="pn" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. MoMo ID" />
        </Field>
      </div>
      <button
        type="button"
        className="btn gloss block"
        style={{ marginTop: 22, height: 58, fontSize: 17 }}
        onClick={async () => {
          if (!(value > 0)) return toast('Type the amount paid');
          await save('payments', { id: uid(), updatedAt: 0, docId: doc.id, amount: value, method, date, note: note.trim() || undefined });
          setDone({ full: value >= balance - 0.005 });
        }}
      >
        Save payment
      </button>
    </div>
  );
}
