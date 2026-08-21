import { Worker, Job } from 'bullmq';
import { connection } from './connection';
import { EMAIL_QUEUE_NAME, emailQueue, EmailJobData } from './emailQueue';
import { prisma } from '../db/client';
import { sendEmail } from '../services/mailer';
import { tryReserveSlot, nextHourWindowStart } from './rateLimiter';
import { config } from '../config/env';
import { logger } from '../utils/logger';

export function startWorker() {
  const worker = new Worker<EmailJobData>(
    EMAIL_QUEUE_NAME,
    async (job: Job<EmailJobData>) => {
      const { emailJobId } = job.data;

      const emailJob = await prisma.emailJob.findUnique({
        where: { id: emailJobId },
        include: { campaign: { include: { sender: true } } },
      });

      // Row was deleted (e.g. campaign removed) - nothing to do.
      if (!emailJob) {
        logger.warn(`EmailJob ${emailJobId} no longer exists, skipping`);
        return;
      }

      // --- Idempotency guard -------------------------------------------------
      // The DB row is the single source of truth for "has this email already
      // been sent". BullMQ's jobId de-dupes *scheduling*, but this check
      // additionally protects against: manual re-runs, at-least-once delivery
      // after a worker crash mid-job, or a stale job left in Redis.
      if (emailJob.status === 'SENT') {
        logger.info(`EmailJob ${emailJobId} already SENT, skipping (idempotent)`);
        return;
      }

      const sender = emailJob.campaign.sender;
      const hourlyLimit = emailJob.campaign.hourlyLimit ?? config.maxEmailsPerHourPerSender;

      // --- Hourly rate limit (Redis-backed, safe across worker instances) ---
      const allowed = await tryReserveSlot(sender.id, hourlyLimit);

      if (!allowed) {
        // Do NOT drop or fail the job. Push it into the next hour window,
        // preserving order as much as possible via a small random jitter so
        // a whole backlog doesn't fire in the same millisecond.
        const nextWindow = nextHourWindowStart();
        const jitterMs = Math.floor(Math.random() * 5000);
        const newRunAt = new Date(nextWindow.getTime() + jitterMs);
        const delay = Math.max(newRunAt.getTime() - Date.now(), 0);
        const newBullJobId = `${emailJob.id}:${newRunAt.getTime()}`;

        await prisma.emailJob.update({
          where: { id: emailJob.id },
          data: { status: 'RESCHEDULED', scheduledAt: newRunAt, bullJobId: newBullJobId },
        });

        await emailQueue.add(
          'send-email',
          { emailJobId: emailJob.id },
          {
            jobId: newBullJobId, // unique per reschedule -> no collision with the finished job
            delay,
            attempts: 3,
            backoff: { type: 'exponential', delay: 10_000 },
            removeOnComplete: true,
            removeOnFail: false,
          }
        );

        logger.info(
          `Hourly limit (${hourlyLimit}/hr) reached for sender ${sender.id}; ` +
            `rescheduled ${emailJob.id} -> ${newRunAt.toISOString()}`
        );
        return;
      }

      await prisma.emailJob.update({
        where: { id: emailJob.id },
        data: { status: 'PROCESSING' },
      });

      try {
        await sendEmail({
          from: sender.email,
          to: emailJob.recipientEmail,
          subject: emailJob.subject,
          html: emailJob.body,
          smtp: {
            host: sender.smtpHost,
            port: sender.smtpPort,
            user: sender.smtpUser,
            pass: sender.smtpPass,
          },
          attachments: (emailJob.campaign.attachments as any) ?? undefined,
        });

        await prisma.emailJob.update({
          where: { id: emailJob.id },
          data: { status: 'SENT', sentAt: new Date(), error: null },
        });
      } catch (err: any) {
        await prisma.emailJob.update({
          where: { id: emailJob.id },
          data: {
            status: 'FAILED',
            error: String(err?.message ?? 'Unknown error').slice(0, 500),
            attempts: { increment: 1 },
          },
        });
        // Re-throw so BullMQ applies its own attempts/backoff policy.
        throw err;
      }
    },
    {
      connection,
      // ---- Concurrency: how many jobs this worker processes in parallel ----
      concurrency: config.workerConcurrency,
      // ---- Minimum delay between sends -------------------------------------
      // BullMQ's built-in limiter throttles the whole worker to at most
      // `max` jobs per `duration` ms, globally, regardless of concurrency.
      // With max=1 this guarantees a minimum gap between any two sends this
      // worker performs - the simplest, safest way to "mimic provider
      // throttling" without hand-rolled timers.
      limiter: {
        max: 1,
        duration: config.minDelayBetweenEmailsMs,
      },
    }
  );

  worker.on('completed', (job) => logger.info(`Job ${job.id} completed`));
  worker.on('failed', (job, err) => logger.error(`Job ${job?.id} failed: ${err.message}`));
  worker.on('error', (err) => logger.error('Worker error', err));

  return worker;
}
