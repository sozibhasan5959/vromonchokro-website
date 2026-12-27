import { dmy } from '@/lib/dates';
import type { Stop } from '@/lib/dream';

/** What the guest asked for, on one clean sheet: on the screen and as a PDF to pass on. */
export function RequestSheet({ r, facts }: { r: { reference: string; name: string; phone: string; email: string | null; created_at: string; stops: Stop[]; boarding: string | null; message: string | null }; facts: [string, string][] }) {
  const points = [...(r.boarding ? [{ t: r.boarding, s: 'Start', end: true }] : []), ...r.stops.map((x) => ({ t: x.place, s: x.nights ? `${x.nights} night${x.nights > 1 ? 's' : ''}` : 'day visit', end: false }))];
  return (
    <div className="text-[#161a2e]">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><p className="font-display text-2xl font-bold leading-tight text-[#1d2142]">{r.name}</p><p className="mt-1 text-[#393e55]">{[r.phone, r.email].filter(Boolean).join(', ')}</p></div>
        <p className="text-right text-sm text-[#5b6079]"><strong className="block text-base text-[#1d2142]">{r.reference}</strong>{dmy(r.created_at)} {String(r.created_at).slice(11, 16)}</p>
      </div>
      {points.length ? (
        <ol className="mt-7 flex flex-col gap-3 sm:flex-row sm:gap-0">
          {points.map((p, i) => <li key={i} className="relative flex-1 pl-7 sm:pl-0 sm:pr-3">
            {i < points.length - 1 ? <span aria-hidden className="absolute left-[6px] top-4 h-full border-l-2 border-dotted border-[#b9bdd2] sm:left-[18px] sm:right-0 sm:top-[6px] sm:h-0 sm:border-l-0 sm:border-t-2" /> : null}
            <span aria-hidden className={`absolute left-0 top-1.5 block size-[14px] rounded-full sm:static ${p.end ? 'border-[3px] border-[#1d2142] bg-white' : 'bg-[#ed1c24]'}`} />
            <span className="block text-lg font-semibold leading-snug text-[#1d2142] sm:mt-2">{p.t}</span><span className="block text-sm text-[#5b6079]">{p.s}</span></li>)}
        </ol>
      ) : null}
      <dl className="mt-7 grid gap-x-10 border-t border-[#e3e5ee] sm:grid-cols-2">
        {facts.map(([k, v]) => <div key={k} className="flex justify-between gap-6 border-b border-[#e3e5ee] py-2.5"><dt className="shrink-0 text-[#5b6079]">{k}</dt><dd className="text-right font-semibold text-[#1d2142]">{v}</dd></div>)}
      </dl>
      {r.message ? <div className="mt-6"><p className="font-semibold text-[#1d2142]">In the guest&apos;s words</p><p className="mt-1.5 whitespace-pre-line rounded-lg bg-[#f3f4f9] px-4 py-3 leading-relaxed">{r.message}</p></div> : null}
    </div>
  );
}
