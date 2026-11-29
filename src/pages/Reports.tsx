import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useClients, useDocs, usePayments, useSettings } from '../lib/hooks';
import { money, niceDate } from '../lib/format';
import { paidFor, statusOf, total } from '../lib/docs';
import { Back, Chart } from '../components/Icons';
import { Chip } from '../components/ui';

const monthKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const monthName = (k: string, style: 'long' | 'short' = 'long') =>
  new Date(k + '-01T00:00:00').toLocaleDateString('en-GB', { month: style, ...(style === 'long' ? { year: 'numeric' } : {}) });

export default function Reports() {
  const docs = useDocs() ?? [];
  const payments = usePayments() ?? [];
  const clients = useClients() ?? [];
  const s = useSettings();
  const [offset, setOffset] = useState(0);
  const names = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);

  const now = new Date();
  const cur = new Date(now.getFullYear(), now.getMonth() - offset, 1);
  const key = monthKey(cur);

  const revenueIn = (k: string) => payments.filter((p) => p.date.startsWith(k)).reduce((a, p) => a + p.amount, 0);
  const revenue = revenueIn(key);

  const invoices = docs.filter((d) => d.kind === 'invoice');
  const unpaid = invoices
    .map((d) => ({ d, status: statusOf(d, payments), due: total(d) - paidFor(d.id, payments) }))
    .filter((r) => r.status !== 'Paid' && r.due > 0.005)
    .sort((a, b) => a.d.dueDate.localeCompare(b.d.dueDate));
  const unpaidTotal = unpaid.reduce((a, r) => a + r.due, 0);
  const overdue = unpaid.filter((r) => r.status === 'Overdue').reduce((a, r) => a + r.due, 0);
  const pending = docs
    .filter((d) => d.kind === 'quote')
    .map((d) => ({ d, status: statusOf(d, payments) }))
    .filter((r) => r.status === 'Draft' || r.status === 'Sent' || r.status === 'Accepted');
  const pendingTotal = pending.reduce((a, r) => a + total(r.d), 0);
  const tax = (revenue * s.turnoverTaxRate) / 100;

  const months = Array.from({ length: 6 }, (_, i) => monthKey(new Date(cur.getFullYear(), cur.getMonth() - 5 + i, 1)));
  const vals = months.map(revenueIn);
  const max = Math.max(1, ...vals);

  return (
    <div className="page screen">
      <h1 className="h1">Reports</h1>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '10px 0 16px' }}>
        <button type="button" className="btn ghost iconbtn" aria-label="Previous month" onClick={() => setOffset(offset + 1)}><Back /></button>
        <p className="h2" style={{ flex: '1 1 auto', textAlign: 'center' }}>{monthName(key)}</p>
        <button type="button" className="btn ghost iconbtn" aria-label="Next month" disabled={offset === 0} onClick={() => setOffset(offset - 1)} style={{ transform: 'scaleX(-1)' }}><Back /></button>
      </div>

      <div className="grid2 stagger">
        <div className="card lift stat"><p className="k">Revenue (money in)</p><p className="v" style={{ color: 'var(--forest)' }}>{money(revenue)}</p></div>
        <div className="card lift stat"><p className="k">Unpaid invoices</p><p className="v" style={{ color: 'var(--orange)' }}>{money(unpaidTotal)}</p>{overdue > 0 && <p className="sub">{money(overdue)} overdue</p>}</div>
        <div className="card lift stat"><p className="k">Pending quotes</p><p className="v" style={{ color: '#1e40af' }}>{money(pendingTotal)}</p><p className="sub">{pending.length} open</p></div>
        <div className="card lift stat"><p className="k">Turnover tax ({s.turnoverTaxRate}%)</p><p className="v">{money(tax)}</p><p className="sub">on {monthName(key, 'short')} revenue</p></div>
      </div>

      <div className="card" style={{ marginTop: 12 }}>
        <p className="h2" style={{ fontSize: 15, marginBottom: 14, display: 'flex', alignItems: 'center', gap: 8 }}><Chart size={18} /> Revenue by month</p>
        <div className="bars" role="img" aria-label={months.map((m, i) => `${monthName(m, 'short')}: ${money(vals[i]!)}`).join(', ')}>
          {months.map((m, i) => (
            <div key={m + key} className={'bar' + (m === key ? ' now' : '')} style={{ height: `${(vals[i]! / max) * 100}%`, animationDelay: `${i * 0.05}s` }} title={money(vals[i]!)} />
          ))}
        </div>
        <div className="bar-labels">{months.map((m) => <span key={m}>{monthName(m, 'short')}</span>)}</div>
      </div>

      <p className="section-label">Who still owes you</p>
      {!unpaid.length && <p className="sub" style={{ margin: '0 4px' }}>Everyone has paid. Nice.</p>}
      <div className="list">
        {unpaid.map(({ d, status, due }) => (
          <Link key={d.id} to={`/docs/${d.id}`} className="row">
            <span className="grow">
              <span className="title ellipsis" style={{ display: 'block' }}>{names.get(d.clientId) ?? 'No client'}</span>
              <span className="sub" style={{ display: 'block' }}>{d.number} · due {niceDate(d.dueDate)}</span>
            </span>
            <span className="right"><span className="amount" style={{ display: 'block' }}>{money(due)}</span><Chip status={status} /></span>
          </Link>
        ))}
      </div>

      <p className="section-label">Quotes waiting</p>
      {!pending.length && <p className="sub" style={{ margin: '0 4px' }}>No open quotes.</p>}
      <div className="list">
        {pending.map(({ d, status }) => (
          <Link key={d.id} to={`/docs/${d.id}`} className="row">
            <span className="grow">
              <span className="title ellipsis" style={{ display: 'block' }}>{names.get(d.clientId) ?? 'No client'}</span>
              <span className="sub" style={{ display: 'block' }}>{d.number} · {niceDate(d.date)}</span>
            </span>
            <span className="right"><span className="amount" style={{ display: 'block' }}>{money(total(d))}</span><Chip status={status} /></span>
          </Link>
        ))}
      </div>
    </div>
  );
}
