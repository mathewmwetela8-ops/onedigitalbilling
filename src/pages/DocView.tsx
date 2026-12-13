import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, remove, save } from '../db';
import { useDoc, usePayments, useSettings } from '../lib/hooks';
import { money, niceDate } from '../lib/format';
import { convertToInvoice, paidFor, statusOf, total } from '../lib/docs';
import { buildPdf } from '../lib/pdf';
import { fileFor, pdfName, publicLink, savePdf } from '../lib/share';
import DocPaper from '../components/DocPaper';
import SendSheet, { type SendMode } from '../components/SendSheet';
import { Chip, TopBar, useToast } from '../components/ui';
import { Copy, Download, Edit, Mail, Money, Trash, WhatsApp } from '../components/Icons';

const METHOD: Record<string, string> = { mtn: 'MTN MoMo', airtel: 'Airtel Money', zamtel: 'Zamtel Kwacha', bank: 'Bank transfer', cash: 'Cash', card: 'Card', other: 'Other' };

export default function DocView() {
  const { id } = useParams();
  const doc = useDoc(id);
  const settings = useSettings();
  const payments = usePayments() ?? [];
  const client = useLiveQuery(async () => (doc?.clientId ? db.clients.get(doc.clientId) : undefined), [doc?.clientId]);
  const linked = useLiveQuery(async () => {
    const lid = doc?.invoiceId ?? doc?.quoteId;
    return lid ? db.docs.get(lid) : undefined;
  }, [doc?.invoiceId, doc?.quoteId]);
  const nav = useNavigate();
  const toast = useToast();
  const [send, setSend] = useState<SendMode | null>(null);
  const [pdf, setPdf] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const paidNow = doc ? paidFor(doc.id, payments) : 0;
  const settingsKey = JSON.stringify(settings); // useSettings makes a new object every render

  // Build the PDF ahead of time so the tap saves it at once (Safari only allows a
  // download or share straight after a tap, not after a slow wait).
  useEffect(() => {
    if (!doc || doc.deleted || !settings) return;
    let gone = false;
    setPdf(null);
    buildPdf(doc, client, settings, paidNow).then((b) => !gone && setPdf(fileFor(doc, b, client))).catch(() => {});
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc, client, settingsKey, paidNow]);

  const mine = useMemo(() => payments.filter((p) => p.docId === id).sort((a, b) => b.date.localeCompare(a.date)), [payments, id]);

  if (doc === undefined) return <div className="page" />;
  if (!doc || doc.deleted)
    return (
      <div className="page empty">
        <p>This document was not found.</p>
        <Link to="/" className="btn gloss">Go home</Link>
      </div>
    );

  const isQ = doc.kind === 'quote';
  const paid = paidFor(doc.id, payments);
  const status = statusOf(doc, payments);
  const tot = total(doc);
  const link = publicLink(doc);

  const toInvoice = async () => {
    const inv = await convertToInvoice(doc);
    toast(`${doc.number} is now invoice ${inv.number}`);
    nav(`/docs/${inv.id}`);
  };

  return (
    <div className="page screen">
      <TopBar title={`${isQ ? 'Quotation' : 'Invoice'} ${doc.number}`} right={<Chip status={status} />} />

      <DocPaper doc={doc} client={client} settings={settings} paid={paid} />

      <div className="stack stagger" style={{ marginTop: 18 }}>
        <button
          type="button"
          className="btn gloss block"
          disabled={saving}
          onClick={async () => {
            setSaving(true);
            try {
              const file = pdf ?? fileFor(doc, await buildPdf(doc, client, settings, paid), client);
              const res = await savePdf(file);
              if (res === 'downloaded') toast(`Saved ${file.name}`);
            } catch {
              toast('Could not make the PDF. Please try again.');
            } finally {
              setSaving(false);
            }
          }}
        >
          <Download /> {saving ? 'Preparing PDF…' : 'Download PDF'}
        </button>
        <p className="sub" style={{ margin: '-4px 4px 2px', textAlign: 'center' }}>Saves as “{pdfName(doc, client)}”</p>
        <button type="button" className="btn wa block" onClick={() => setSend('whatsapp')}><WhatsApp /> Send to WhatsApp</button>
        <button type="button" className="btn ghost block" onClick={() => setSend('email')}><Mail /> Send by email</button>
        {isQ && !doc.invoiceId && <button type="button" className="btn gloss block" onClick={toInvoice}>Turn into invoice</button>}
        {!isQ && status !== 'Paid' && (
          <button type="button" className="btn gloss block" onClick={() => nav(`/docs/${doc.id}/pay`)}><Money /> Record a payment</button>
        )}
        <button type="button" className="btn ghost block" onClick={() => nav(`/docs/${doc.id}/edit`)}><Edit /> Edit</button>
        {link && (
          <button type="button" className="btn ghost block" onClick={async () => { await navigator.clipboard.writeText(link); toast('Client link copied'); }}>
            <Copy /> Copy client link
          </button>
        )}
      </div>

      {linked && !linked.deleted && (
        <Link to={`/docs/${linked.id}`} className="row card lift" style={{ marginTop: 16 }}>
          <span className="grow">
            <span className="sub" style={{ display: 'block' }}>{isQ ? 'Invoice made from this quote' : 'Made from quotation'}</span>
            <span className="title" style={{ display: 'block' }}>{linked.number}</span>
          </span>
          <Chip status={statusOf(linked, payments)} />
        </Link>
      )}

      {!isQ && (
        <>
          <p className="section-label">Payments</p>
          {!mine.length && <p className="sub" style={{ margin: '0 4px' }}>No payments yet. Balance {money(tot)}.</p>}
          <div className="list">
            {mine.map((p) => (
              <div key={p.id} className="row">
                <span className="grow">
                  <span className="title" style={{ display: 'block' }}>{money(p.amount)}</span>
                  <span className="sub" style={{ display: 'block' }}>{METHOD[p.method]} · {niceDate(p.date)}{p.note ? ' · ' + p.note : ''}</span>
                </span>
                <button type="button" className="btn ghost iconbtn" aria-label="Delete payment" onClick={async () => { if (confirm('Delete this payment?')) { await remove('payments', p.id); toast('Payment deleted'); } }}>
                  <Trash size={18} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}

      {isQ && !doc.invoiceId && (
        <div className="grid2" style={{ marginTop: 16 }}>
          <button type="button" className="btn ghost" onClick={async () => { await save('docs', { ...doc, accepted: !doc.accepted, declined: false }); }}>{doc.accepted ? 'Undo accepted' : 'Mark accepted'}</button>
          <button type="button" className="btn ghost" onClick={async () => { await save('docs', { ...doc, declined: !doc.declined, accepted: false }); }}>{doc.declined ? 'Undo declined' : 'Mark declined'}</button>
        </div>
      )}
      <button
        type="button"
        className="btn danger block"
        style={{ marginTop: 22 }}
        onClick={async () => {
          if (!confirm(`Delete ${doc.number}? This cannot be undone.`)) return;
          await remove('docs', doc.id);
          for (const p of mine) await remove('payments', p.id);
          toast(`${doc.number} deleted`);
          nav(isQ ? '/quotes' : '/invoices', { replace: true });
        }}
      >
        <Trash /> Delete {isQ ? 'quotation' : 'invoice'}
      </button>

      {send && <SendSheet open onClose={() => setSend(null)} mode={send} doc={doc} client={client} settings={settings} paid={paid} />}
    </div>
  );
}
