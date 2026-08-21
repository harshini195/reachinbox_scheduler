import clsx from 'clsx';
import { Clock } from 'lucide-react';
import type { EmailStatus } from '@/lib/types';

/**
 * Two visual flavours matching the Figma:
 * - "time" pill (amber) for anything still pending -> used in Scheduled list
 * - "flat" pill (gray/red) for terminal states -> used in Sent list
 */
export function TimeBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-600">
      <Clock className="h-3 w-3" />
      {label}
    </span>
  );
}

const FLAT_STYLES: Partial<Record<EmailStatus, string>> = {
  SENT: 'bg-slate-100 text-slate-500',
  FAILED: 'bg-red-50 text-red-500',
};

export function StatusBadge({ status }: { status: EmailStatus }) {
  return (
    <span
      className={clsx(
        'inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-medium capitalize',
        FLAT_STYLES[status] ?? 'bg-slate-100 text-slate-500'
      )}
    >
      {status.toLowerCase()}
    </span>
  );
}
