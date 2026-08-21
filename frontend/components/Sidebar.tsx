'use client';

import { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import { signOut, useSession } from 'next-auth/react';
import clsx from 'clsx';
import { ChevronDown, Clock, Send, LogOut } from 'lucide-react';
import type { TabKey } from '@/lib/types';

export function Sidebar({
  active,
  onChange,
  onCompose,
  scheduledCount,
  sentCount,
}: {
  active: TabKey;
  onChange: (tab: TabKey) => void;
  onCompose: () => void;
  scheduledCount: number;
  sentCount: number;
}) {
  const { data: session } = useSession();
  const user = session?.user;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <aside className="flex w-72 shrink-0 flex-col border-r border-slate-100 bg-white px-5 py-6">
      <div className="mb-6 text-2xl font-black tracking-tight text-slate-900">Outbox</div>

      <div className="relative mb-4" ref={menuRef}>
        <button
          onClick={() => setMenuOpen((v) => !v)}
          className="flex w-full items-center gap-2.5 rounded-xl px-1 py-1.5 text-left hover:bg-slate-50"
        >
          {user?.image ? (
            <Image src={user.image} alt={user.name ?? 'User avatar'} width={36} height={36} className="rounded-full" />
          ) : (
            <div className="h-9 w-9 rounded-full bg-slate-200" />
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-800">{user?.name ?? 'Loading…'}</p>
            <p className="truncate text-xs text-slate-400">{user?.email}</p>
          </div>
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
        </button>

        {menuOpen && (
          <div className="absolute left-0 right-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-slate-100 bg-white shadow-lg">
            <button
              onClick={() => signOut({ callbackUrl: '/' })}
              className="flex w-full items-center gap-2 px-3 py-2.5 text-sm text-slate-600 hover:bg-slate-50"
            >
              <LogOut className="h-4 w-4" />
              Logout
            </button>
          </div>
        )}
      </div>

      <button
        onClick={onCompose}
        className="mb-6 w-full rounded-full border border-brand-500 py-2.5 text-sm font-medium text-brand-600 transition hover:bg-brand-50"
      >
        Compose
      </button>

      <p className="mb-2 px-2 text-xs font-medium tracking-wide text-slate-400">CORE</p>
      <nav className="space-y-1">
        <button
          onClick={() => onChange('scheduled')}
          className={clsx(
            'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition',
            active === 'scheduled' ? 'bg-brand-50 text-slate-900' : 'text-slate-500 hover:bg-slate-50'
          )}
        >
          <Clock className="h-4 w-4 text-slate-500" />
          <span className="flex-1 text-left">Scheduled</span>
          <span className="text-xs text-slate-400">{scheduledCount}</span>
        </button>
        <button
          onClick={() => onChange('sent')}
          className={clsx(
            'flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition',
            active === 'sent' ? 'bg-brand-50 text-slate-900' : 'text-slate-500 hover:bg-slate-50'
          )}
        >
          <Send className="h-4 w-4 text-slate-500" />
          <span className="flex-1 text-left">Sent</span>
          <span className="text-xs text-slate-400">{sentCount}</span>
        </button>
      </nav>
    </aside>
  );
}
