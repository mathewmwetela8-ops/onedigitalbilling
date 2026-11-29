import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import type { Client, Doc, Settings } from '../types';
import { DEFAULT_SETTINGS } from '../db';
import DocPaper from '../components/DocPaper';
import { buildPdf } from '../lib/pdf';
import { download, fileFor } from '../lib/share';
import { Download, WhatsApp } from '../components/Icons';
import { waNumber } from '../lib/format';

type Data = { doc: Doc; client: Client | null; settings: Settings | null; paid: number };

export default function PublicDoc() {
  const { token } = useParams();
  const [data, setData] = useState<Data | null | 'missing'>(null);
  useEffect(() => {
    if (!supabase || !token) return setData('missing');
    supabase.rpc('get_public_doc', { p_token: token }).then(({ data: d, error }) => setData(error || !d ? 'missing' : (d as Data)));
  }, [token]);

  if (data === null) return <div className="page" />;
  if (data === 'missing')
    return (
      <div className="page empty">
        <img src="/logo-green.png" alt="One Digital" style={{ height: 32 }} />
        <p style={{ marginTop: 20 }}>This link is not valid any more. Please ask One Digital for a new one.</p>
      </div>
    );
  const s = { ...DEFAULT_SETTINGS, ...(data.settings ?? {}) };
  const client = data.client ?? undefined;
  const paid = Number(data.paid) || 0;
  return (
    <div className="page screen">
      <DocPaper doc={data.doc} client={client} settings={s} paid={paid} />
      <div className="stack" style={{ marginTop: 18 }}>
        <button type="button" className="btn gloss block" onClick={async () => download(fileFor(data.doc, await buildPdf(data.doc, client, s, paid)))}>
          <Download /> Download PDF
        </button>
        <a className="btn wa block" href={`https://wa.me/${waNumber(s.phone)}?text=${encodeURIComponent(`Hello ${s.companyName}, about ${data.doc.number}: `)}`} target="_blank" rel="noopener">
          <WhatsApp /> Ask a question on WhatsApp
        </a>
      </div>
    </div>
  );
}
