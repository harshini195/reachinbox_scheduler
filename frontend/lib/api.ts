'use client';

import { getSession } from 'next-auth/react';
import type { EmailJob, Sender, CreateCampaignResponse } from './types';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

async function authedFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const session = await getSession();
  const token = (session as any)?.backendToken as string | undefined;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `Request failed (${res.status})`);
  }

  return res.json() as Promise<T>;
}

export const api = {
  getConfig: () => authedFetch<{ defaultHourlyLimit: number }>('/api/config'),

  getSenders: () => authedFetch<{ senders: Sender[] }>('/api/senders'),

  createEtherealSender: (name?: string, hourlyLimit?: number) =>
    authedFetch<{ sender: Sender }>('/api/senders/ethereal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, hourlyLimit }),
    }),

  updateSenderLimit: (senderId: string, hourlyLimit: number | null) =>
    authedFetch<{ sender: Sender }>(`/api/senders/${senderId}/limit`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hourlyLimit }),
    }),

  getScheduled: () => authedFetch<{ jobs: EmailJob[] }>('/api/emails/scheduled'),

  getSent: () => authedFetch<{ jobs: EmailJob[] }>('/api/emails/sent'),

  createCampaign: (formData: FormData) =>
    authedFetch<CreateCampaignResponse>('/api/campaigns', {
      method: 'POST',
      body: formData,
    }),
};
