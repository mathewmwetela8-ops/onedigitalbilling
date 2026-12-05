type P = { size?: number; stroke?: string; width?: number };
const base = (size = 24, stroke = 'currentColor', width = 2.2) => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke, strokeWidth: width,
  strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true
});
export const Home = (p: P) => <svg {...base(p.size, p.stroke, p.width)}><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" /></svg>;
export const QuoteIcon = (p: P) => <svg {...base(p.size, p.stroke, p.width)}><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" /><path d="M14 3v5h5M9 13h6M9 17h4" /></svg>;
export const NewQuote = (p: P) => <svg {...base(p.size, p.stroke, p.width)}><path d="M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8z" /><path d="M14 3v5h5M12 11v6M9 14h6" /></svg>;
export const InvoiceIcon = (p: P) => <svg {...base(p.size, p.stroke, p.width)}><path d="M6 2h12v20l-3-2-3 2-3-2-3 2z" /><path d="M9 7h6M9 11h6M9 15h3" /></svg>;
export const NewInvoice = (p: P) => <svg {...base(p.size, p.stroke, p.width)}><path d="M6 2h12v20l-3-2-3 2-3-2-3 2z" /><path d="M12 7v8M8 11h8" /></svg>;
export const Users = (p: P) => <svg {...base(p.size, p.stroke, p.width)}><circle cx="9" cy="8" r="4" /><path d="M2 21c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 0 1 0 8M22 21c0-3-1.5-5-4-5.7" /></svg>;
export const Chart = (p: P) => <svg {...base(p.size, p.stroke, p.width)}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>;
export const Gear = (p: P) => <svg {...base(p.size, p.stroke, p.width)}><path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" /><circle cx="16" cy="6" r="2" /><circle cx="10" cy="12" r="2" /><circle cx="18" cy="18" r="2" /></svg>;
export const Back = (p: P) => <svg {...base(p.size ?? 20, p.stroke, p.width ?? 2.4)}><path d="M15 18l-6-6 6-6" /></svg>;
export const Plus = (p: P) => <svg {...base(p.size ?? 20, p.stroke, p.width ?? 2.6)}><path d="M12 5v14M5 12h14" /></svg>;
export const Arrow = (p: P) => <svg {...base(p.size ?? 22, p.stroke, p.width ?? 2.8)}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
export const Check = (p: P) => <svg {...base(p.size ?? 20, p.stroke, p.width ?? 3)}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
export const Mail = (p: P) => <svg {...base(p.size ?? 20, p.stroke, p.width)}><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></svg>;
export const Download = (p: P) => <svg {...base(p.size ?? 20, p.stroke, p.width)}><path d="M12 3v12M7 10l5 5 5-5M4 21h16" /></svg>;
export const Trash = (p: P) => <svg {...base(p.size ?? 20, p.stroke, p.width)}><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>;
export const Edit = (p: P) => <svg {...base(p.size ?? 20, p.stroke, p.width)}><path d="M4 20h4L19 9l-4-4L4 16z" /></svg>;
export const Money = (p: P) => <svg {...base(p.size ?? 20, p.stroke, p.width)}><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="3" /></svg>;
export const WhatsApp = (p: P) => (
  <svg {...base(p.size ?? 22, p.stroke, p.width)}>
    <path d="M3 21l1.7-5A8.5 8.5 0 1 1 8 19.3z" />
    <path d="M9 9.5c.5 2 2.5 4 4.5 4.5l1.2-1.2 2 1-.4 1.5c-3.5.3-7.8-4-7.5-7.5l1.5-.4 1 2z" />
  </svg>
);
export const Copy = (p: P) => <svg {...base(p.size ?? 20, p.stroke, p.width)}><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>;
export const Shield = (p: P) => <svg {...base(p.size ?? 20, p.stroke, p.width)}><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>;
export const Building = (p: P) => <svg {...base(p.size ?? 20, p.stroke, p.width)}><path d="M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4" /></svg>;
export const Sparkle = (p: P) => <svg {...base(p.size ?? 20, p.stroke, p.width)}><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" /></svg>;
export const Clock = (p: P) => <svg {...base(p.size ?? 20, p.stroke, p.width)}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>;
export const Box = (p: P) => <svg {...base(p.size ?? 20, p.stroke, p.width)}><path d="M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7M12 11v10" /></svg>;
