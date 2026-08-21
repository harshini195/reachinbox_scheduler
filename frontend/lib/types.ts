export type EmailStatus = 'SCHEDULED' | 'PROCESSING' | 'SENT' | 'FAILED' | 'RESCHEDULED';
export type TabKey = 'scheduled' | 'sent';

export interface EmailAttachment {
  filename: string;
  contentType: string;
  size: number;
  dataBase64?: string;
}

export interface EmailJob {
  id: string;
  recipientEmail: string;
  subject: string;
  body: string;
  scheduledAt: string;
  sentAt: string | null;
  status: EmailStatus;
  error?: string | null;
  campaign: {
    subject: string;
    sender?: { email: string };
    attachments?: EmailAttachment[] | null;
  };
}

export interface Sender {
  id: string;
  name: string;
  email: string;
  hourlyLimit: number | null;
}

export interface CreateCampaignResponse {
  campaign: { id: string };
  recipientsDetected: number;
  firstScheduledAt: string;
  lastScheduledAt: string;
}
