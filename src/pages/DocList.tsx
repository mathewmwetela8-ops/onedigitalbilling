import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { DocKind } from '../types';
import { useClients, useDocs, usePayments } from '../lib/hooks';
import { money, niceDate } from '../lib/format';
import { paidFor, statusOf, total } from '../lib/docs';
import { Chip } from '../components/ui';
import { Plus } from '../components/Icons';

const FILTERS: Record<DocKind, string[]> = {
  quote: ['All', 'Open', 'Accepted'],
  invoice: ['All', 'Unpaid', 'Paid']
};

export default function DocList({ kind }: { kind: DocKind }) {
  const docs = useDocs();
  const clients = useClients();
  const payments = usePayments() ?? [];
  const nav = useNavigate();
  const [filter, setFilter] = useState('All');
  const [q, setQ] = useState('');
  const names = useMemo(() => new Map((clients ?? []).map((c) => [c.id, c.name])), [clients]);

  const rows = (docs ?? [])
    .filter((d) => d.kind === kind)
    .map((d) => ({ d, status: statusOf(d, payments), client: names.get(d.clientId) ?? 'No client', tot: total(d), paid: paidFor(d.id, payments) }))
    .filter((r) => {
      if (filter === 'Open') return ['Draft', 'Sent'].includes(r.status);
      if (filter === 'Accepted') return ['Accepted', 'Invoiced'].includes(r.status);
      if (filter === 'Unpaid') return r.status !== 'Paid';
      if (filter === 'Paid') return r.status === 'Paid';
      return true;
    })
    .filter((r) => (r.client + r.d.number).toLowerCase().includes(q.toLowerCase()));

  const isQ = kind === 'quote';
  return (
    <div className="page screen" key={kind}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
        <h1 className="h1">{isQ ? 'Quotations' : 'Invoices'}</h1>
        <button type="button" className="btn gloss small" onClick={() => nav(`/new/${kind}`)}><Plus size={18} /> New</button>
      </div>
      <p className="lead">{isQ ? 'Send a quote, then turn it into an invoice when the client agrees.' : 'See who has paid and who still owes.'}</p>
      <div className="tabs" role="tablist">
        {FILTERS[kind].map((f) => (
          <button key={f} type="button" role="tab" aria-selected={filter === f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{f}</button>
        ))}
      </div>
      {!!docs?.some((d) => d.kind === kind) && (
        <input className="input" style={{ marginBottom: 12 }} placeholder="Search by client or number" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      {docs && !rows.length && (
        <div className="empty card">
          <p>{docs.some((d) => d.kind === kind) ? 'Nothing here.' : isQ ? 'No quotations yet.' : 'No invoices yet.'}</p>
          <button type="button" className="btn leaf" onClick={() => nav(`/new/${kind}`)}>{isQ ? 'Create a quotation' : 'Create an invoice'}</button>
        </div>
      )}
      <div className="list stagger">
        {rows.map(({ d, status, client, tot, paid }) => (
          <Link key={d.id} to={`/docs/${d.id}`} className="row">
            <span className="grow">
              <span className="title ellipsis" style={{ display: 'block' }}>{client}</span>
              <span className="sub" style={{ display: 'block' }}>{d.number} · {niceDate(d.date)}</span>
            </span>
            <span className="right">
              <span className="amount" style={{ display: 'block' }}>{money(status === 'Part paid' || status === 'Overdue' ? tot - paid : tot)}</span>
              <Chip status={status} />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
