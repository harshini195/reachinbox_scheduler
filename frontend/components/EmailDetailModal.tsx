'use client';

import { FileText, Image as ImageIcon, Download } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge, TimeBadge } from '@/components/ui/Badge';
import type { EmailJob } from '@/lib/types';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatFull(iso: string) {
  return new Date(iso).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

export function EmailDetailModal({ job, onClose }: { job: EmailJob | null; onClose: () => void }) {
  const attachments = job?.campaign?.attachments ?? [];

  return (
    <Modal open={!!job} onClose={onClose} title={job?.subject || 'Email'}>
      {job && (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={job.status} />
            {job.status === 'SCHEDULED' || job.status === 'RESCHEDULED' ? (
              <TimeBadge label={`Scheduled ${formatFull(job.scheduledAt)}`} />
            ) : job.sentAt ? (
              <span className="text-xs text-slate-400">Sent {formatFull(job.sentAt)}</span>
            ) : null}
          </div>

          <dl className="space-y-1.5 rounded-lg border border-slate-100 bg-slate-50 p-3 text-xs">
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-slate-400">From</dt>
              <dd className="text-slate-700">{job.campaign?.sender?.email ?? '—'}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-slate-400">To</dt>
              <dd className="text-slate-700">{job.recipientEmail}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-16 shrink-0 text-slate-400">Subject</dt>
              <dd className="text-slate-700">{job.subject}</dd>
            </div>
          </dl>

          {job.error && (
            <p className="rounded-lg border border-red-100 bg-red-50 p-3 text-xs text-red-600">
              {job.error}
            </p>
          )}

          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-400">Body</p>
            <div
              className="max-h-64 overflow-y-auto rounded-lg border border-slate-100 bg-slate-50 p-3 text-sm text-slate-700"
              dangerouslySetInnerHTML={{ __html: job.body || '<em>No content</em>' }}
            />
          </div>

          {attachments.length > 0 && (
            <div>
              <p className="mb-1.5 text-xs font-medium text-slate-400">
                Attachments · {attachments.length}
              </p>
              <div className="space-y-1.5">
                {attachments.map((a) => (
                  <div
                    key={a.filename}
                    className="flex items-center gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs text-slate-600"
                  >
                    {a.contentType?.startsWith('image/') ? (
                      <ImageIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    ) : (
                      <FileText className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    )}
                    <span className="min-w-0 flex-1 truncate">{a.filename}</span>
                    <span className="shrink-0 text-slate-400">{formatBytes(a.size)}</span>
                    {a.dataBase64 && (
                      <a
                        href={`data:${a.contentType};base64,${a.dataBase64}`}
                        download={a.filename}
                        className="shrink-0 text-brand-600 hover:text-brand-700"
                        aria-label={`Download ${a.filename}`}
                      >
                        <Download className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
