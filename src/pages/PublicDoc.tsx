import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import type { Client, Doc, Settings } from '../types';
import { defaultsFor } from '../db';
import { applyTheme } from '../lib/theme';
import BrandLogo from '../components/BrandLogo';
import DocPaper from '../components/DocPaper';
import { buildPdf } from '../lib/pdf';
import { fileFor, savePdf } from '../lib/share';
import { Download, WhatsApp } from '../components/Icons';
import { waNumber } from '../lib/format';

type Data = { tenant?: string; doc: Doc; client: Client | null; settings: Settings | null; paid: number };

export default function PublicDoc() {
  const { token } = useParams();
  const [data, setData] = useState<Data | null | 'missing'>(null);
  useEffect(() => {
    if (!supabase || !token) return setData('missing');
    supabase.rpc('get_public_doc', { p_token: token }).then(({ data: d, error }) => setData(error || !d ? 'missing' : (d as Data)));
  }, [token]);

  const s = data && data !== 'missing' ? { ...defaultsFor(data.tenant), ...(data.settings ?? {}) } : null;
  useEffect(() => {
    if (s) {
      applyTheme(s);
      document.title = `${data !== null && data !== 'missing' ? data.doc.number + ' · ' : ''}${s.companyName}`;
    }
  }, [s?.brandDark, s?.brandAccent, s?.companyName]); // eslint-disable-line react-hooks/exhaustive-deps

  if (data === null) return <div className="page" />;
  if (data === 'missing' || !s)
    return (
      <div className="page empty">
        <p style={{ marginTop: 20 }}>This link is not valid any more. Please ask the sender for a new one.</p>
      </div>
    );
  const client = data.client ?? undefined;
  const paid = Number(data.paid) || 0;
  return (
    <div className="page screen">
      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
        <BrandLogo s={s} on="light" height={34} />
      </div>
      <DocPaper doc={data.doc} client={client} settings={s} paid={paid} />
      <div className="stack" style={{ marginTop: 18 }}>
        <button type="button" className="btn gloss block" onClick={async () => savePdf(fileFor(data.doc, await buildPdf(data.doc, client, s, paid), client))}>
          <Download /> Download PDF
        </button>
        <a className="btn wa block" href={`https://wa.me/${waNumber(s.phone)}?text=${encodeURIComponent(`Hello ${s.companyName}, about ${data.doc.number}: `)}`} target="_blank" rel="noopener">
          <WhatsApp /> Ask a question on WhatsApp
        </a>
      </div>
    </div>
  );
}
