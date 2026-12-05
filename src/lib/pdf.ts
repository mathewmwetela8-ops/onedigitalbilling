import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Client, Doc, Settings } from '../types';
import { longDate, money } from './format';
import { subtotal, total } from './docs';
import { hexToRgb, logoSize, mix, paletteOf } from './theme';

const INK: [number, number, number] = [16, 35, 28];
const MUTED: [number, number, number] = [79, 99, 90];

const logoCache = new Map<string, { data: string; ratio: number }>();
async function loadLogo(src: string): Promise<{ data: string; ratio: number } | null> {
  const hit = logoCache.get(src);
  if (hit) return hit;
  try {
    const blob = await (await fetch(src)).blob();
    const data = await new Promise<string>((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result as string);
      r.onerror = rej;
      r.readAsDataURL(blob);
    });
    const out = { data, ratio: await logoSize(data) };
    logoCache.set(src, out);
    return out;
  } catch {
    return null;
  }
}

export async function buildPdf(doc: Doc, client: Client | undefined, s: Settings, paid = 0): Promise<Blob> {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210;
  const M = 16;
  const isQuote = doc.kind === 'quote';
  const pal = paletteOf(s);
  const FOREST = hexToRgb(pal.dark);
  const LEAF = hexToRgb(pal.accent);
  const MINT = hexToRgb(mix(pal.accent, '#ffffff', 0.9));
  const SOFT = hexToRgb(mix(pal.accent, '#ffffff', 0.78));

  // Header band
  pdf.setFillColor(...FOREST);
  pdf.rect(0, 0, W, 46, 'F');
  const img = s.logo ? await loadLogo(s.logo) : null;
  if (img) {
    // Fit inside 60 x 15 mm, keeping the logo's shape.
    let h = 15;
    let w = h * img.ratio;
    if (w > 60) {
      w = 60;
      h = w / img.ratio;
    }
    const x = M;
    const y = 10 + (15 - h) / 2;
    if (!s.logoOnDark) {
      pdf.setFillColor(255, 255, 255);
      pdf.roundedRect(x - 2.5, y - 2.5, w + 5, h + 5, 2, 2, 'F');
    }
    const fmt = /^data:image\/jpe?g/i.test(img.data) ? 'JPEG' : 'PNG';
    pdf.addImage(img.data, fmt, x, y, w, h);
  } else {
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(20);
    pdf.text(s.companyName, M, 21);
  }
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(...SOFT);
  pdf.text(s.address, M, 33);
  pdf.text([s.phone, s.email, s.website].filter(Boolean).join('   ·   '), M, 38);

  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(...LEAF);
  pdf.setFontSize(10);
  pdf.text(isQuote ? 'QUOTATION' : 'INVOICE', W - M, 19, { align: 'right', charSpace: 1 });
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(22);
  pdf.text(doc.number, W - M, 30, { align: 'right' });

  // Client + dates
  let y = 60;
  const label = (t: string, x: number, yy: number) => {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    pdf.setTextColor(...MUTED);
    pdf.text(t, x, yy, { charSpace: 0.6 });
  };
  label(isQuote ? 'PREPARED FOR' : 'BILL TO', M, y);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.setTextColor(...INK);
  pdf.text(client?.name ?? '—', M, y + 6);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(58, 77, 69);
  const cl = [client?.email, client?.whatsapp ? 'WhatsApp ' + client.whatsapp : '', client?.address].filter(Boolean) as string[];
  pdf.text(cl, M, y + 11.5);

  const cx = 120;
  label('DATE', cx, y);
  label(isQuote ? 'VALID UNTIL' : 'DUE DATE', cx + 40, y);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(...INK);
  pdf.text(longDate(doc.date), cx, y + 6);
  pdf.text(longDate(doc.dueDate), cx + 40, y + 6);

  y += 28;

  // Items
  autoTable(pdf, {
    startY: y,
    margin: { left: M, right: M },
    head: [['Item', 'Qty', 'Price', 'Amount']],
    body: doc.lines.map((l) => [
      { content: l.name + (l.description ? '\n' + l.description : ''), styles: { fontStyle: 'normal' } },
      String(l.qty),
      money(l.price),
      money(l.qty * l.price)
    ]),
    theme: 'plain',
    styles: { font: 'helvetica', fontSize: 9.5, textColor: INK, cellPadding: { top: 4, bottom: 4, left: 4, right: 4 }, lineColor: [227, 236, 231], lineWidth: { bottom: 0.3 } },
    headStyles: { fillColor: FOREST, textColor: [255, 255, 255], fontStyle: 'bold', lineWidth: 0 },
    columnStyles: { 1: { halign: 'center', cellWidth: 16 }, 2: { halign: 'right', cellWidth: 34 }, 3: { halign: 'right', cellWidth: 36, fontStyle: 'bold' } },
    didParseCell: (d) => {
      if (d.section === 'head' && d.column.index > 0) d.cell.styles.halign = d.column.index === 1 ? 'center' : 'right';
    }
  });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (pdf as any).lastAutoTable.finalY + 6;

  // Totals
  const tx = W - M - 76;
  const row = (k: string, v: string, yy: number) => {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    pdf.setTextColor(58, 77, 69);
    pdf.text(k, tx + 4, yy);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(...INK);
    pdf.text(v, W - M - 4, yy, { align: 'right' });
  };
  row('Subtotal', money(subtotal(doc)), y + 4);
  let ty = y + 4;
  if (doc.discount) {
    ty += 7;
    row('Discount', '- ' + money(doc.discount), ty);
  }
  const fullyPaid = !isQuote && total(doc) > 0 && paid >= total(doc) - 0.005;
  if (!isQuote && paid > 0 && !fullyPaid) {
    ty += 7;
    row('Paid', '- ' + money(paid), ty);
  }
  ty += 5;
  pdf.setFillColor(...FOREST);
  pdf.roundedRect(tx, ty, 76, 11, 2, 2, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10.5);
  pdf.text(fullyPaid ? 'Paid in full' : !isQuote && paid > 0 ? 'Balance due' : 'Total', tx + 4, ty + 7.2);
  pdf.setFontSize(12);
  pdf.text(money(fullyPaid ? total(doc) : Math.max(0, total(doc) - (isQuote ? 0 : paid))), W - M - 4, ty + 7.4, { align: 'right' });
  if (fullyPaid) {
    pdf.setFillColor(...MINT);
    pdf.setDrawColor(...LEAF);
    pdf.setLineWidth(0.8);
    pdf.roundedRect(M, ty, 34, 11, 2, 2, 'FD');
    pdf.setTextColor(11, 93, 51);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.text('PAID', M + 17, ty + 7.4, { align: 'center', charSpace: 1.5 });
  }
  y = ty + 22;

  if (y > 230) {
    pdf.addPage();
    y = 20;
  }

  // Bank details + terms
  const bw = (W - 2 * M - 8) / 2;
  pdf.setDrawColor(...LEAF);
  pdf.setLineWidth(0.6);
  pdf.roundedRect(M, y, bw, 42, 3, 3, 'S');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(...FOREST);
  pdf.text('HOW TO PAY', M + 5, y + 7, { charSpace: 0.6 });
  const bank: [string, string][] = [
    ['Bank', s.bankName],
    ['Account name', s.accountName],
    ['Account no.', s.accountNumber],
    ['Branch', s.branch],
    ['Mobile money', s.mobileMoney],
    ['Reference', doc.number]
  ].filter(([, v]) => v) as [string, string][];
  let by = y + 13.5;
  if (bank.length === 1) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.setTextColor(...MUTED);
    pdf.text('Contact us for payment details: ' + s.phone, M + 5, by, { maxWidth: bw - 10 });
    by += 10;
  }
  for (const [k, v] of bank) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.5);
    pdf.setTextColor(...MUTED);
    pdf.text(k, M + 5, by);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(...INK);
    pdf.text(v, M + 32, by, { maxWidth: bw - 36 });
    by += 5.2;
  }

  const rx = M + bw + 8;
  pdf.setFillColor(243, 247, 245);
  pdf.roundedRect(rx, y, bw, 42, 3, 3, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(...FOREST);
  pdf.text('TERMS', rx + 5, y + 7, { charSpace: 0.6 });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(58, 77, 69);
  const terms = [doc.terms, doc.notes].filter(Boolean).join('\n\n');
  pdf.text(pdf.splitTextToSize(terms || '—', bw - 10).slice(0, 6), rx + 5, y + 13.5);

  // Footer
  const fy = 285;
  pdf.setDrawColor(227, 236, 231);
  pdf.setLineWidth(0.3);
  pdf.line(M, fy - 6, W - M, fy - 6);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(...MUTED);
  pdf.text('Thank you for choosing ' + s.companyName + '.', M, fy);
  pdf.text(s.address.split(',').slice(0, 3).join(','), W - M, fy, { align: 'right' });

  return pdf.output('blob');
}
