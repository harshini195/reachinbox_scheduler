'use client';

import { useEffect, useState } from 'react';
import { Sidebar } from '@/components/Sidebar';
import { EmailListView } from '@/components/EmailListView';
import { ComposePanel } from '@/components/ComposePanel';
import { api } from '@/lib/api';
import type { TabKey } from '@/lib/types';

export default function DashboardPage() {
  const [tab, setTab] = useState<TabKey>('scheduled');
  const [view, setView] = useState<'list' | 'compose'>('list');
  const [refreshKey, setRefreshKey] = useState(0);
  const [scheduledCount, setScheduledCount] = useState(0);
  const [sentCount, setSentCount] = useState(0);

  // Sidebar shows counts for both tabs at once, independent of which list is
  // currently rendered, so we poll both counts here.
  useEffect(() => {
    let cancelled = false;
    async function loadCounts() {
      const [scheduled, sent] = await Promise.allSettled([api.getScheduled(), api.getSent()]);
      if (cancelled) return;
      if (scheduled.status === 'fulfilled') setScheduledCount(scheduled.value.jobs.length);
      if (sent.status === 'fulfilled') setSentCount(sent.value.jobs.length);
    }
    loadCounts();
    const interval = setInterval(loadCounts, 10_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [refreshKey]);

  return (
    <div className="flex min-h-screen">
      <Sidebar
        active={tab}
        onChange={(t) => {
          setTab(t);
          setView('list');
        }}
        onCompose={() => setView('compose')}
        scheduledCount={scheduledCount}
        sentCount={sentCount}
      />

      <main className="flex-1 px-8 py-6">
        {view === 'compose' ? (
          <ComposePanel
            onClose={() => setView('list')}
            onScheduled={() => {
              setTab('scheduled');
              setRefreshKey((k) => k + 1);
            }}
          />
        ) : (
          <EmailListView key={tab} tab={tab} refreshKey={refreshKey} />
        )}
      </main>
    </div>
  );
}
