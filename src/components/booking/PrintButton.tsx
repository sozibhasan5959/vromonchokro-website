'use client';
import { Printer } from 'lucide-react';

export function PrintButton({ label, className }: { label: string; className?: string }) {
  return (
    <button type="button" onClick={() => window.print()} className={className || 'inline-flex items-center gap-2 rounded-md border border-sand-300 bg-white px-4 py-2.5 text-sm font-semibold text-forest-900 hover:border-forest-700'}>
      <Printer aria-hidden className="size-4" />{label}
    </button>
  );
}
