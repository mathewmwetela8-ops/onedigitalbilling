import { useState } from 'react';
import type { Settings } from '../types';
import { PRESETS, paletteOf, readLogo, safeDark } from '../lib/theme';
import BrandLogo from './BrandLogo';
import { Field, useToast } from './ui';
import { InvoiceIcon, QuoteIcon } from './Icons';

type Props = { s: Settings; onChange: (s: Settings) => void };

export function LogoPicker({ s, onChange }: Props) {
  const toast = useToast();
  const [over, setOver] = useState(false);
  const take = async (f?: File) => {
    if (!f) return;
    if (!/^image\//.test(f.type)) return toast('Choose a picture file (PNG, JPG or SVG)');
    if (f.size > 8 * 1024 * 1024) return toast('That picture is too big. Use one under 8 MB.');
    try {
      const info = await readLogo(f);
      onChange({ ...s, logo: info.logo, logoRatio: info.logoRatio, logoOnDark: info.logoOnDark, brandDark: info.dark, brandAccent: info.accent });
      toast('Logo added. Colours matched to it.');
    } catch {
      toast('Could not read that picture. Try a PNG or JPG.');
    }
  };
  return (
    <div className="stack">
      <label
        className={'dropzone' + (over ? ' over' : '')}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files?.[0]);
        }}
      >
        {s.logo ? (
          <span className="pop" style={{ background: s.logoOnDark ? 'var(--forest)' : '#fff', padding: 12, borderRadius: 14, boxShadow: '0 0 0 1.5px #dce8e2 inset' }}>
            <img src={s.logo} alt="Logo" style={{ height: 56, maxWidth: 240, objectFit: 'contain', display: 'block' }} />
          </span>
        ) : (
          <span className="pop" style={{ width: 64, height: 64, borderRadius: 18, background: 'var(--mint)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30 }} aria-hidden="true">
            +
          </span>
        )}
        <strong>{s.logo ? 'Change logo' : 'Add the business logo'}</strong>
        <span className="sub">Tap to choose, or drop a picture here. PNG with a clear background looks best.</span>
        <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => take(e.target.files?.[0])} />
      </label>
      {s.logo && (
        <div className="grid2">
          <label className="row card" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={!!s.logoOnDark} onChange={(e) => onChange({ ...s, logoOnDark: e.target.checked })} style={{ width: 20, height: 20, accentColor: 'var(--forest)' }} />
            <span className="sub" style={{ margin: 0 }}>Logo is light (white). Show it straight on the dark colour.</span>
          </label>
          <button type="button" className="btn danger" onClick={() => onChange({ ...s, logo: undefined, logoRatio: undefined })}>Remove logo</button>
        </div>
      )}
    </div>
  );
}

export function ColourPicker({ s, onChange, logoColours }: Props & { logoColours?: { dark: string; accent: string } | null }) {
  const p = paletteOf(s);
  const set = (dark: string, accent: string) => onChange({ ...s, brandDark: dark, brandAccent: accent });
  return (
    <div className="stack">
      <div className="mini-preview">
        <div className="top">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <BrandLogo s={s} height={28} />
            <span className="badge"><span className="dot pulse" /> Online</span>
          </div>
          <p style={{ fontSize: 20, fontWeight: 800, marginTop: 14 }}>
            Quotes and invoices,
            <br />
            <span style={{ color: 'var(--leaf)' }}>done in seconds.</span>
          </p>
        </div>
        <div className="bottom">
          <span className="btn leaf"><QuoteIcon size={18} /> New quote</span>
          <span className="btn gloss"><InvoiceIcon size={18} /> New invoice</span>
        </div>
      </div>
      {logoColours && (
        <button type="button" className="btn ghost" onClick={() => set(logoColours.dark, logoColours.accent)}>Use the colours from the logo</button>
      )}
      <div className="grid2">
        <Field id="c-dark" label="Main colour">
          <span className="colorfield">
            <input id="c-dark" type="color" value={p.dark} onChange={(e) => set(safeDark(e.target.value), p.accent)} />
            <span className="sub">{p.dark}</span>
          </span>
        </Field>
        <Field id="c-acc" label="Highlight colour">
          <span className="colorfield">
            <input id="c-acc" type="color" value={p.accent} onChange={(e) => set(p.dark, e.target.value)} />
            <span className="sub">{p.accent}</span>
          </span>
        </Field>
      </div>
      <p className="sub">Or pick a ready-made pair:</p>
      <div className="swatches">
        {PRESETS.map((x) => (
          <button
            type="button"
            key={x.dark + x.accent}
            className={'swatch' + (p.dark === x.dark && p.accent === x.accent ? ' on' : '')}
            style={{ background: x.dark }}
            aria-label={`Colours ${x.dark} and ${x.accent}`}
            onClick={() => set(x.dark, x.accent)}
          >
            <i style={{ background: x.accent }} />
          </button>
        ))}
      </div>
    </div>
  );
}
