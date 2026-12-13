import { save } from '../db';
import type { Client, Doc, Settings } from '../types';
import { money, waNumber } from './format';
import { total } from './docs';
import { mode } from './mode';

export function publicLink(doc: Doc): string | null {
  return mode.kind === 'cloud' ? `${location.origin}/d/${doc.publicToken}` : null;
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

/** "AFRICO CASH ADVANCE LTD - QT-0001.pdf": client first, number after so a quote and its invoice don't clash. */
export function pdfName(doc: Doc, client?: Client): string {
  const clean = (t: string) =>
    t
      .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[\s.]+|[\s.]+$/g, '')
      .slice(0, 80);
  const who = clean(client?.name ?? '');
  const num = clean(doc.number);
  return `${who ? (num ? `${who} - ${num}` : who) : num || kindWord(doc)}.pdf`;
}

export function fileFor(doc: Doc, blob: Blob, client?: Client): File {
  return new File([blob], pdfName(doc, client), { type: 'application/pdf' });
}

function isIOS() {
  return /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

/**
 * Saves the PDF to the device. Chrome, Mac Safari and iPhone Safari download it straight away.
 * An app added to the iPhone home screen can't download, so it opens the share sheet,
 * where "Save to Files" saves it under the same name.
 */
export async function savePdf(file: File): Promise<'downloaded' | 'shared' | 'cancelled'> {
  if (isIOS() && isStandalone() && canShareFiles(file)) {
    try {
      await navigator.share({ files: [file] });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  download(file);
  return 'downloaded';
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
