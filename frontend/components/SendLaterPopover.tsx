'use client';

import { useState } from 'react';
import { Calendar } from 'lucide-react';
import { Button } from '@/components/ui/Button';

function addDays(base: Date, days: number) {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

function atTime(base: Date, hours: number, minutes: number) {
  const d = new Date(base);
  d.setHours(hours, minutes, 0, 0);
  return d;
}

export function SendLaterPopover({
  onCancel,
  onPick,
}: {
  onCancel: () => void;
  onPick: (date: Date) => void;
}) {
  const tomorrow = addDays(new Date(), 1);
  const [custom, setCustom] = useState('');

  const quickOptions: { label: string; date: Date }[] = [
    { label: 'Tomorrow', date: atTime(tomorrow, 9, 0) },
    { label: 'Tomorrow, 10:00 AM', date: atTime(tomorrow, 10, 0) },
    { label: 'Tomorrow, 11:00 AM', date: atTime(tomorrow, 11, 0) },
    { label: 'Tomorrow, 3:00 PM', date: atTime(tomorrow, 15, 0) },
  ];

  return (
    <div className="absolute right-0 top-full z-20 mt-2 w-80 rounded-2xl border border-slate-100 bg-white p-4 shadow-xl">
      <p className="mb-3 text-sm font-semibold text-slate-800">Send Later</p>

      <label className="mb-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
        <input
          type="datetime-local"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          className="w-full bg-transparent text-slate-700 focus:outline-none"
          placeholder="Pick date & time"
        />
        <Calendar className="h-4 w-4 shrink-0 text-slate-400" />
      </label>

      <div className="mb-4 space-y-0.5">
        {quickOptions.map((opt) => (
          <button
            key={opt.label}
            onClick={() => setCustom(toLocalInputValue(opt.date))}
            className="block w-full rounded-lg px-2 py-2 text-left text-sm text-slate-600 hover:bg-slate-50"
          >
            {opt.label}
          </button>
        ))}
      </div>

      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          variant="outline"
          disabled={!custom}
          onClick={() => custom && onPick(new Date(custom))}
        >
          Done
        </Button>
      </div>
    </div>
  );
}

function toLocalInputValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}
