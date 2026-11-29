import { save } from '../db';
import type { Client, Doc, Settings } from '../types';
import { money, waNumber } from './format';
import { total } from './docs';
import { cloudEnabled } from './supabase';

export function publicLink(doc: Doc): string | null {
  return cloudEnabled ? `${location.origin}/d/${doc.publicToken}` : null;
}

export function kindWord(doc: Doc) {
  return doc.kind === 'quote' ? 'quotation' : 'invoice';
}

export function message(doc: Doc, client: Client | undefined, s: Settings, balance?: number): string {
  const amt = money(balance ?? total(doc));
  const link = publicLink(doc);
  return (
    `Hello ${client?.name ?? ''}, here is your ${kindWord(doc)} ${doc.number} from ${s.companyName} for ${amt}.` +
    (link ? `\n\nView or download it here: ${link}` : '\n\nThe PDF is attached.') +
    `\n\nThank you,\n${s.companyName} · ${s.phone}`
  );
}

export function fileFor(doc: Doc, blob: Blob): File {
  return new File([blob], `${doc.number}.pdf`, { type: 'application/pdf' });
}

export function canShareFiles(file: File): boolean {
  try {
    return !!navigator.canShare && navigator.canShare({ files: [file] });
  } catch {
    return false;
  }
}

export function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export async function markSent(doc: Doc) {
  if (!doc.sentAt) await save('docs', { ...doc, sentAt: Date.now() });
}

/** Phone share sheet with the PDF attached (pick WhatsApp, then the client). */
export async function sharePdf(file: File, text: string): Promise<boolean> {
  try {
    await navigator.share({ files: [file], text });
    return true;
  } catch {
    return false;
  }
}

/** Opens WhatsApp straight to the client's chat with the message typed in. */
export function openWhatsAppChat(client: Client | undefined, text: string) {
  const n = waNumber(client?.whatsapp ?? '');
  const url = `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener');
}

export function openEmail(doc: Doc, client: Client | undefined, text: string, s: Settings) {
  const subject = `${doc.kind === 'quote' ? 'Quotation' : 'Invoice'} ${doc.number} from ${s.companyName}`;
  location.href = `mailto:${encodeURIComponent(client?.email ?? '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
}
