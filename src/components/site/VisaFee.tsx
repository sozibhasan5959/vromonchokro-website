'use client';

import { useState, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';

/** Button that opens the fee under the row on a click. */
export function VisaFee({ id, name, show, hide, btn, children }: { id: string; name: string; show: string; hide: string; btn: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-expanded={open} aria-controls={id} aria-label={`${open ? hide : show}: ${name}`} onClick={() => setOpen(!open)} className={btn}>{open ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}{open ? hide : show}</button>
      {open ? <div id={id} className="absolute right-0 top-[calc(100%-.5rem)] z-20 w-72 max-w-full rounded-2xl border border-sand-200 bg-white p-4 shadow-[0_24px_50px_-20px_rgba(18,21,48,.45)]">{children}</div> : null}
    </>
  );
}
