'use client';

import { DateInput } from '@/components/DateInput';
import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Camera, Check, Loader2, LocateFixed, MapPin, MessageSquarePlus, Plus, Send, Trash2, Undo2, X } from 'lucide-react';
import { useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';
import { cn } from '@/lib/cn';
import { TASK_AREAS } from '@/lib/tasks';
import { PRESENCE_OPTIONS } from './presence';

type U = { id: number; name: string };


function useRun() {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState('');
  async function run(key: string, path: string, init: { method?: string; body?: unknown; form?: FormData }, msg: string, after?: (d: any) => void) {
    setBusy(key);
    try { const d = await api(path, init); toast(msg); after?.(d); router.refresh(); return true; }
    catch (e) { toast((e as Error).message, 'error'); return false; }
    finally { setBusy(''); }
  }
  return { busy, run };
}

/** New task: the head team picks anyone; other staff can only add tasks for themselves. */
export function NewTask({ users, me, canAssign, link, compact, forUser }: { users: U[]; me: number; canAssign: boolean; /** Opens the form at once, for this person. */ forUser?: number; link?: { type: 'booking' | 'enquiry'; id: number; label: string }; compact?: boolean }) {
  const { busy, run } = useRun();
  const [open, setOpen] = useState(!!forUser);
  const form = useRef<HTMLFormElement>(null);
  if (!open) return <button type="button" className={compact ? btn.secondary : btn.primary} onClick={() => setOpen(true)}><Plus className="size-4" />{link ? 'Give a task for this' : 'New task'}</button>;
  return (
    <form ref={form} data-testid="new-task" className="grid gap-3 rounded-xl border border-forest-600/30 bg-forest-50/40 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const ok = await run('new', '/api/erp/tasks', { method: 'POST', body: { title: f.get('title'), details: f.get('details'), assigned_to: f.get('assigned_to') || me, priority: f.get('priority'), due_date: f.get('due_date'), area: f.get('area'), link_type: link?.type, link_id: link?.id } }, 'Task given');
        if (ok) { form.current?.reset(); setOpen(false); }
      }}>
      {link ? <p className="text-xs text-ink-500">About {link.label}</p> : null}
      <label className="text-sm font-medium text-ink-700">What needs to be done<input name="title" required minLength={3} maxLength={255} placeholder="e.g. Call the 12 guests who asked about Joler Gaan" className={`${inputCls} mt-1`} /></label>
      <label className="text-sm font-medium text-ink-700">Details (optional)<textarea name="details" rows={2} placeholder="How it should be done, links, phone numbers" className={`${inputCls} mt-1`} /></label>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-sm font-medium text-ink-700">Part of the office<AreaSelect className="mt-1" /></label>
        <label className="text-sm font-medium text-ink-700">Give to
          <select name="assigned_to" defaultValue={forUser || me} disabled={!canAssign} className={`${inputCls} mt-1`}>
            {users.map((u) => <option key={u.id} value={u.id}>{u.id === me ? `${u.name} (me)` : u.name}</option>)}
          </select>
        </label>
        <label className="text-sm font-medium text-ink-700">Priority
          <select name="priority" defaultValue="normal" className={`${inputCls} mt-1`}><option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select>
        </label>
        <label className="text-sm font-medium text-ink-700">Due date<span className="mt-1 block"><DateInput name="due_date" className={inputCls} /></span></label>
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" className={btn.secondary} onClick={() => setOpen(false)}>Cancel</button>
        <button className={btn.primary} disabled={busy === 'new'}>{busy === 'new' ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Give task</button>
      </div>
    </form>
  );
}

const AreaSelect = ({ value = '', className, onChange, disabled }: { value?: string; className?: string; onChange?: (v: string) => void; disabled?: boolean }) => (
  <select name="area" {...(onChange ? { value, onChange: (e: React.ChangeEvent<HTMLSelectElement>) => onChange(e.target.value) } : { defaultValue: value })} disabled={disabled} className={cn(inputCls, className)} data-testid="task-area">
    <option value="">Not set</option>{Object.entries(TASK_AREAS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
  </select>
);

const STATUS_BTNS: [string, string][] = [['todo', 'To do'], ['in_progress', 'Start working'], ['done', 'Mark done']];

/** The giver looks at handed-in work: fine, or back with a note about what to change. */
export function TaskReview({ id, name, said }: { id: number; name: string; said?: string | null }) {
  const { busy, run } = useRun();
  const [note, setNote] = useState('');
  const [back, setBack] = useState(false);
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4" data-testid="task-review">
      <p className="font-semibold text-ink-900">{name} handed this in. Is it right?</p>
      {said ? <p className="mt-1 whitespace-pre-line text-ink-700">{said}</p> : null}
      {back ? (
        <form className="mt-3 grid gap-2" onSubmit={(e) => { e.preventDefault(); void run('back', `/api/erp/tasks/${id}`, { method: 'PATCH', body: { action: 'send_back', note } }, `Sent back to ${name} with your note`); }}>
          <label className="text-sm font-medium text-ink-700">What is wrong, and how should it be done?<textarea rows={3} autoFocus required minLength={3} value={note} onChange={(e) => setNote(e.target.value)} className={`${inputCls} mt-1`} data-testid="fix-note" /></label>
          <div className="flex gap-2"><button className={btn.primary} disabled={!!busy || note.trim().length < 3} data-testid="send-back">{busy === 'back' ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Send back</button><button type="button" className={btn.secondary} onClick={() => setBack(false)}>Cancel</button></div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" className={btn.primary} disabled={!!busy} data-testid="approve" onClick={() => run('ok', `/api/erp/tasks/${id}`, { method: 'PATCH', body: { status: 'done' } }, 'Approved. The task is done.')}>{busy === 'ok' ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}Yes, approve</button>
          <button type="button" className={btn.secondary} disabled={!!busy} onClick={() => setBack(true)} data-testid="needs-changes"><Undo2 className="size-4" />Needs changes</button>
        </div>
      )}
    </div>
  );
}

/** A note from the giver to the person doing the work, at any time. */
export function TaskNote({ id, to }: { id: number; to: string }) {
  const { busy, run } = useRun();
  const [v, setV] = useState('');
  return (
    <form className="grid gap-2" data-testid="task-feedback" onSubmit={async (e) => { e.preventDefault(); if (await run('n', `/api/erp/tasks/${id}/comments`, { method: 'POST', body: { body: v } }, `Sent to ${to}`)) setV(''); }}>
      <textarea rows={2} value={v} onChange={(e) => setV(e.target.value)} placeholder={`Write a note to ${to}, e.g. do it this way`} aria-label={`Note to ${to}`} className={inputCls} />
      <div><button className={btn.primary} disabled={!!busy || !v.trim()}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Send note</button></div>
    </form>
  );
}

export function TaskStatus({ id, status, canChange, handIn }: { id: number; status: string; canChange: boolean; /** Given by somebody else: finished work is handed in below, not marked done here. */ handIn?: boolean }) {
  const { busy, run } = useRun();
  if (!canChange) return null;
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Task status">
      {STATUS_BTNS.filter(([v]) => !handIn || v !== 'done').map(([v, l]) => (
        <button key={v} type="button" aria-pressed={status === v} disabled={!!busy || status === v}
          onClick={() => run(v, `/api/erp/tasks/${id}`, { method: 'PATCH', body: { status: v } }, v === 'done' ? 'Task done' : v === 'in_progress' ? 'Started. Your status now shows this task.' : 'Moved back to to-do')}
          className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition', status === v ? 'border-forest-800 bg-forest-800 text-white' : 'border-ink-100 bg-white text-ink-700 hover:border-forest-600')}>
          {busy === v ? <Loader2 className="size-3.5 animate-spin" /> : status === v ? <Check className="size-3.5" /> : null}{l}
        </button>
      ))}
    </div>
  );
}

export function TaskEditor({ id, users, value, canAssign, me }: { id: number; users: U[]; value: { assigned_to: number | null; priority: string; due_date: string | null; status: string; area: string | null }; canAssign: boolean; me: number }) {
  const { busy, run } = useRun();
  const router = useRouter();
  const patch = (body: Record<string, unknown>, msg: string) => run('edit', `/api/erp/tasks/${id}`, { method: 'PATCH', body }, msg);
  return (
    <div className="grid gap-3">
      <label className="text-sm font-medium text-ink-700">Assigned to
        <select value={value.assigned_to ?? ''} disabled={!!busy || !canAssign} onChange={(e) => patch({ assigned_to: e.target.value }, 'Reassigned')} className={`${inputCls} mt-1`}>
          {users.map((u) => <option key={u.id} value={u.id}>{u.id === me ? `${u.name} (me)` : u.name}</option>)}
        </select>
      </label>
      <label className="text-sm font-medium text-ink-700">Part of the office<AreaSelect className="mt-1" value={value.area || ''} disabled={!!busy} onChange={(v) => patch({ area: v }, 'Saved')} /></label>
      <label className="text-sm font-medium text-ink-700">Priority
        <select value={value.priority} disabled={!!busy} onChange={(e) => patch({ priority: e.target.value }, 'Priority saved')} className={`${inputCls} mt-1`}>
          <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
        </select>
      </label>
      <label className="text-sm font-medium text-ink-700">Due date
        <span className="mt-1 block"><DateInput value={value.due_date || ''} disabled={!!busy} onChange={(v) => { patch({ due_date: v || null }, 'Due date saved'); }} className={inputCls} /></span>
      </label>
      <div className="flex flex-wrap gap-2 pt-1">
        {value.status !== 'cancelled' ? <button type="button" className={btn.secondary} disabled={!!busy} onClick={() => patch({ status: 'cancelled' }, 'Task cancelled')}><X className="size-4" />Cancel task</button> : null}
        <button type="button" className={btn.danger} disabled={!!busy} onClick={async () => { if (confirm('Delete this task and its notes?') && (await run('del', `/api/erp/tasks/${id}`, { method: 'DELETE' }, 'Task deleted'))) router.push('/erp/tasks'); }}><Trash2 className="size-4" />Delete</button>
      </div>
    </div>
  );
}

/** Progress update on a task: how far it is and what happened. Can be given as often as needed; every update is kept. */
export function TaskUpdate({ id, progress, compact, handIn }: { id: number; progress: number; compact?: boolean; handIn?: boolean }) {
  const { busy, run } = useRun();
  const [open, setOpen] = useState(!compact);
  const [v, setV] = useState('');
  const [pct, setPct] = useState(progress);
  if (!open) return <button type="button" className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest-800 underline-offset-2 hover:underline" onClick={() => { setPct(progress); setOpen(true); }} data-testid="give-update"><MessageSquarePlus className="size-4" />Give update</button>;
  const send = async (done: boolean) => {
    if (await run(done ? 'd' : 'c', `/api/erp/tasks/${id}/comments`, { method: 'POST', body: { body: v, progress: done ? 100 : pct, done } }, done ? (handIn ? 'Handed in. You hear back when it is checked.' : 'Task done') : 'Update saved')) { setV(''); if (compact) setOpen(false); }
  };
  return (
    <form className={cn('grid gap-3', compact && 'rounded-lg bg-sand-100/70 p-3')} data-testid="task-update" onSubmit={(e) => { e.preventDefault(); void send(false); }}>
      <div>
        <label htmlFor={`pct-${id}`} className="flex justify-between text-sm font-medium text-ink-700"><span>How far is it</span><b className="tabular-nums text-forest-900">{pct}%</b></label>
        <input id={`pct-${id}`} type="range" min={0} max={100} step={10} value={pct} onChange={(e) => setPct(Number(e.target.value))} className="mt-1 w-full accent-forest-700" />
      </div>
      <textarea id={compact ? `task-note-${id}` : 'task-note'} rows={2} value={v} onChange={(e) => setV(e.target.value)} placeholder={handIn ? 'What you did, with a link or number if there is one' : 'What happened, e.g. guest paid the advance, waiting for the hotel to reply'} className={inputCls} aria-label="Progress note" />
      <div className="flex flex-wrap gap-2">
        <button className={btn.primary} disabled={!!busy || (!v.trim() && pct === progress)}>{busy === 'c' ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}Save update</button>
        <button type="button" className={btn.secondary} disabled={!!busy || (handIn && v.trim().length < 3)} title={handIn && v.trim().length < 3 ? 'Write what you did first' : undefined} onClick={() => send(true)} data-testid="task-finish">{busy === 'd' ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}{handIn ? 'Hand in finished work' : 'Finished'}</button>
        {compact ? <button type="button" className={btn.ghost} onClick={() => setOpen(false)} aria-label="Close"><X className="size-4" /></button> : null}
      </div>
    </form>
  );
}

/** "Where am I / what am I doing" for the team board. GPS is attached only when the person ticks the box. */
export function StatusUpdater({ last, tasks }: { last?: { presence: string; location: string | null; note: string | null } | null; tasks: { id: number; title: string }[] }) {
  const { busy, run } = useRun();
  const { toast } = useAdmin();
  const [presence, setPresence] = useState(last?.presence || 'office');
  const [location, setLocation] = useState(last?.location || '');
  const [note, setNote] = useState('');
  const [task, setTask] = useState('');
  const [gps, setGps] = useState(false);
  const [locating, setLocating] = useState(false);

  async function coords(): Promise<{ lat: number; lng: number } | null> {
    if (!gps) return null;
    if (!navigator.geolocation) { toast('This browser cannot share location', 'error'); return null; }
    setLocating(true);
    return new Promise((resolve) => navigator.geolocation.getCurrentPosition(
      (p) => { setLocating(false); resolve({ lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)) }); },
      () => { setLocating(false); toast('Location was not shared. Saved without it.', 'error'); resolve(null); },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 },
    ));
  }

  return (
    <form data-testid="status-updater" className="grid gap-3" onSubmit={async (e) => {
      e.preventDefault();
      const c = await coords();
      const ok = await run('s', '/api/erp/team/status', { method: 'POST', body: { presence, location, note, task_id: task || undefined, lat: c?.lat, lng: c?.lng } }, 'Status updated. The team board shows it now.');
      if (ok) { setNote(''); setTask(''); }
    }}>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Where are you">
        {PRESENCE_OPTIONS.map((p) => (
          <label key={p.v} className={cn('cursor-pointer rounded-full border px-3 py-1.5 text-sm font-semibold transition', presence === p.v ? 'border-forest-800 bg-forest-800 text-white' : 'border-ink-100 bg-white text-ink-700 hover:border-forest-600')}>
            <input type="radio" name="presence" value={p.v} checked={presence === p.v} onChange={() => setPresence(p.v)} className="sr-only" />{p.l}
          </label>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm font-medium text-ink-700">Where (place)
          <span className="relative mt-1 block"><MapPin className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-ink-500" /><input id="st-location" value={location} onChange={(e) => setLocation(e.target.value)} maxLength={160} placeholder="Motijheel office, Sadarghat, Sajek…" className={`${inputCls} pl-8`} /></span>
        </label>
        <label className="text-sm font-medium text-ink-700">Working on a task
          <select value={task} onChange={(e) => setTask(e.target.value)} className={`${inputCls} mt-1`}>
            <option value="">No specific task</option>
            {tasks.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </label>
      </div>
      <label className="text-sm font-medium text-ink-700">What are you doing now
        <input id="st-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} placeholder="e.g. Meeting the ship owner about the 20 Jan group" className={`${inputCls} mt-1`} />
      </label>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className="flex items-center gap-2 text-sm text-ink-700"><input type="checkbox" checked={gps} onChange={(e) => setGps(e.target.checked)} className="size-4 accent-forest-700" /><LocateFixed className="size-4 text-forest-700" />Attach my current GPS location (only the owner and admins see it)</label>
        <button className={btn.primary} disabled={busy === 's' || locating}>{busy === 's' || locating ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}{locating ? 'Getting location…' : 'Update my status'}</button>
      </div>
    </form>
  );
}

export function ProfileForm({ value }: { value: { job_title: string | null; phone: string | null; avatar: string | null; name: string } }) {
  const { busy, run } = useRun();
  const [avatar, setAvatar] = useState(value.avatar);
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="grid gap-5 sm:grid-cols-[auto_1fr]">
      <div className="flex flex-col items-center gap-2">
        <Avatar src={avatar} name={value.name} size="lg" />
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" data-testid="avatar-file" onChange={async (e) => {
          const f = e.target.files?.[0]; e.target.value = '';
          if (!f) return;
          const fd = new FormData(); fd.append('file', f);
          await run('a', '/api/erp/account/avatar', { method: 'POST', form: fd }, 'Photo updated', (d) => setAvatar(d.avatar));
        }} />
        <button type="button" className={btn.secondary} disabled={busy === 'a'} onClick={() => file.current?.click()}>{busy === 'a' ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}Change photo</button>
      </div>
      <form className="grid content-start gap-3" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); run('p', '/api/erp/account/profile', { method: 'PATCH', body: { job_title: f.get('job_title'), phone: f.get('phone') } }, 'Profile saved'); }}>
        <label className="text-sm font-medium text-ink-700">Designation<input name="job_title" defaultValue={value.job_title || ''} maxLength={80} placeholder="e.g. Reservations executive" className={`${inputCls} mt-1`} /></label>
        <label className="text-sm font-medium text-ink-700">Mobile<input name="phone" defaultValue={value.phone || ''} maxLength={30} inputMode="tel" className={`${inputCls} mt-1`} /></label>
        <div><button className={btn.primary} disabled={busy === 'p'}>{busy === 'p' ? <Loader2 className="size-4 animate-spin" /> : null}Save profile</button></div>
      </form>
    </div>
  );
}

export function Avatar({ src, name, size = 'md' }: { src?: string | null; name: string; size?: 'sm' | 'md' | 'lg' }) {
  const cls = size === 'lg' ? 'size-24 text-2xl' : size === 'sm' ? 'size-8 text-xs' : 'size-12 text-base';
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  const [broken, setBroken] = useState<string | null>(null);
  // A photo whose file is missing (for example lost in an old redeploy) falls back to the initials.
  return src && broken !== src
    ? <img src={src} alt="" onError={() => setBroken(src)} className={cn('shrink-0 rounded-full object-cover ring-2 ring-white', cls)} />
    : <span aria-hidden className={cn('grid shrink-0 place-items-center rounded-full bg-forest-100 font-bold text-forest-800 ring-2 ring-white', cls)}>{initials || '?'}</span>;
}
