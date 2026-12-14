'use client';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, ImagePlus, Loader2, Send, Video, X } from 'lucide-react';
import { Field, inputCls } from './fields';
import { Honeypot } from './useFormSubmit';
import type { Dict } from '@/lib/dictionary';
import { cn } from '@/lib/cn';

type Picked = { file: File; url: string; video: boolean };

/** Guests share photos, a short video or a social link. Sent with progress; staff approve before it shows. */
export function MemoryForm({ t, maxPhotos, videoMb }: { t: Dict; maxPhotos: number; videoMb: number }) {
  const [files, setFiles] = useState<Picked[]>([]);
  const [status, setStatus] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [error, setError] = useState('');
  const [fields, setFields] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const rendered = useRef(Date.now());
  const tt = t as unknown as Record<string, string>;
  const msg = (code?: string) => (code ? tt[code] || t.required : undefined);

  useEffect(() => () => files.forEach((f) => URL.revokeObjectURL(f.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  function add(list: FileList | null) {
    if (!list) return;
    const next = [...files];
    let err = '';
    for (const file of Array.from(list)) {
      const video = file.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(file.name);
      const image = !video && /^image\/(jpeg|png|webp|avif)$/.test(file.type);
      if (!video && !image) { err = t.fileType; continue; }
      if (video && (!videoMb || next.some((x) => x.video))) { err = t.oneVideo; continue; }
      if (video && file.size > videoMb * 1048576) { err = t.fileTooLarge; continue; }
      if (image && file.size > 10 * 1048576) { err = t.fileTooLarge; continue; }
      if (image && next.filter((x) => !x.video).length >= maxPhotos) { err = t.tooManyPhotos; continue; }
      next.push({ file, url: URL.createObjectURL(file), video });
    }
    setFiles(next);
    setFields((f) => ({ ...f, files: '' }));
    setError(err);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const local: Record<string, string> = {};
    if (String(form.get('name') || '').trim().length < 2) local.name = 'required';
    if (!files.length && !String(form.get('social_url') || '').trim()) local.files = 'memoryNeedMedia';
    if (!form.get('consent')) local.consent = 'required';
    setFields(local);
    if (Object.keys(local).length) return;
    form.delete('files');
    files.forEach((f) => form.append('files', f.file, f.file.name));
    form.set('t', String(rendered.current));
    form.set('consent', '1');
    setStatus('sending'); setProgress(0); setError('');
    const x = new XMLHttpRequest();
    x.open('POST', '/api/public/memories');
    x.upload.onprogress = (ev) => ev.lengthComputable && setProgress(ev.loaded / ev.total);
    x.onload = () => {
      let data: { error?: string; fields?: Record<string, string> } = {};
      try { data = JSON.parse(x.responseText); } catch { /* empty */ }
      if (x.status < 300) { setStatus('done'); return; }
      setStatus('error');
      setFields(data.fields || {});
      setError(x.status === 429 ? t.tooMany : msg(data.error === 'formError' ? undefined : data.error) || (data.error === 'formError' ? t.formError : t.serverError));
    };
    x.onerror = () => { setStatus('error'); setError(t.serverError); };
    x.send(form);
  }

  if (status === 'done') {
    return (
      <div role="status" data-testid="memory-thanks" className="flex flex-col items-center gap-3 rounded-2xl bg-forest-50 p-8 text-center">
        <CheckCircle2 aria-hidden className="size-12 text-forest-700" />
        <p className="text-lg font-semibold text-forest-950">{t.memoryThanks}</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4" data-testid="memory-form">
      <Honeypot />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t.name} htmlFor="mm-name" error={msg(fields.name)}><input id="mm-name" name="name" autoComplete="name" className={inputCls(fields.name)} /></Field>
        <Field label={t.yourLocation} htmlFor="mm-loc"><input id="mm-loc" name="location" className={inputCls()} /></Field>
        <Field label={t.whichTrip} htmlFor="mm-trip"><input id="mm-trip" name="trip" placeholder="Sajek, Sundarbans…" className={inputCls()} /></Field>
        <Field label={`${t.phone} (${t.optionalShort})`} htmlFor="mm-phone" error={msg(fields.phone)}><input id="mm-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" className={inputCls(fields.phone)} /></Field>
      </div>
      <Field label={t.yourRating} htmlFor="mm-rating">
        <select id="mm-rating" name="rating" defaultValue="" className={inputCls()}>
          <option value="">{t.ratingNone}</option>
          {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{'★'.repeat(n)} {t.ratingOf.replace('{n}', String(n))}</option>)}
        </select>
      </Field>
      <Field label={t.yourStory} htmlFor="mm-story"><textarea id="mm-story" name="story" rows={3} maxLength={2000} className={inputCls()} /></Field>

      <div>
        <p className="text-sm font-semibold text-ink-700">{t.photosVideo}</p>
        <p className="text-xs text-ink-500">{t.photosHint.replace('{n}', String(maxPhotos)).replace('{mb}', String(videoMb))}</p>
        <input ref={input} type="file" multiple accept={`image/jpeg,image/png,image/webp${videoMb ? ',video/mp4,video/quicktime,video/webm' : ''}`} className="sr-only" id="mm-files" data-testid="memory-files" onChange={(e) => { add(e.target.files); e.target.value = ''; }} />
        <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
          {files.map((f, i) => (
            <li key={f.url} className="relative aspect-square overflow-hidden rounded-lg bg-sand-200">
              {f.video ? <video src={f.url} muted playsInline className="size-full object-cover" /> : <img src={f.url} alt="" className="size-full object-cover" />}
              {f.video ? <Video aria-hidden className="absolute left-1.5 top-1.5 size-4 text-white drop-shadow" /> : null}
              <button type="button" onClick={() => { URL.revokeObjectURL(f.url); setFiles(files.filter((_, n) => n !== i)); }} className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/60 text-white" aria-label={t.remove}><X className="size-3.5" /></button>
            </li>
          ))}
          <li>
            <label htmlFor="mm-files" className={cn('flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed text-center text-xs font-semibold text-forest-800 hover:bg-forest-50', fields.files ? 'border-ember-600' : 'border-sand-300')}>
              <ImagePlus aria-hidden className="size-6" />{t.addPhotos}
            </label>
          </li>
        </ul>
        {fields.files ? <p className="mt-1 text-sm text-ember-700">{msg(fields.files)}</p> : null}
      </div>

      <Field label={t.socialLink} htmlFor="mm-social" error={msg(fields.social_url)}>
        <input id="mm-social" name="social_url" inputMode="url" placeholder="https://www.facebook.com/reel/…" className={inputCls(fields.social_url)} />
      </Field>
      <label className={cn('flex items-start gap-2.5 text-sm text-ink-700', fields.consent && 'text-ember-700')}>
        <input type="checkbox" name="consent" value="1" className="mt-0.5 size-4 accent-forest-700" />{t.memoryConsent}
      </label>
      {error ? <p role="alert" className="rounded-md bg-ember-50 px-4 py-3 text-sm text-ember-700">{error}</p> : null}
      <button type="submit" disabled={status === 'sending'} className="inline-flex h-12 items-center justify-center gap-2 rounded-md bg-ember-600 px-6 font-semibold text-white hover:bg-ember-700 disabled:opacity-70">
        {status === 'sending' ? <><Loader2 aria-hidden className="size-4 animate-spin" />{t.uploading} {Math.round(progress * 100)}%</> : <><Send aria-hidden className="size-4" />{t.submitMemory}</>}
      </button>
    </form>
  );
}
