import type { Client, Doc, Settings } from '../types';
import { longDate, money } from '../lib/format';
import { subtotal, total } from '../lib/docs';
import BrandLogo from './BrandLogo';

export default function DocPaper({ doc, client, settings: s, paid = 0 }: { doc: Doc; client?: Client; settings: Settings; paid?: number }) {
  const isQuote = doc.kind === 'quote';
  const bank: [string, string][] = (
    [
      ['Bank', s.bankName],
      ['Account name', s.accountName],
      ['Account no.', s.accountNumber],
      ['Branch', s.branch],
      ['Mobile money', s.mobileMoney]
    ] as [string, string][]
  ).filter(([, v]) => v);
  const fullyPaid = !isQuote && total(doc) > 0 && paid >= total(doc) - 0.005;
  const balance = fullyPaid ? total(doc) : Math.max(0, total(doc) - (isQuote ? 0 : paid));
  return (
    <article className="doc" aria-label={`${isQuote ? 'Quotation' : 'Invoice'} ${doc.number}`}>
      <div className="doc-head">
        <div>
          <BrandLogo s={s} height={30} />
          <p className="addr">
            {s.address}
            <br />
            {[s.phone, s.email, s.website].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div>
          <p className="kind">{isQuote ? 'QUOTATION' : 'INVOICE'}</p>
          <p className="no">{doc.number}</p>
        </div>
      </div>
      <div className="doc-body">
        <div className="doc-meta">
          <div>
            <p className="k">{isQuote ? 'Prepared for' : 'Bill to'}</p>
            <p className="v">{client?.name ?? 'Choose a client'}</p>
            {client?.email && <p>{client.email}</p>}
            {client?.whatsapp && <p>WhatsApp {client.whatsapp}</p>}
          </div>
          <div>
            <p className="k">Date</p>
            <p className="v">{longDate(doc.date)}</p>
            <p className="k" style={{ marginTop: 10 }}>{isQuote ? 'Valid until' : 'Due date'}</p>
            <p className="v">{longDate(doc.dueDate)}</p>
          </div>
        </div>
        <table className="doc-lines">
          <thead>
            <tr>
              <th>Item</th>
              <th className="n">Qty</th>
              <th className="n">Amount</th>
            </tr>
          </thead>
          <tbody>
            {doc.lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <strong style={{ color: '#10231c' }}>{l.name}</strong>
                  {l.description && <div style={{ fontSize: 12 }}>{l.description}</div>}
                  <div style={{ fontSize: 12 }}>{money(l.price)} each</div>
                </td>
                <td className="n">{l.qty}</td>
                <td className="n" style={{ fontWeight: 700, color: '#10231c' }}>{money(l.qty * l.price)}</td>
              </tr>
            ))}
            {!doc.lines.length && (
              <tr>
                <td colSpan={3} style={{ color: '#4f635a' }}>No items yet</td>
              </tr>
            )}
          </tbody>
        </table>
        <div className="doc-total">
          <div>
            <div className="l"><span>Subtotal</span><strong>{money(subtotal(doc))}</strong></div>
            {!!doc.discount && <div className="l"><span>Discount</span><strong>- {money(doc.discount)}</strong></div>}
            {!isQuote && paid > 0 && !fullyPaid && <div className="l"><span>Paid</span><strong>- {money(paid)}</strong></div>}
            <div className="l big"><span>{fullyPaid ? 'Paid in full' : !isQuote && paid > 0 ? 'Balance due' : 'Total'}</span><span>{money(balance)}</span></div>
          </div>
        </div>
        <div className="doc-foot">
          <div className="bank">
            <p className="k">HOW TO PAY</p>
            {bank.length ? (
              bank.map(([k, v]) => (
                <p key={k}>
                  <span style={{ color: '#4f635a' }}>{k}: </span>
                  <strong style={{ color: '#10231c' }}>{v}</strong>
                </p>
              ))
            ) : (
              <p>Contact us for payment details: {s.phone}</p>
            )}
            <p>
              <span style={{ color: '#4f635a' }}>Reference: </span>
              <strong style={{ color: '#10231c' }}>{doc.number}</strong>
            </p>
          </div>
          <div className="terms">
            <p className="k">TERMS</p>
            {[doc.terms, doc.notes].filter(Boolean).join('\n\n') || '—'}
          </div>
        </div>
      </div>
    </article>
  );
}
