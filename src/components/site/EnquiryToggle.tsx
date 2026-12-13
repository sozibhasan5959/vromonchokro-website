'use client';

import { useState } from 'react';
import { ChevronDown, MessageSquareText } from 'lucide-react';

/** "Booking enquiry" button under the booking form; opens the enquiry form in place. */
export function EnquiryToggle({ label, title, text, children }: { label: string; title: string; text: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-6 border-t border-dashed border-sand-300 pt-5">
      <p className="font-semibold text-forest-950">{title}</p>
      <p className="mt-1 text-sm text-ink-500">{text}</p>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-controls="enquiry-panel"
        className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-md border-2 border-forest-800 font-semibold text-forest-900 transition-colors hover:bg-forest-50">
        <MessageSquareText aria-hidden className="size-4" />{label}<ChevronDown aria-hidden className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <div id="enquiry-panel" hidden={!open} className="pt-5">{children}</div>
    </div>
  );
}
