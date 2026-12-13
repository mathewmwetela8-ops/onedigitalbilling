import { useEffect, useMemo, useState } from 'react';
import type { Client, Doc, Settings } from '../types';
import { Sheet, useToast } from './ui';
import { Download, Mail, WhatsApp } from './Icons';
import { buildPdf } from '../lib/pdf';
import { canShareFiles, download, fileFor, pdfName, markSent, message, openEmail, openWhatsAppChat, sharePdf } from '../lib/share';
import { total } from '../lib/docs';

export type SendMode = 'whatsapp' | 'email';

export default function SendSheet({
  open, onClose, mode, doc, client, settings, paid
}: { open: boolean; onClose: () => void; mode: SendMode; doc: Doc; client?: Client; settings: Settings; paid: number }) {
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const balance = doc.kind === 'invoice' ? Math.max(0, total(doc) - paid) : total(doc);

  useEffect(() => {
    if (!open) return;
    setText(message(doc, client, settings, balance));
    let gone = false;
    buildPdf(doc, client, settings, paid).then((b) => !gone && setFile(fileFor(doc, b, client)));
    return () => {
      gone = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const canShare = useMemo(() => (file ? canShareFiles(file) : false), [file]);
  const isWa = mode === 'whatsapp';
  const missing = isWa ? !client?.whatsapp : !client?.email;

  const preview = () => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const done = async (msg: string) => {
    await markSent(doc);
    toast(msg);
    onClose();
  };

  const sharePrimary = async () => {
    if (!file) return;
    setBusy(true);
    const ok = await sharePdf(file, text);
    setBusy(false);
    if (ok) await done(`${doc.number} shared`);
  };

  const desktopSend = async () => {
    if (!file) return;
    download(file);
    if (isWa) openWhatsAppChat(client, text);
    else openEmail(doc, client, text, settings);
    await done(isWa ? 'PDF downloaded. Attach it in the WhatsApp chat that just opened.' : 'PDF downloaded. Attach it to the email that just opened.');
  };

  const chatOnly = async () => {
    openWhatsAppChat(client, text);
    await done(`WhatsApp opened for ${client?.name ?? 'the client'}`);
  };

  return (
    <Sheet open={open} onClose={onClose} label={isWa ? 'Send to WhatsApp' : 'Send by email'}>
      <h2 className="h2" style={{ fontSize: 20, marginBottom: 12 }}>{isWa ? 'Send to WhatsApp' : 'Send by email'}</h2>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: 'var(--bg)', borderRadius: 14, padding: 12 }}>
        <span style={{ width: 44, height: 54, borderRadius: 8, background: '#fff', boxShadow: '0 0 0 1.5px #cfe0d8 inset', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 800, color: '#b4410c' }}>PDF</span>
        <div className="grow">
          <p className="title">{file?.name ?? pdfName(doc, client)}</p>
          <p className="sub">To {client?.name ?? '—'} · {isWa ? client?.whatsapp || 'no WhatsApp number' : client?.email || 'no email'}</p>
        </div>
        <button type="button" className="btn ghost small" onClick={preview} disabled={!file}>Preview</button>
      </div>
      {missing && (
        <p style={{ marginTop: 10, color: '#9a3412', fontSize: 13, fontWeight: 600 }}>
          This client has no {isWa ? 'WhatsApp number' : 'email address'} yet. Add it in Clients, or pick the contact yourself after sharing.
        </p>
      )}
      <label htmlFor="msg" style={{ display: 'block', margin: '14px 0 6px', fontSize: 13, fontWeight: 700, color: '#3a4d45' }}>Message</label>
      <textarea id="msg" className="input" rows={5} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="stack" style={{ marginTop: 16 }}>
        {canShare ? (
          <>
            <button type="button" className={'btn block ' + (isWa ? 'wa' : 'gloss')} disabled={!file || busy} onClick={sharePrimary}>
              {isWa ? <WhatsApp /> : <Mail />} {isWa ? 'Send PDF on WhatsApp' : 'Send PDF by email'}
            </button>
            {isWa && client?.whatsapp && (
              <button type="button" className="btn block ghost" onClick={chatOnly}>Open chat with {client.name.split(' ')[0]} (message only)</button>
            )}
          </>
        ) : (
          <button type="button" className={'btn block ' + (isWa ? 'wa' : 'gloss')} disabled={!file} onClick={desktopSend}>
            <Download /> {isWa ? 'Download PDF and open WhatsApp' : 'Download PDF and open email'}
          </button>
        )}
        <button type="button" className="btn block" style={{ background: 'transparent', color: 'var(--forest)', height: 46 }} onClick={onClose}>Cancel</button>
      </div>
    </Sheet>
  );
}
