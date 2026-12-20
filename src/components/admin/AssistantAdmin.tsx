'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Loader2, Pencil, Plus, Power, RotateCcw, Trash2, Zap } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAdmin } from './AdminProvider';
import { btn, inputCls } from './ui';

export type ProviderRow = {
  id: number; label: string; base_url: string; model: string; priority: number; daily_limit: number | null; is_enabled: number;
  used_today: number; ok_count: number; fail_count: number; resting: string | null; last_error: string | null; last_error_at: string | null; last_ok_at: string | null;
};
export type KnowledgeRow = { id: number; title: string; content: string; is_active: number; sort_order: number; category: string };
export type AssistantCfg = {
  enabled: boolean; name: string; greeting_bn: string; greeting_en: string; instructions: string; suggestions_bn: string; suggestions_en: string;
  booking: boolean; max_per_chat: number; max_per_ip_day: number; bookings_per_ip_day: number; strikes_to_block: number; block_hours: number;
};

/** Ready-made addresses of OpenAI-compatible APIs. Model names change over time: the Test button tells if one works. */
const PRESETS: { name: string; base: string; model: string; note: string }[] = [
  { name: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash', note: 'Get the key at aistudio.google.com → Get API key. Good Bengali.' },
  { name: 'Groq', base: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile', note: 'Get the key at console.groq.com → API Keys. Very fast.' },
  { name: 'OpenRouter (free models)', base: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.3-70b-instruct:free', note: 'Get the key at openrouter.ai → Keys. Free models end in :free.' },
  { name: 'Mistral', base: 'https://api.mistral.ai/v1', model: 'mistral-small-latest', note: 'Get the key at console.mistral.ai → API Keys.' },
  { name: 'Cerebras', base: 'https://api.cerebras.ai/v1', model: 'llama-3.3-70b', note: 'Get the key at cloud.cerebras.ai → API Keys.' },
  { name: 'OpenAI (paid)', base: 'https://api.openai.com/v1', model: 'gpt-4o-mini', note: 'Paid: set a monthly budget in the OpenAI dashboard.' },
];

function useAct() {
  const { api, toast } = useAdmin();
  const router = useRouter();
  const [busy, setBusy] = useState('');
  async function run(body: Record<string, unknown>, msg: string, tag = String(body.action)) {
    setBusy(tag);
    try { const r = await api('/api/erp/assistant', { method: 'POST', body }); if (msg) toast(msg); router.refresh(); return r; }
    catch (e) { toast((e as Error).message, 'error'); return null; }
    finally { setBusy(''); }
  }
  return { busy, run, toast };
}

export function AssistantSettingsForm({ cfg }: { cfg: AssistantCfg }) {
  const { busy, run } = useAct();
  const [v, setV] = useState(cfg);
  const set = (k: keyof AssistantCfg) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: k === 'enabled' || k === 'booking' ? (e.target as HTMLInputElement).checked : e.target.value });
  const num = (k: keyof AssistantCfg, label: string, hint: string) => (
    <label className="text-sm font-semibold text-ink-700">{label} <span className="block text-xs font-normal text-ink-500">{hint}</span>
      <input inputMode="numeric" value={String(v[k])} onChange={(e) => setV({ ...v, [k]: e.target.value.replace(/\D/g, '') })} className={`${inputCls} mt-1`} /></label>
  );
  return (
    <form className="grid gap-4" data-testid="ai-settings" onSubmit={(e) => { e.preventDefault(); void run({ action: 'settings', ...v }, 'Assistant settings saved'); }}>
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={v.enabled} onChange={set('enabled')} className="size-4 accent-forest-700" />Show the assistant button on the website</label>
      <div className="grid gap-4 md:grid-cols-3">
        <label className="text-sm font-semibold text-ink-700">Assistant name<input value={v.name} onChange={set('name')} maxLength={40} className={`${inputCls} mt-1`} /></label>
        <label className="text-sm font-semibold text-ink-700 md:col-span-2">Greeting (বাংলা)<input value={v.greeting_bn} onChange={set('greeting_bn')} maxLength={400} className={`${inputCls} mt-1`} /></label>
      </div>
      <label className="text-sm font-semibold text-ink-700">Greeting (English)<input value={v.greeting_en} onChange={set('greeting_en')} maxLength={400} className={`${inputCls} mt-1`} /></label>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="text-sm font-semibold text-ink-700">Quick questions (বাংলা, one per line)<textarea rows={3} value={v.suggestions_bn} onChange={set('suggestions_bn')} className={`${inputCls} mt-1`} /></label>
        <label className="text-sm font-semibold text-ink-700">Quick questions (English, one per line)<textarea rows={3} value={v.suggestions_en} onChange={set('suggestions_en')} className={`${inputCls} mt-1`} /></label>
      </div>
      <label className="text-sm font-semibold text-ink-700">Extra rules for the assistant <span className="font-normal text-ink-500">(tone, what to promote, what never to say)</span>
        <textarea rows={4} value={v.instructions} onChange={set('instructions')} maxLength={3000} placeholder="e.g. Always mention that children under 5 travel free. Never promise a discount." className={`${inputCls} mt-1`} />
      </label>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={v.booking} onChange={set('booking')} className="mt-0.5 size-4 accent-forest-700" data-testid="ai-booking-toggle" />
        <span><b>Take bookings in the chat.</b> The assistant collects the details, creates the booking (source “AI assistant”), shares your payment numbers and passes the transaction ID to staff. Staff verify the payment and confirm as usual; nothing is confirmed automatically.</span></label>
      <fieldset className="rounded-lg border border-ink-100 p-4">
        <legend className="px-1 text-sm font-semibold">Abuse protection</legend>
        <p className="mb-3 text-xs text-ink-500">Stops pranksters and bots from using up your free API limits. Repeated messages are answered without calling the AI. Guests who keep repeating themselves, get flagged by the assistant or reuse a transaction ID collect strikes and are blocked for a while. Blocked guests and flagged chats are under AI chats.</p>
        <div className="grid gap-4 md:grid-cols-3">
          {num('max_per_chat', 'Messages per chat', 'then the chat stops')}
          {num('max_per_ip_day', 'Messages per connection per day', 'all chats from one internet connection')}
          {num('bookings_per_ip_day', 'Chat bookings per connection per day', 'more is treated as fake')}
          {num('strikes_to_block', 'Strikes before a block', 'repeat, abuse, reused TrxID')}
          {num('block_hours', 'Automatic block (hours)', 'staff can unblock any time')}
        </div>
      </fieldset>
      <div><button className={btn.primary} disabled={!!busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : null}Save settings</button></div>
    </form>
  );
}

type Draft = { id?: number; label: string; base_url: string; model: string; api_key: string; priority: string; daily_limit: string; is_enabled: boolean };
const empty: Draft = { label: '', base_url: '', model: '', api_key: '', priority: '10', daily_limit: '', is_enabled: true };

export function ProviderManager({ rows }: { rows: ProviderRow[] }) {
  const { busy, run, toast } = useAct();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [tests, setTests] = useState<Record<number, { ok: boolean; text: string }>>({});
  const { api } = useAdmin();
  const [custom, setCustom] = useState(false);
  const d = draft;
  const preset = d ? PRESETS.find((p) => p.base === d.base_url) : undefined;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!d) return;
    setErrs({});
    try {
      await api('/api/erp/assistant', { method: 'POST', body: { action: 'provider.save', ...d, priority: Number(d.priority), daily_limit: d.daily_limit ? Number(d.daily_limit) : null } });
      toast(d.id ? 'Provider saved' : 'Provider added. Press Test to check it.');
      setDraft(null);
      window.location.reload();
    } catch (er) {
      const det = (er as { details?: Record<string, string> }).details;
      if (det) setErrs(det);
      toast((er as Error).message, 'error');
    }
  }
  async function test(id: number) {
    const r = await run({ action: 'provider.test', id }, '', `test-${id}`);
    if (r) setTests((t) => ({ ...t, [id]: { ok: !!r.ok, text: r.ok ? r.reply : r.error } }));
  }

  return (
    <div className="space-y-4" data-testid="ai-providers">
      {rows.length ? (
        <div className="overflow-x-auto rounded-xl border border-ink-100">
          <table className="w-full min-w-[820px] text-sm">
            <thead className="bg-sand-100/60 text-left text-xs font-semibold uppercase tracking-wide text-ink-500">
              <tr><th className="px-3 py-2.5">Order</th><th className="px-3 py-2.5">Provider / model</th><th className="px-3 py-2.5">Today</th><th className="px-3 py-2.5">State</th><th className="px-3 py-2.5 text-right">Actions</th></tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const t = tests[p.id];
                return (
                  <tr key={p.id} className="border-t border-ink-100 align-top" data-testid={`ai-provider-${p.id}`}>
                    <td className="px-3 py-3 font-mono font-semibold">{p.priority}</td>
                    <td className="px-3 py-3"><p className="font-semibold">{p.label}</p><p className="font-mono text-xs text-ink-500">{p.model}</p><p className="truncate text-xs text-ink-500">{p.base_url}</p></td>
                    <td className="px-3 py-3 tabular-nums">{p.used_today}{p.daily_limit ? ` / ${p.daily_limit}` : ''}<p className="text-xs text-ink-500">{p.ok_count} ok · {p.fail_count} failed</p></td>
                    <td className="max-w-[300px] px-3 py-3">
                      {!p.is_enabled ? <span className="rounded-full bg-ink-100 px-2 py-0.5 text-xs font-semibold text-ink-500">Off</span>
                        : p.resting ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800" data-testid="ai-resting">Resting until {p.resting.slice(11, 16)}</span>
                          : p.daily_limit && p.used_today >= p.daily_limit ? <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Daily limit used</span>
                            : <span className="rounded-full bg-forest-100 px-2 py-0.5 text-xs font-semibold text-forest-800">Ready</span>}
                      {p.last_error ? <p className="mt-1 line-clamp-2 text-xs text-ember-700" title={p.last_error}>Last error: {p.last_error}</p> : null}
                      {t ? <p className={cn('mt-1 text-xs font-semibold', t.ok ? 'text-forest-800' : 'text-ember-700')} data-testid="ai-test-result">{t.ok ? `Works: ${t.text}` : `Failed: ${t.text}`}</p> : null}
                    </td>
                    <td className="px-3 py-3"><div className="flex justify-end gap-1">
                      <button type="button" onClick={() => test(p.id)} disabled={!!busy} className={btn.secondary} title="Send a test message"><>{busy === `test-${p.id}` ? <Loader2 className="size-4 animate-spin" /> : <Zap className="size-4" />}Test</></button>
                      <button type="button" onClick={() => { setErrs({}); setDraft({ id: p.id, label: p.label, base_url: p.base_url, model: p.model, api_key: '', priority: String(p.priority), daily_limit: p.daily_limit ? String(p.daily_limit) : '', is_enabled: !!p.is_enabled }); }} className={btn.ghost} title="Edit" aria-label={`Edit ${p.label}`}><Pencil className="size-4" /></button>
                      <button type="button" onClick={() => run({ action: 'provider.toggle', id: p.id, is_enabled: !p.is_enabled }, p.is_enabled ? 'Turned off' : 'Turned on')} className={btn.ghost} title={p.is_enabled ? 'Turn off' : 'Turn on'} aria-label={p.is_enabled ? `Turn off ${p.label}` : `Turn on ${p.label}`}><Power className="size-4" /></button>
                      {p.resting || p.used_today ? <button type="button" onClick={() => run({ action: 'provider.reset', id: p.id }, 'Ready again')} className={btn.ghost} title="Clear the rest time and today's count" aria-label={`Reset ${p.label}`}><RotateCcw className="size-4" /></button> : null}
                      <button type="button" onClick={() => { if (confirm(`Delete ${p.label}? The key is removed too.`)) void run({ action: 'provider.delete', id: p.id }, 'Deleted'); }} className={btn.ghost} title="Delete" aria-label={`Delete ${p.label}`}><Trash2 className="size-4" /></button>
                    </div></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="rounded-lg bg-sand-100 px-4 py-3 text-sm text-ink-700">No provider yet. Add one or more free API keys below; the assistant uses the first one that works.</p>}

      {d ? (
        <form onSubmit={save} className="grid gap-3 rounded-xl border border-forest-600/40 bg-forest-50/40 p-4" data-testid="ai-provider-form">
          <p className="font-semibold">{d.id ? `Edit ${d.label}` : 'Add a provider'}</p>
          <div className="text-sm font-semibold text-ink-700"><label htmlFor="ai-provider-pick">Provider</label>
            <select id="ai-provider-pick" value={preset ? preset.name : custom || d.base_url ? 'custom' : ''} data-testid="ai-provider-pick"
              onChange={(e) => {
                const p = PRESETS.find((x) => x.name === e.target.value);
                if (p) { setCustom(false); setDraft({ ...d, label: d.label && !PRESETS.some((x) => x.name === d.label) ? d.label : p.name, base_url: p.base, model: p.model }); }
                else if (e.target.value === 'custom') { setCustom(true); setDraft({ ...d, base_url: '' }); }
              }} className={`${inputCls} mt-1`}>
              <option value="">Choose…</option>
              {PRESETS.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
              <option value="custom">Other (I have the API address)</option>
            </select>
          </div>
          {preset ? <p className="-mt-1 text-xs text-ink-500">{preset.note} The address is filled in for you: <span className="font-mono">{preset.base}</span></p> : null}
          <div className="grid gap-3 md:grid-cols-2">
            <label className="text-sm font-semibold text-ink-700">Name<input value={d.label} onChange={(e) => setDraft({ ...d, label: e.target.value })} className={`${inputCls} mt-1`} aria-invalid={!!errs.label} /></label>
            <label className="text-sm font-semibold text-ink-700">Model<input value={d.model} onChange={(e) => setDraft({ ...d, model: e.target.value })} className={`${inputCls} mt-1 font-mono`} aria-invalid={!!errs.model} />{errs.model ? <span className="text-xs text-ember-700">{errs.model}</span> : null}</label>
            {preset || !(custom || d.base_url) ? null : <label className="text-sm font-semibold text-ink-700 md:col-span-2">API address (OpenAI-compatible)<input value={d.base_url} onChange={(e) => setDraft({ ...d, base_url: e.target.value })} placeholder="https://…/v1" className={`${inputCls} mt-1 font-mono`} aria-invalid={!!errs.base_url} />{errs.base_url ? <span className="text-xs text-ember-700">{errs.base_url}</span> : null}<span className="block text-xs font-normal text-ink-500">Only for providers not in the list: the provider&apos;s documentation calls it &quot;base URL&quot; (ends in /v1 or /openai).</span></label>}
            <label className="text-sm font-semibold text-ink-700 md:col-span-2">API key {d.id ? <span className="font-normal text-ink-500">(leave empty to keep the saved key)</span> : null}
              <input type="password" autoComplete="off" value={d.api_key} onChange={(e) => setDraft({ ...d, api_key: e.target.value })} className={`${inputCls} mt-1 font-mono`} aria-invalid={!!errs.api_key} />{errs.api_key ? <span className="text-xs text-ember-700">{errs.api_key}</span> : null}</label>
            <label className="text-sm font-semibold text-ink-700">Order <span className="font-normal text-ink-500">(lower is tried first)</span><input inputMode="numeric" value={d.priority} onChange={(e) => setDraft({ ...d, priority: e.target.value.replace(/\D/g, '') })} className={`${inputCls} mt-1`} /></label>
            <label className="text-sm font-semibold text-ink-700">Own daily limit <span className="font-normal text-ink-500">(optional, requests per day)</span><input inputMode="numeric" value={d.daily_limit} onChange={(e) => setDraft({ ...d, daily_limit: e.target.value.replace(/\D/g, '') })} className={`${inputCls} mt-1`} /></label>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={d.is_enabled} onChange={(e) => setDraft({ ...d, is_enabled: e.target.checked })} className="accent-forest-700" />On</label>
          <p className="text-xs text-ink-500">Keys are stored encrypted and are never shown again. When a provider hits its limit or fails, it rests for a while (limit: 15 minutes or as long as the provider asks; wrong key: 6 hours) and the next one answers.</p>
          <div className="flex gap-2"><button className={btn.primary}>Save provider</button><button type="button" onClick={() => setDraft(null)} className={btn.ghost}>Cancel</button></div>
        </form>
      ) : <button type="button" onClick={() => { setErrs({}); setCustom(false); setDraft({ ...empty, priority: String((rows.at(-1)?.priority ?? 0) + 10) }); }} className={btn.secondary} data-testid="ai-add-provider"><Plus className="size-4" />Add provider</button>}
    </div>
  );
}

const CATS: Record<string, string> = { fact: 'Fact / policy', rule: 'Rule', style: 'How to talk', booking: 'Taking bookings' };

export function KnowledgeManager({ rows }: { rows: KnowledgeRow[] }) {
  const { busy, run } = useAct();
  const [d, setD] = useState<{ id?: number; title: string; content: string; is_active: boolean; category: string } | null>(null);
  return (
    <div className="space-y-3" data-testid="ai-knowledge">
      {rows.map((k) => (
        <div key={k.id} className={cn('rounded-lg border border-ink-100 p-3', !k.is_active && 'opacity-60')}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0"><p className="font-semibold"><span className="mr-2 rounded bg-sand-200 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-ink-700">{CATS[k.category] || 'Fact'}</span>{k.title}{!k.is_active ? ' (off)' : ''}</p><p className="mt-0.5 line-clamp-3 whitespace-pre-line text-sm text-ink-700">{k.content}</p></div>
            <div className="flex shrink-0 gap-1">
              <button type="button" onClick={() => setD({ id: k.id, title: k.title, content: k.content, is_active: !!k.is_active, category: k.category || 'fact' })} className={btn.ghost} aria-label={`Edit ${k.title}`}><Pencil className="size-4" /></button>
              <button type="button" onClick={() => { if (confirm('Delete this note?')) void run({ action: 'knowledge.delete', id: k.id }, 'Deleted'); }} className={btn.ghost} aria-label={`Delete ${k.title}`}><Trash2 className="size-4" /></button>
            </div>
          </div>
        </div>
      ))}
      {d ? (
        <form className="grid gap-3 rounded-xl border border-forest-600/40 bg-forest-50/40 p-4" onSubmit={async (e) => { e.preventDefault(); if (await run({ action: 'knowledge.save', ...d }, 'Saved')) setD(null); }}>
          <label className="text-sm font-semibold text-ink-700">Kind
            <select value={d.category} onChange={(e) => setD({ ...d, category: e.target.value })} className={`${inputCls} mt-1`} data-testid="note-category">
              {Object.entries(CATS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select></label>
          <label className="text-sm font-semibold text-ink-700">Title<input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} maxLength={200} placeholder="e.g. Cancellation policy" className={`${inputCls} mt-1`} /></label>
          <label className="text-sm font-semibold text-ink-700">What the assistant should know<textarea rows={5} value={d.content} onChange={(e) => setD({ ...d, content: e.target.value })} maxLength={5000} placeholder="Write the facts plainly, in Bengali or English." className={`${inputCls} mt-1`} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={d.is_active} onChange={(e) => setD({ ...d, is_active: e.target.checked })} className="accent-forest-700" />Use this note</label>
          <div className="flex gap-2"><button className={btn.primary} disabled={!!busy}>Save note</button><button type="button" onClick={() => setD(null)} className={btn.ghost}>Cancel</button></div>
        </form>
      ) : <button type="button" onClick={() => setD({ title: '', content: '', is_active: true, category: 'fact' })} className={btn.secondary} data-testid="ai-add-note"><Plus className="size-4" />Add a note</button>}
    </div>
  );
}
