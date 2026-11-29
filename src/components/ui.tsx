import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Back } from './Icons';
import { STATUS_STYLE, type Status } from '../lib/docs';

const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState('');
  const [key, setKey] = useState(0);
  const t = useRef<number>();
  const show = useCallback((m: string) => {
    setMsg(m);
    setKey((k) => k + 1);
    clearTimeout(t.current);
    t.current = window.setTimeout(() => setMsg(''), 3000);
  }, []);
  useEffect(() => () => clearTimeout(t.current), []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {msg && (
        <div className="toast" role="status" key={key}>
          <span className="leafdot" />
          <span>{msg}</span>
        </div>
      )}
    </ToastCtx.Provider>
  );
}

export function Chip({ status }: { status: Status }) {
  return <span className={'chip ' + STATUS_STYLE[status]}>{status}</span>;
}

export function TopBar({ title, right, back = -1 }: { title: ReactNode; right?: ReactNode; back?: string | number }) {
  const nav = useNavigate();
  return (
    <div className="topbar">
      <button type="button" className="btn ghost iconbtn" aria-label="Back" onClick={() => (typeof back === 'number' ? nav(back) : nav(back))}>
        <Back />
      </button>
      <h1 className="ellipsis">{title}</h1>
      {right}
    </div>
  );
}

export function Sheet({ open, onClose, children, label }: { open: boolean; onClose: () => void; children: ReactNode; label: string }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}>
        <div className="grabber" />
        {children}
      </div>
    </div>,
    document.body
  );
}

/** Renders children straight into <body>, so position: fixed is not trapped by page animations. */
export function Portal({ children }: { children: ReactNode }) {
  return createPortal(children, document.body);
}

export function Field({ label, children, id }: { label: string; children: ReactNode; id: string }) {
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {children}
    </div>
  );
}
