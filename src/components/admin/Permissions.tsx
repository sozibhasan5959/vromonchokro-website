'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Check, Loader2, ShieldCheck, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { roleSections, SECTION_GROUPS, SECTIONS, sectionLabel } from '@/lib/sections';
import { useAdmin } from './AdminProvider';
import { btn } from './ui';

function Tick({ on, label, hint, onChange, testid }: { on: boolean; label: string; hint?: string; onChange: (v: boolean) => void; testid?: string }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-2.5 rounded-lg border px-3 py-2 text-sm transition', on ? 'border-forest-600 bg-forest-50' : 'border-ink-100 bg-white hover:border-forest-600/50')}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} data-testid={testid} className="peer sr-only" />
      <span aria-hidden className={cn('mt-0.5 grid size-4 shrink-0 place-items-center rounded border peer-focus-visible:ring-2 peer-focus-visible:ring-forest-600/40', on ? 'border-forest-800 bg-forest-800 text-white' : 'border-ink-300')}>{on ? <Check className="size-3" strokeWidth={3} /> : null}</span>
      <span><span className="font-semibold text-ink-900">{label}</span>{hint ? <span className="block text-xs text-ink-500">{hint}</span> : null}</span>
    </label>
  );
}

function Groups({ value, set, id }: { value: string[]; set: (v: string[]) => void; id: string }) {
  return (
    <div className="space-y-4">
      {SECTION_GROUPS.map((g) => {
        const items = SECTIONS.filter((s) => s.group === g);
        const all = items.every((s) => value.includes(s.key));
        return (
          <fieldset key={g}>
            <legend className="mb-1.5 flex w-full items-center justify-between text-xs font-semibold text-ink-500"><span>{g}</span>
              <button type="button" className="font-semibold text-forest-800 hover:underline" onClick={() => set(all ? value.filter((k) => !items.some((s) => s.key === k)) : [...new Set([...value, ...items.map((s) => s.key)])])}>{all ? 'None' : 'All'}</button>
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {items.map((s) => <Tick key={s.key} testid={`${id}-${s.key}`} on={value.includes(s.key)} label={s.label} hint={s.hint} onChange={(v) => set(v ? [...value, s.key] : value.filter((k) => k !== s.key))} />)}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

/** Super admin: pick exactly which sections this person sees, and which ones they may open for others. */
export function PermissionButton({ u }: { u: { id: number; name: string; role: string; sections: string[] | null; grants: string[] } }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [custom, setCustom] = useState(u.sections !== null);
  const [sections, setSections] = useState<string[]>(u.sections ?? []);
  const [share, setShare] = useState(u.grants.length > 0);
  const [grants, setGrants] = useState<string[]>(u.grants);
  function start() {
    setCustom(u.sections !== null); setSections(u.sections ?? []); setShare(u.grants.length > 0); setGrants(u.grants); setOpen(true);
  }
  async function save() {
    setBusy(true);
    try {
      await api(`/api/erp/users/${u.id}`, { method: 'PATCH', body: { sections: custom ? sections : null, grants: share ? grants : null } });
      toast(`Permissions saved for ${u.name}`); setOpen(false); router.refresh();
    } catch (e) { toast((e as Error).message, 'error'); }
    finally { setBusy(false); }
  }
  const radio = (on: boolean) => cn('flex-1 rounded-lg border px-4 py-3 text-left text-sm transition', on ? 'border-forest-800 bg-forest-50 ring-1 ring-forest-800' : 'border-ink-100 hover:border-forest-600');
  return (
    <>
      <button type="button" className={btn.secondary} onClick={start} data-testid={`permissions-${u.id}`}><ShieldCheck className="size-4" />Permissions</button>
      {open ? (
        <div className="fixed inset-0 z-[70] grid place-items-end bg-black/50 sm:place-items-center sm:p-6" role="dialog" aria-modal="true" aria-label={`Permissions for ${u.name}`} onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}>
          <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-2xl bg-white sm:rounded-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-ink-100 px-5 py-4">
              <div><h2 className="text-lg font-bold text-forest-950">{u.name}</h2><p className="text-sm text-ink-500">What this person can open in the ERP. Everything else stays hidden.</p></div>
              <button type="button" autoFocus aria-label="Close" className={btn.ghost} onClick={() => setOpen(false)}><X className="size-5" /></button>
            </div>
            <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5">
              <div className="flex flex-col gap-3 sm:flex-row" role="radiogroup" aria-label="How to choose">
                <button type="button" role="radio" aria-checked={!custom} className={radio(!custom)} onClick={() => setCustom(false)}><span className="block font-semibold">Usual for the role</span><span className="text-xs text-ink-500">{roleSections(u.role).length} sections for {u.role.replace('_', ' ')}</span></button>
                <button type="button" role="radio" aria-checked={custom} className={radio(custom)} data-testid="pick-sections" onClick={() => setCustom(true)}><span className="block font-semibold">Only the sections I pick</span><span className="text-xs text-ink-500">One section, or as many as you like</span></button>
              </div>
              {custom ? (
                <div>
                  <button type="button" className="mb-3 text-xs font-semibold text-forest-800 underline" onClick={() => setSections(roleSections(u.role))}>Start from the usual ones for {u.role.replace('_', ' ')}</button>
                  <Groups id="sec" value={sections} set={setSections} />
                  <p className="mt-3 text-xs text-ink-500">Dashboard, own tasks, own attendance and own account are always there. PINs, passwords, staff accounts and backups are always yours only.</p>
                </div>
              ) : null}
              <div className="border-t border-ink-100 pt-5">
                <Tick on={share} testid="share-on" label="May open sections for other staff" hint="Off for almost everyone. They only see the sections you tick here, never PINs or roles." onChange={setShare} />
                {share ? <div className="mt-4"><Groups id="grant" value={grants} set={setGrants} /></div> : null}
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-ink-100 px-5 py-4">
              <button type="button" className={btn.secondary} onClick={() => setOpen(false)}>Cancel</button>
              <button type="button" className={btn.primary} disabled={busy} onClick={save} data-testid="save-permissions">{busy ? <Loader2 className="size-4 animate-spin" /> : null}Save permissions</button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

/** Short line under a name on the staff page. */
export function SectionSummary({ role, sections, grants }: { role: string; sections: string[] | null; grants: string[] }) {
  if (role === 'super_admin') return <p className="text-xs text-ink-500">Everything</p>;
  const names = (sections ?? []).map(sectionLabel);
  return (
    <p className="max-w-md text-xs text-ink-500">
      {sections === null ? 'Usual for the role' : names.length ? `Only: ${names.slice(0, 4).join(', ')}${names.length > 4 ? ` +${names.length - 4} more` : ''}` : 'No sections (own tasks and attendance only)'}
      {grants.length ? ` · can open ${grants.length} section${grants.length > 1 ? 's' : ''} for others` : ''}
    </p>
  );
}

export function AccessToggles({ person, sections, open }: { person: { id: number; name: string; title: string }; sections: { key: string; label: string; hint?: string }[]; open: string[] }) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [now, setNow] = useState(open);
  async function flip(key: string, on: boolean) {
    const before = now;
    setNow(on ? [...now, key] : now.filter((k) => k !== key));
    try { await api(`/api/erp/access/${person.id}`, { method: 'PATCH', body: { section: key, on } }); toast(on ? 'Opened' : 'Closed'); router.refresh(); }
    catch (e) { setNow(before); toast((e as Error).message, 'error'); }
  }
  return (
    <section className="rounded-xl border border-ink-100 bg-white p-5" data-testid={`access-${person.id}`}>
      <h2 className="font-semibold text-forest-950">{person.name}</h2><p className="mb-3 text-xs capitalize text-ink-500">{person.title}</p>
      <div className="space-y-2">{sections.map((s) => <Tick key={s.key} testid={`open-${s.key}`} on={now.includes(s.key)} label={s.label} hint={s.hint} onChange={(v) => flip(s.key, v)} />)}</div>
    </section>
  );
}
