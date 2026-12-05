import type { CSSProperties } from 'react';
import type { Settings } from '../types';

type Brandish = Pick<Settings, 'companyName' | 'logo' | 'logoOnDark'>;

/**
 * The business's logo. A dark logo placed on the dark brand colour (or a white logo on a light
 * page) sits on a small contrasting card so it always stays visible. No logo: the business name.
 */
export default function BrandLogo({ s, height = 28, on = 'dark', maxWidth = 190, className, style }: { s: Brandish; height?: number; on?: 'dark' | 'light'; maxWidth?: number; className?: string; style?: CSSProperties }) {
  const name = s.companyName || 'Your business';
  if (!s.logo)
    return (
      <span className={'brand-name ' + (className ?? '')} style={{ fontSize: Math.max(15, height * 0.72), color: on === 'dark' ? '#fff' : 'var(--forest)', lineHeight: 1.1, ...style }}>
        {name}
      </span>
    );
  const chip = on === 'dark' ? !s.logoOnDark : !!s.logoOnDark;
  if (!chip) return <img className={className} src={s.logo} alt={name} style={{ height, width: 'auto', maxWidth, objectFit: 'contain', display: 'block', ...style }} />;
  return (
    <span className={'logo-chip' + (on === 'light' ? ' dark' : '') + ' ' + (className ?? '')} style={style}>
      <img src={s.logo} alt={name} style={{ height: height - 8, width: 'auto', maxWidth: maxWidth - 18, objectFit: 'contain' }} />
    </span>
  );
}
