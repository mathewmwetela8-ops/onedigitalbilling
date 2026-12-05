import { db, save, uid, token, getSettings } from '../db';
import type { Doc, DocKind, Payment } from '../types';
import { addDays, today } from './format';

export function subtotal(doc: Pick<Doc, 'lines'>): number {
  return doc.lines.reduce((a, l) => a + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);
}

export function total(doc: Pick<Doc, 'lines' | 'discount'>): number {
  return Math.max(0, subtotal(doc) - (Number(doc.discount) || 0));
}

export function paidFor(docId: string, payments: Payment[]): number {
  return payments.filter((p) => p.docId === docId && !p.deleted).reduce((a, p) => a + p.amount, 0);
}

export type Status = 'Draft' | 'Sent' | 'Accepted' | 'Declined' | 'Invoiced' | 'Paid' | 'Part paid' | 'Overdue' | 'Expired';

export function statusOf(doc: Doc, payments: Payment[]): Status {
  const t = today();
  if (doc.kind === 'quote') {
    if (doc.invoiceId) return 'Invoiced';
    if (doc.accepted) return 'Accepted';
    if (doc.declined) return 'Declined';
    if (doc.dueDate && doc.dueDate < t && doc.sentAt) return 'Expired';
    return doc.sentAt ? 'Sent' : 'Draft';
  }
  const paid = paidFor(doc.id, payments);
  const tot = total(doc);
  if (tot > 0 && paid >= tot - 0.005) return 'Paid';
  if (paid > 0) return doc.dueDate && doc.dueDate < t ? 'Overdue' : 'Part paid';
  if (doc.dueDate && doc.dueDate < t && doc.sentAt) return 'Overdue';
  return doc.sentAt ? 'Sent' : 'Draft';
}

export const STATUS_STYLE: Record<Status, string> = {
  Draft: 'chip-grey',
  Sent: 'chip-blue',
  Accepted: 'chip-green',
  Invoiced: 'chip-green',
  Declined: 'chip-grey',
  Expired: 'chip-grey',
  Paid: 'chip-paid',
  'Part paid': 'chip-purple',
  Overdue: 'chip-orange'
};

async function nextNumber(kind: DocKind, s: { quotePrefix?: string; invoicePrefix?: string }): Promise<string> {
  const prefix = (kind === 'quote' ? s.quotePrefix : s.invoicePrefix) || (kind === 'quote' ? 'QT-' : 'INV-');
  const all = await db.docs.where('kind').equals(kind).toArray();
  const max = all.reduce((m, d) => {
    const n = parseInt(d.number.replace(/\D/g, ''), 10);
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return prefix + String(max + 1).padStart(4, '0');
}

export async function newDoc(kind: DocKind, clientId = ''): Promise<Doc> {
  const s = await getSettings();
  const date = today();
  return {
    id: uid(),
    updatedAt: 0,
    kind,
    number: await nextNumber(kind, s),
    clientId,
    date,
    dueDate: addDays(date, kind === 'quote' ? s.quoteValidDays : s.invoiceDueDays),
    lines: [],
    discount: 0,
    terms: kind === 'quote' ? s.quoteTerms : s.invoiceTerms,
    publicToken: token()
  };
}

/** Copies a quote into a new invoice and links the two. */
export async function convertToInvoice(quote: Doc): Promise<Doc> {
  if (quote.invoiceId) {
    const existing = await db.docs.get(quote.invoiceId);
    if (existing && !existing.deleted) return existing;
  }
  const inv = await newDoc('invoice', quote.clientId);
  inv.lines = quote.lines.map((l) => ({ ...l, id: uid() }));
  inv.discount = quote.discount;
  inv.notes = quote.notes;
  inv.quoteId = quote.id;
  const saved = await save('docs', inv);
  await save('docs', { ...quote, accepted: true, invoiceId: saved.id });
  return saved;
}
