'use client';

import { useEffect, useMemo, useState, useCallback } from 'react';
import { Search, Filter, RefreshCw, Star } from 'lucide-react';
import { api } from '@/lib/api';
import type { EmailJob, TabKey } from '@/lib/types';
import { TimeBadge, StatusBadge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Spinner } from '@/components/ui/Spinner';
import { EmailDetailModal } from '@/components/EmailDetailModal';

function formatTime(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString(undefined, {
    weekday: 'short',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

export function EmailListView({
  tab,
  refreshKey,
  onCountChange,
}: {
  tab: TabKey;
  refreshKey: number;
  onCountChange?: (count: number) => void;
}) {
  const [jobs, setJobs] = useState<EmailJob[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [selectedJob, setSelectedJob] = useState<EmailJob | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      const { jobs } = tab === 'scheduled' ? await api.getScheduled() : await api.getSent();
      setJobs(jobs);
      onCountChange?.(jobs.length);
    } catch (e: any) {
      setError(e.message);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => {
    setJobs(null);
    load();
    const interval = setInterval(load, 10_000);
    return () => clearInterval(interval);
  }, [load, refreshKey]);

  const filtered = useMemo(() => {
    if (!jobs) return jobs;
    const q = query.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter(
      (j) => j.recipientEmail.toLowerCase().includes(q) || j.subject.toLowerCase().includes(q)
    );
  }, [jobs, query]);

  return (
    <div>
      <div className="mb-2 flex items-center gap-3">
        <div className="flex flex-1 items-center gap-2 rounded-full bg-slate-100 px-4 py-2.5">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            className="w-full bg-transparent text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none"
          />
        </div>
        <button className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600" aria-label="Filter">
          <Filter className="h-4 w-4" />
        </button>
        <button
          onClick={load}
          className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          aria-label="Refresh"
        >
          <RefreshCw className="h-4 w-4" />
        </button>
      </div>

      {error && (
        <p className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-600">{error}</p>
      )}

      {!error && jobs === null && (
        <div className="flex justify-center py-24">
          <Spinner />
        </div>
      )}

      {!error && jobs !== null && filtered !== null && filtered.length === 0 && (
        <EmptyState
          title={tab === 'scheduled' ? 'No scheduled emails' : 'No sent emails yet'}
          description={
            tab === 'scheduled'
              ? 'Compose a new campaign to see queued sends appear here.'
              : "Once scheduled emails go out, they'll show up here with their delivery status."
          }
        />
      )}

      {!error && filtered && filtered.length > 0 && (
        <div className="divide-y divide-slate-100">
          {filtered.map((job) => (
            <div
              key={job.id}
              onClick={() => setSelectedJob(job)}
              className="flex cursor-pointer items-center gap-4 px-1 py-4 hover:bg-slate-50"
            >
              <span className="w-48 shrink-0 truncate text-sm font-medium text-slate-800">
                To: {job.recipientEmail}
              </span>

              <div className="flex shrink-0 items-center gap-2">
                {tab === 'scheduled' && <TimeBadge label={formatTime(job.scheduledAt)} />}
                <StatusBadge status={job.status} />
              </div>

              <span className="min-w-0 flex-1 truncate text-sm text-slate-600">
                <span className="font-semibold text-slate-800">{job.subject}</span>
                <span className="text-slate-400">
                  {' '}
                  -{' '}
                  {tab === 'scheduled'
                    ? `Scheduled for ${formatTime(job.scheduledAt)}`
                    : job.sentAt
                    ? `Sent ${formatTime(job.sentAt)}`
                    : job.error || 'Delivery failed'}
                </span>
              </span>

              <Star className="h-4 w-4 shrink-0 text-slate-300 hover:text-amber-400" />
            </div>
          ))}
        </div>
      )}

      <EmailDetailModal job={selectedJob} onClose={() => setSelectedJob(null)} />
    </div>
  );
}
