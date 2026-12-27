import { cn } from '@/lib/cn';
import { PLAN_STATUS, REQUEST_STATUS } from '@/lib/dream';

const TONE: Record<string, string> = { new: 'bg-ember-50 text-ember-700', planning: 'bg-amber-100 text-amber-800', draft: 'bg-sand-200 text-ink-700', offered: 'bg-river-100 text-river-800', sent: 'bg-river-100 text-river-800', accepted: 'bg-forest-800 text-white', booked: 'bg-forest-100 text-forest-800', closed: 'bg-ink-100 text-ink-500' };
export const DreamBadge = ({ value }: { value: string }) => <span className={cn('inline-block shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', TONE[value] || TONE.draft)}>{REQUEST_STATUS[value] || PLAN_STATUS[value] || value}</span>;
