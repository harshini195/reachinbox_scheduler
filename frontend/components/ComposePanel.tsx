'use client';

import { useEffect, useRef, useState, KeyboardEvent } from 'react';
import { useSession } from 'next-auth/react';
import {
  ArrowLeft,
  Paperclip,
  Clock,
  ChevronDown,
  Upload,
  X,
  Undo2,
  Redo2,
  Type,
  Bold,
  Italic,
  Underline,
  AlignCenter,
  ChevronsUpDown,
  ListOrdered,
  List,
  Indent,
  Outdent,
  Quote,
  AlignLeft,
  Strikethrough,
  FileText,
  Image as ImageIcon,
} from 'lucide-react';
import { api } from '@/lib/api';
import type { Sender } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Spinner } from '@/components/ui/Spinner';
import { useToast } from '@/components/ui/Toast';
import { SendLaterPopover } from '@/components/SendLaterPopover';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const EMAIL_RE = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

// A few example addresses for quickly testing the flow without typing or
// preparing a CSV every time. Ethereal never actually delivers, so these
// are safe placeholders, not real inboxes.
const QUICK_ADD_RECIPIENTS = [
  'alex.morgan@gmail.com',
  'priya.sharma@gmail.com',
  'daniel.lee@gmail.com',
  'sofia.rossi@gmail.com',
];

function extractEmails(text: string): string[] {
  return Array.from(new Set(text.match(EMAIL_RE) ?? []));
}

export function ComposePanel({ onClose, onScheduled }: { onClose: () => void; onScheduled: () => void }) {
  const { showToast } = useToast();
  const { data: session } = useSession();

  const [senders, setSenders] = useState<Sender[]>([]);
  const [sendersLoading, setSendersLoading] = useState(true);
  const [senderId, setSenderId] = useState('');
  const [creatingSender, setCreatingSender] = useState(false);
  const [defaultHourlyLimit, setDefaultHourlyLimit] = useState<number | null>(null);

  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');

  // Single source of truth for who the email goes to, regardless of whether
  // an address was typed by hand or came from an uploaded file. Whatever is
  // in this list is exactly what gets sent to the backend.
  const [recipients, setRecipients] = useState<string[]>([]);
  const [toInput, setToInput] = useState('');
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Real email attachments (images, txt, pdf, docs, ...) that actually ride
  // along with the sent email - separate from the leads file above, which is
  // only ever a list of recipient addresses.
  const [attachments, setAttachments] = useState<File[]>([]);
  const attachmentsInputRef = useRef<HTMLInputElement>(null);
  const MAX_ATTACHMENTS = 5;
  const MAX_ATTACHMENT_MB = 10;

  const [delaySeconds, setDelaySeconds] = useState('');
  const [hourlyLimit, setHourlyLimit] = useState('');
  const [startTime, setStartTime] = useState<Date | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);

  const [submitting, setSubmitting] = useState(false);

  const selectedSender = senders.find((s) => s.id === senderId) ?? null;

  useEffect(() => {
    (async () => {
      try {
        const { senders } = await api.getSenders();
        setSenders(senders);
        if (senders.length > 0) setSenderId(senders[0].id);
      } catch (e: any) {
        showToast(e.message, 'error');
      } finally {
        setSendersLoading(false);
      }
    })();
    (async () => {
      try {
        const { defaultHourlyLimit } = await api.getConfig();
        setDefaultHourlyLimit(defaultHourlyLimit);
      } catch {
        // Non-critical - the input just falls back to a generic placeholder.
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreateSender() {
    setCreatingSender(true);
    try {
      // Ethereal senders are fake SMTP test accounts (the assignment
      // requires Ethereal, not real Gmail sending) - but we label the
      // sender with the logged-in user's name so it's clear it's "you"
      // sending, even though delivery is simulated.
      const { sender } = await api.createEtherealSender(session?.user?.name ?? undefined);
      setSenders((prev) => [...prev, sender]);
      setSenderId(sender.id);
      showToast(`Created sender ${sender.email}`);
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setCreatingSender(false);
    }
  }

  async function handleEditSenderLimit() {
    if (!selectedSender) return;
    const input = window.prompt(
      `Standing hourly limit for ${selectedSender.email} (blank = use account default of ${
        defaultHourlyLimit ?? '…'
      }/hr):`,
      selectedSender.hourlyLimit != null ? String(selectedSender.hourlyLimit) : ''
    );
    if (input === null) return; // cancelled
    const trimmed = input.trim();
    const next = trimmed === '' ? null : Math.max(parseInt(trimmed, 10) || 0, 1);
    try {
      const { sender } = await api.updateSenderLimit(selectedSender.id, next);
      setSenders((prev) => prev.map((s) => (s.id === sender.id ? sender : s)));
      showToast(
        next === null
          ? `${sender.email} now uses the account default limit`
          : `${sender.email}'s standing limit set to ${next}/hr`
      );
    } catch (e: any) {
      showToast(e.message, 'error');
    }
  }

  function addRecipients(emails: string[]) {
    if (emails.length === 0) return;
    setRecipients((prev) => Array.from(new Set([...prev, ...emails])));
  }

  function removeRecipient(email: string) {
    setRecipients((prev) => prev.filter((e) => e !== email));
  }

  // Commits whatever is currently typed in the "To" box as recipient chips.
  // Handles a single address, or several pasted/typed at once separated by
  // spaces/commas/newlines.
  function commitToInput() {
    const emails = extractEmails(toInput);
    if (emails.length > 0) {
      addRecipients(emails);
      setToInput('');
    }
  }

  function handleToKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter' || e.key === ',' || e.key === ' ' || e.key === 'Tab') {
      if (extractEmails(toInput).length > 0) {
        e.preventDefault();
        commitToInput();
      }
    } else if (e.key === 'Backspace' && toInput === '' && recipients.length > 0) {
      removeRecipient(recipients[recipients.length - 1]);
    }
  }

  async function handleFileChange(f: File | null) {
    if (!f) return;
    const text = await f.text();
    const emails = extractEmails(text);
    if (emails.length === 0) {
      showToast('No valid email addresses found in that file', 'error');
      return;
    }
    addRecipients(emails);
    setUploadedFileName(f.name);
    showToast(`Added ${emails.length} recipient(s) from ${f.name}`);
  }

  function addAttachments(files: FileList | null) {
    if (!files || files.length === 0) return;
    const incoming = Array.from(files);
    const tooBig = incoming.filter((f) => f.size > MAX_ATTACHMENT_MB * 1024 * 1024);
    if (tooBig.length > 0) {
      showToast(`${tooBig[0].name} is over ${MAX_ATTACHMENT_MB}MB`, 'error');
    }
    const ok = incoming.filter((f) => f.size <= MAX_ATTACHMENT_MB * 1024 * 1024);
    setAttachments((prev) => {
      const merged = [...prev, ...ok].slice(0, MAX_ATTACHMENTS);
      if (prev.length + ok.length > MAX_ATTACHMENTS) {
        showToast(`Only the first ${MAX_ATTACHMENTS} attachments were kept`, 'error');
      }
      return merged;
    });
  }

  function removeAttachment(name: string) {
    setAttachments((prev) => prev.filter((f) => f.name !== name));
  }

  const canSubmit = !!subject && !!senderId && recipients.length > 0 && !submitting;

  async function handleSubmit() {
    commitToInput();
    if (recipients.length === 0 || !subject || !senderId) return;
    setSubmitting(true);
    try {
      // Build the leads file the backend expects from the recipient list
      // exactly as shown on screen, so adding/removing chips here always
      // matches who actually gets emailed.
      const leadsBlob = new Blob([recipients.join('\n')], { type: 'text/plain' });
      const leadsFile = new File([leadsBlob], 'recipients.txt', { type: 'text/plain' });

      const formData = new FormData();
      formData.append('subject', subject);
      formData.append('body', body);
      formData.append('senderId', senderId);
      formData.append('startTime', (startTime ?? new Date()).toISOString());
      formData.append('delayMs', String((parseInt(delaySeconds, 10) || 0) * 1000));
      // Leave hourlyLimit unset if the user didn't type one, so the backend
      // falls back to the sender's own standing limit (or the global
      // default) instead of silently overriding it with a guess.
      if (hourlyLimit.trim() !== '') {
        formData.append('hourlyLimit', String(parseInt(hourlyLimit, 10)));
      }
      formData.append('leads', leadsFile);
      attachments.forEach((f) => formData.append('attachments', f));

      const result = await api.createCampaign(formData);
      showToast(`Scheduled ${result.recipientsDetected} emails successfully`);
      onScheduled();
      onClose();
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button onClick={onClose} className="text-slate-500 hover:text-slate-700" aria-label="Back">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="text-xl font-medium text-slate-800">Compose New Email</h1>
        </div>

        <div className="flex items-center gap-4">
          <button
            onClick={() => attachmentsInputRef.current?.click()}
            className="relative text-brand-600 hover:text-brand-700"
            aria-label="Attach files to this email"
            title="Attach files (images, PDFs, docs...)"
          >
            <Paperclip className="h-5 w-5" />
            {attachments.length > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-brand-600 text-[9px] font-semibold text-white">
                {attachments.length}
              </span>
            )}
          </button>

          <div className="relative">
            <button
              onClick={() => setPickerOpen((v) => !v)}
              className="text-brand-600 hover:text-brand-700"
              aria-label="Schedule send time"
            >
              <Clock className="h-5 w-5" />
            </button>
            {pickerOpen && (
              <SendLaterPopover
                onCancel={() => setPickerOpen(false)}
                onPick={(d) => {
                  setStartTime(d);
                  setPickerOpen(false);
                }}
              />
            )}
          </div>

          <Button variant="outline" onClick={handleSubmit} disabled={!canSubmit}>
            {submitting ? (
              <Spinner className="h-4 w-4 border-brand-300 border-t-brand-600" />
            ) : startTime ? (
              'Send Later'
            ) : (
              'Send'
            )}
          </Button>
        </div>
      </div>

      <div className="space-y-0 divide-y divide-slate-100 border-b border-slate-100">
        <div className="flex items-center gap-4 py-3">
          <label className="w-32 shrink-0 text-sm text-slate-500">From</label>
          <div className="relative flex-1">
            <select
              value={senderId}
              onChange={(e) => setSenderId(e.target.value)}
              className="w-full max-w-xs appearance-none rounded-lg bg-slate-100 px-3.5 py-2 pr-8 text-sm text-slate-700 focus:outline-none focus:ring-1 focus:ring-brand-400"
            >
              {sendersLoading && <option>Loading senders…</option>}
              {!sendersLoading && senders.length === 0 && <option value="">No senders yet</option>}
              {senders.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name && s.name !== s.email ? `${s.name} — ${s.email}` : s.email}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>
          <button
            type="button"
            disabled={creatingSender}
            onClick={handleCreateSender}
            className="text-xs font-medium text-brand-600 hover:text-brand-700 disabled:opacity-50"
          >
            {creatingSender ? 'Creating…' : '+ New sender'}
          </button>
          {selectedSender && (
            <button
              type="button"
              onClick={handleEditSenderLimit}
              className="text-xs font-medium text-slate-400 hover:text-brand-600"
              title="Set this sender's standing hourly limit"
            >
              Edit limit
            </button>
          )}
        </div>

        <div className="flex items-start gap-4 py-3">
          <label className="mt-1.5 w-32 shrink-0 text-sm text-slate-500">To</label>
          <div className="flex flex-1 flex-wrap items-center gap-2">
            {recipients.map((email) => (
              <span
                key={email}
                className="flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-xs font-medium text-brand-700"
              >
                {email}
                <button
                  onClick={() => removeRecipient(email)}
                  aria-label={`Remove ${email}`}
                  className="text-brand-500 hover:text-brand-800"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <input
              value={toInput}
              onChange={(e) => setToInput(e.target.value)}
              onKeyDown={handleToKeyDown}
              onPaste={(e) => {
                const pasted = e.clipboardData.getData('text');
                const emails = extractEmails(pasted);
                if (emails.length > 1) {
                  e.preventDefault();
                  addRecipients(emails);
                }
              }}
              onBlur={commitToInput}
              placeholder={recipients.length === 0 ? 'recipient@example.com' : 'Add another…'}
              className="min-w-[160px] flex-1 bg-transparent py-1 text-sm text-slate-700 placeholder:text-slate-300 focus:outline-none"
            />
          </div>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="mt-1.5 flex shrink-0 items-center gap-1.5 text-sm font-medium text-brand-600 hover:text-brand-700"
          >
            <Upload className="h-4 w-4" />
            Upload List
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.txt"
            className="hidden"
            onChange={(e) => {
              handleFileChange(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
          />
        </div>

        {(() => {
          const remaining = QUICK_ADD_RECIPIENTS.filter((e) => !recipients.includes(e));
          if (remaining.length === 0) return null;
          return (
            <div className="flex flex-wrap items-center gap-2 pb-3 pl-36">
              <span className="text-xs text-slate-400">Quick add:</span>
              {remaining.map((email) => (
                <button
                  key={email}
                  onClick={() => addRecipients([email])}
                  className="rounded-full border border-dashed border-slate-200 px-2.5 py-0.5 text-xs text-slate-500 hover:border-brand-300 hover:text-brand-600"
                >
                  + {email}
                </button>
              ))}
              {remaining.length > 1 && (
                <button
                  onClick={() => addRecipients(remaining)}
                  className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-600 hover:border-brand-300 hover:bg-brand-100"
                >
                  + Add all {remaining.length}
                </button>
              )}
            </div>
          );
        })()}

        <div className="flex items-center gap-4 py-3">
          <label className="w-32 shrink-0 text-sm text-slate-500">Subject</label>
          <input
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject"
            className="flex-1 bg-transparent text-sm text-slate-700 placeholder:text-slate-300 focus:outline-none"
          />
        </div>
      </div>

      <div className="flex items-center gap-8 py-4">
        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-500">Delay between 2 emails</span>
          <div className="flex items-center gap-1.5">
            <input
              value={delaySeconds}
              onChange={(e) => setDelaySeconds(e.target.value.replace(/\D/g, ''))}
              placeholder="00"
              className="w-14 rounded-lg border border-slate-200 px-2 py-1.5 text-center text-sm text-slate-700 placeholder:text-slate-300 focus:outline-none focus:ring-1 focus:ring-brand-400"
            />
            <span className="text-xs text-slate-400">sec</span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-slate-500">Hourly Limit</span>
          <div className="flex items-center gap-1.5">
            <input
              value={hourlyLimit}
              onChange={(e) => setHourlyLimit(e.target.value.replace(/\D/g, ''))}
              placeholder={
                selectedSender?.hourlyLimit != null
                  ? String(selectedSender.hourlyLimit)
                  : defaultHourlyLimit != null
                  ? String(defaultHourlyLimit)
                  : '—'
              }
              className="w-14 rounded-lg border border-slate-200 px-2 py-1.5 text-center text-sm text-slate-700 placeholder:text-slate-300 focus:outline-none focus:ring-1 focus:ring-brand-400"
            />
            <span className="text-xs text-slate-400">emails/hr</span>
          </div>
        </div>
        {selectedSender && (
          <span className="text-xs text-slate-400">
            {hourlyLimit.trim() !== ''
              ? selectedSender.hourlyLimit != null
                ? `Overriding ${selectedSender.email}'s standing limit of ${selectedSender.hourlyLimit}/hr for this campaign`
                : `Using ${hourlyLimit}/hr for this campaign only (this sender has no standing limit)`
              : selectedSender.hourlyLimit != null
              ? `Using ${selectedSender.email}'s standing limit of ${selectedSender.hourlyLimit}/hr`
              : defaultHourlyLimit != null
              ? `Using the account default of ${defaultHourlyLimit}/hr`
              : 'Using the account default limit'}
          </span>
        )}
        {startTime && (
          <span className="text-xs text-slate-400">
            Scheduled for {startTime.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
          </span>
        )}
      </div>

      <div className="rounded-2xl bg-slate-50 p-4">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Type Your Reply…"
          rows={4}
          className="w-full resize-none bg-transparent text-sm text-slate-700 placeholder:text-slate-400 focus:outline-none"
        />

        <div className="mt-3 inline-flex flex-wrap items-center gap-3 rounded-full bg-white px-4 py-2.5 text-slate-400 shadow-sm">
          <Undo2 className="h-4 w-4" />
          <Redo2 className="h-4 w-4" />
          <span className="h-4 w-px bg-slate-200" />
          <span className="flex items-center gap-0.5">
            <Type className="h-4 w-4" />
            <ChevronsUpDown className="h-3 w-3" />
          </span>
          <Bold className="h-4 w-4" />
          <Italic className="h-4 w-4" />
          <Underline className="h-4 w-4" />
          <span className="h-4 w-px bg-slate-200" />
          <AlignLeft className="h-4 w-4" />
          <AlignCenter className="h-4 w-4" />
          <span className="h-4 w-px bg-slate-200" />
          <ListOrdered className="h-4 w-4" />
          <List className="h-4 w-4" />
          <Indent className="h-4 w-4" />
          <Outdent className="h-4 w-4" />
          <Quote className="h-4 w-4" />
          <Strikethrough className="h-4 w-4" />
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {recipients.length > 0 && (
            <div className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs text-slate-600 shadow-sm">
              <Paperclip className="h-3.5 w-3.5 text-slate-400" />
              {uploadedFileName ?? 'Recipients'}
              <span className="text-slate-400">
                · {recipients.length} recipient{recipients.length === 1 ? '' : 's'}
              </span>
            </div>
          )}

          {attachments.map((f) => (
            <span
              key={f.name}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs text-slate-600 shadow-sm"
            >
              {f.type.startsWith('image/') ? (
                <ImageIcon className="h-3.5 w-3.5 text-slate-400" />
              ) : (
                <FileText className="h-3.5 w-3.5 text-slate-400" />
              )}
              {f.name}
              <span className="text-slate-400">{formatBytes(f.size)}</span>
              <button
                onClick={() => removeAttachment(f.name)}
                aria-label={`Remove ${f.name}`}
                className="text-slate-400 hover:text-slate-700"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}

          <button
            onClick={() => attachmentsInputRef.current?.click()}
            disabled={attachments.length >= MAX_ATTACHMENTS}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-xs font-medium text-slate-500 hover:border-brand-300 hover:text-brand-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Paperclip className="h-3.5 w-3.5" />
            Attach files
          </button>
          <input
            ref={attachmentsInputRef}
            type="file"
            multiple
            accept="image/*,.txt,.pdf,.doc,.docx,.xls,.xlsx,.csv,.zip"
            className="hidden"
            onChange={(e) => {
              addAttachments(e.target.files);
              e.target.value = '';
            }}
          />
        </div>
        <p className="mt-2 text-[11px] text-slate-400">
          Images, PDFs, docs, spreadsheets, text and zip files - up to {MAX_ATTACHMENTS} files, {MAX_ATTACHMENT_MB}MB each.
        </p>
      </div>
    </div>
  );
}
