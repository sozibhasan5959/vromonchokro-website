'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Ban, Check, GraduationCap, Loader2, Pencil, Plus, RotateCcw, Send, Trash2, Undo2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

function useCall(path: string) {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState('');
  async function run(body: Record<string, unknown>, msg: string, tag = String(body.action)) {
    setBusy(tag);
    try { const r = await api(path, { method: 'POST', body }); if (msg) toast(msg); router.refresh(); return r; }
    catch (e) { toast((e as Error).message, 'error'); return null; }
    finally { setBusy(''); }
  }
  return { busy, run };
}

/** Handled / reopen, block the guest, clear strikes. */
export function ChatActions({ id, needsHuman, hasPhone }: { id: number; needsHuman: boolean; hasPhone: boolean }) {
  const { busy, run } = useCall('/api/erp/assistant/chats');
  const [kind, setKind] = useState<'ip' | 'phone' | 'chat'>('ip');
  const [hours, setHours] = useState('24');
  const [reason, setReason] = useState('');
  return (
    <div className="space-y-4">
      {needsHuman
        ? <button type="button" className={btn.primary} disabled={!!busy} data-testid="chat-handled" onClick={() => run({ action: 'handled', id }, 'Marked as handled')}><Check className="size-4" />Mark as handled</button>
        : <button type="button" className={btn.secondary} disabled={!!busy} onClick={() => run({ action: 'reopen', id }, 'Back in the list for a person')}><Undo2 className="size-4" />Needs a person again</button>}
      <form className="grid gap-2 rounded-lg border border-ink-100 p-3" data-testid="chat-block" onSubmit={(e) => { e.preventDefault(); void run({ action: 'block', id, kind, hours: Number(hours), reason }, 'Blocked'); }}>
        <p className="text-sm font-semibold">Block this guest</p>
        <label className="text-xs text-ink-500">What to block
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={`${inputCls} mt-1`} data-testid="block-kind">
            <option value="ip">Their internet connection (all chats from it)</option>
            {hasPhone ? <option value="phone">Their phone number</option> : null}
            <option value="chat">Only this chat</option>
          </select>
        </label>
        <label className="text-xs text-ink-500">For how long
          <select value={hours} onChange={(e) => setHours(e.target.value)} className={`${inputCls} mt-1`}>
            <option value="24">24 hours</option><option value="168">7 days</option><option value="720">30 days</option><option value="0">Until unblocked</option>
          </select>
        </label>
        <label className="text-xs text-ink-500">Reason (for the team)<input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={250} className={`${inputCls} mt-1`} placeholder="e.g. Fake bookings, abusive" /></label>
        <div><button className={cn(btn.secondary, 'text-ember-700')} disabled={!!busy}><Ban className="size-4" />Block</button></div>
      </form>
      <button type="button" className={btn.ghost} disabled={!!busy} onClick={() => run({ action: 'clear-strikes', id }, 'Strikes cleared')}><RotateCcw className="size-4" />Clear strikes</button>
    </div>
  );
}

export function UnblockButton({ id }: { id: number }) {
  const { busy, run } = useCall('/api/erp/assistant/chats');
  return <button type="button" className={btn.ghost} disabled={!!busy} onClick={() => run({ action: 'unblock', block_id: id }, 'Unblocked')} data-testid={`unblock-${id}`}><Undo2 className="size-4" />Unblock</button>;
}

/** "Teach a better answer": turns one AI answer into a model answer the assistant follows next time. */
export function TeachButton({ chatId, question, answer }: { chatId: number; question: string; answer: string }) {
  const { busy, run } = useCall('/api/erp/assistant');
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState(question);
  const [a, setA] = useState(answer);
  if (!open) return <button type="button" className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-forest-800 hover:underline" onClick={() => setOpen(true)} data-testid="teach"><GraduationCap className="size-3.5" />Teach a better answer</button>;
  return (
    <form className="mt-2 grid gap-2 rounded-lg border border-forest-600/40 bg-forest-50/40 p-3" onSubmit={async (e) => { e.preventDefault(); if (await run({ action: 'example.save', question: q, answer: a, from_chat_id: chatId }, 'Saved. The assistant uses this answer from now on.')) setOpen(false); }}>
      <label className="text-xs font-semibold text-ink-700">When a guest asks<input value={q} onChange={(e) => setQ(e.target.value)} maxLength={600} className={`${inputCls} mt-1`} /></label>
      <label className="text-xs font-semibold text-ink-700">Answer like this<textarea rows={4} value={a} onChange={(e) => setA(e.target.value)} maxLength={3000} className={`${inputCls} mt-1`} data-testid="teach-answer" /></label>
      <div className="flex gap-2"><button className={btn.primary} disabled={!!busy}>Save model answer</button><button type="button" className={btn.ghost} onClick={() => setOpen(false)}>Cancel</button></div>
    </form>
  );
}

export type ExampleRow = { id: number; question: string; answer: string; is_active: number };

export function ExampleManager({ rows }: { rows: ExampleRow[] }) {
  const { busy, run } = useCall('/api/erp/assistant');
  const [d, setD] = useState<{ id?: number; question: string; answer: string; is_active: boolean } | null>(null);
  return (
    <div className="space-y-3" data-testid="ai-examples">
      {rows.length ? rows.map((x) => (
        <div key={x.id} className={cn('rounded-lg border border-ink-100 p-3', !x.is_active && 'opacity-60')}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 text-sm"><p className="font-semibold">Q: {x.question}{!x.is_active ? ' (off)' : ''}</p><p className="mt-0.5 line-clamp-3 whitespace-pre-line text-ink-700">A: {x.answer}</p></div>
            <div className="flex shrink-0 gap-1">
              <button type="button" onClick={() => setD({ id: x.id, question: x.question, answer: x.answer, is_active: !!x.is_active })} className={btn.ghost} aria-label="Edit model answer"><Pencil className="size-4" /></button>
              <button type="button" onClick={() => { if (confirm('Delete this model answer?')) void run({ action: 'example.delete', id: x.id }, 'Deleted'); }} className={btn.ghost} aria-label="Delete model answer"><Trash2 className="size-4" /></button>
            </div>
          </div>
        </div>
      )) : <p className="text-sm text-ink-500">No model answers yet. Add one here, or press “Teach a better answer” under any answer in AI chats.</p>}
      {d ? (
        <form className="grid gap-3 rounded-xl border border-forest-600/40 bg-forest-50/40 p-4" onSubmit={async (e) => { e.preventDefault(); if (await run({ action: 'example.save', ...d }, 'Saved')) setD(null); }}>
          <label className="text-sm font-semibold text-ink-700">When a guest asks<input value={d.question} onChange={(e) => setD({ ...d, question: e.target.value })} maxLength={600} placeholder="e.g. বাচ্চাদের জন্য কি ছাড় আছে?" className={`${inputCls} mt-1`} data-testid="example-q" /></label>
          <label className="text-sm font-semibold text-ink-700">Answer like this<textarea rows={4} value={d.answer} onChange={(e) => setD({ ...d, answer: e.target.value })} maxLength={3000} className={`${inputCls} mt-1`} data-testid="example-a" /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={d.is_active} onChange={(e) => setD({ ...d, is_active: e.target.checked })} className="accent-forest-700" />Use this answer</label>
          <div className="flex gap-2"><button className={btn.primary} disabled={!!busy}>Save model answer</button><button type="button" onClick={() => setD(null)} className={btn.ghost}>Cancel</button></div>
        </form>
      ) : <button type="button" onClick={() => setD({ question: '', answer: '', is_active: true })} className={btn.secondary} data-testid="ai-add-example"><Plus className="size-4" />Add a model answer</button>}
    </div>
  );
}

type Turn = { role: 'user' | 'assistant'; content: string; meta?: string };

/** Try the assistant from the ERP with the current training. Commands it would run are shown, not run. */
export function Playground({ providers }: { providers: { id: number; label: string }[] }) {
  const { api, toast } = useAdmin();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [msg, setMsg] = useState('');
  const [locale, setLocale] = useState<'bn' | 'en'>('bn');
  const [provider, setProvider] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(e: React.FormEvent) {
    e.preventDefault();
    const text = msg.trim();
    if (!text || busy) return;
    const next: Turn[] = [...turns, { role: 'user', content: text }];
    setTurns(next); setMsg(''); setBusy(true);
    try {
      const r = await api('/api/erp/assistant', { method: 'POST', body: { action: 'playground', locale, provider: provider ? Number(provider) : undefined, messages: next.map(({ role, content }) => ({ role, content })) } });
      if (!r.ok) { toast(r.error, 'error'); setTurns(next); return; }
      const acts = (r.actions as { kind: string; data: Record<string, unknown> }[]).map((a) => `${a.kind} ${JSON.stringify(a.data)}`).join('\n');
      setTurns([...next, { role: 'assistant', content: r.reply, meta: `${r.provider}${acts ? `\nWould run: ${acts}` : ''}` }]);
    } catch (er) { toast((er as Error).message, 'error'); }
    finally { setBusy(false); }
  }
  return (
    <div className="space-y-3" data-testid="ai-playground">
      <div className="flex flex-wrap gap-2 text-sm">
        <select value={locale} onChange={(e) => setLocale(e.target.value as 'bn' | 'en')} className={`${inputCls} w-auto!`} aria-label="Language"><option value="bn">বাংলা page</option><option value="en">English page</option></select>
        <select value={provider} onChange={(e) => setProvider(e.target.value)} className={`${inputCls} w-auto!`} aria-label="Provider"><option value="">Normal order</option>{providers.map((p) => <option key={p.id} value={p.id}>Only {p.label}</option>)}</select>
        {turns.length ? <button type="button" className={btn.ghost} onClick={() => setTurns([])}><RotateCcw className="size-4" />New test chat</button> : null}
      </div>
      <div className="max-h-[420px] space-y-2 overflow-y-auto rounded-lg bg-sand-100 p-3 text-sm">
        {turns.length ? turns.map((t, i) => (
          <div key={i} className={cn('max-w-[85%] whitespace-pre-line rounded-lg px-3 py-2', t.role === 'user' ? 'ml-auto bg-forest-800 text-white' : 'bg-white')}>
            <span data-testid={t.role === 'assistant' ? 'pg-reply' : undefined}>{t.content}</span>
            {t.meta ? <p className="mt-1 whitespace-pre-wrap border-t border-ink-100 pt-1 font-mono text-[11px] text-ink-500" data-testid="pg-meta">{t.meta}</p> : null}
          </div>
        )) : <p className="text-ink-500">Write as a guest would. Test bookings, payments and tricky questions here: nothing is saved and no booking is made.</p>}
        {busy ? <p className="text-ink-500"><Loader2 className="inline size-4 animate-spin" /> thinking…</p> : null}
      </div>
      <form onSubmit={send} className="flex gap-2">
        <input value={msg} onChange={(e) => setMsg(e.target.value)} maxLength={600} placeholder="e.g. সুন্দরবন ট্যুর বুক করতে চাই" className={inputCls} data-testid="pg-input" aria-label="Test message" />
        <button className={btn.primary} disabled={busy || !msg.trim()} data-testid="pg-send"><Send className="size-4" />Send</button>
      </form>
    </div>
  );
}
