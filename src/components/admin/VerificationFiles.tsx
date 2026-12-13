'use client';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ExternalLink, FileCheck2, Loader2, Trash2, Upload } from 'lucide-react';
import { useAdmin } from './AdminProvider';
import { btn } from './ui';

export function VerificationFiles({ origin, files }: { origin: string; files: { name: string; added_at: string }[] }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function upload(file: File) {
    if (file.size > 4000) { toast('That file is too large to be a verification file.', 'error'); return; }
    setBusy(true);
    try {
      const content = await file.text();
      await api('/api/erp/seo', { method: 'POST', body: { name: file.name, content } });
      toast(`${file.name} uploaded. Now click Verify in Search Console.`);
      router.refresh();
    } catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  }

  return (
    <div>
      <p className="text-sm text-ink-500">Upload the exact file Google gave you (for example <code className="rounded bg-sand-100 px-1">google1a2b3c4d5e6f.html</code>). It will open at the root of the site. Bing (BingSiteAuth.xml), Yandex and Pinterest files work too.</p>
      <input ref={input} type="file" accept=".html,.htm,.xml,text/html,text/xml" className="sr-only" id="vf-input" data-testid="vf-input" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
      <label htmlFor="vf-input" className={`${btn.primary} mt-3 cursor-pointer`} aria-disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}Upload verification file</label>
      {files.length ? (
        <ul className="mt-4 divide-y divide-ink-100 rounded-lg border border-ink-100">
          {files.map((f) => (
            <li key={f.name} className="flex items-center gap-2 px-3 py-2 text-sm">
              <FileCheck2 className="size-4 shrink-0 text-forest-700" />
              <a href={`/${f.name}`} target="_blank" rel="noreferrer" className="min-w-0 flex-1 truncate font-mono text-forest-700 hover:underline" title={`${origin}/${f.name}`}>{f.name}<ExternalLink className="ml-1 inline size-3" /></a>
              <button type="button" className={btn.ghost} aria-label={`Delete ${f.name}`} onClick={async () => {
                if (!confirm(`Delete ${f.name}? Search Console will lose verification if this was the only method.`)) return;
                try { await api(`/api/erp/seo?name=${encodeURIComponent(f.name)}`, { method: 'DELETE' }); toast('Deleted.'); router.refresh(); }
                catch (e) { toast((e as Error).message, 'error'); }
              }}><Trash2 className="size-4" /></button>
            </li>
          ))}
        </ul>
      ) : <p className="mt-4 text-sm text-ink-500">No files uploaded yet.</p>}
    </div>
  );
}
