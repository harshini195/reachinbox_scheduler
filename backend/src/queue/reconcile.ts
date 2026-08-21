import { emailQueue } from '../queue/emailQueue';
import { prisma } from '../db/client';
import { logger } from '../utils/logger';

/**
 * Defense-in-depth for restart safety.
 *
 * Primary persistence is Redis AOF (see docker-compose.yml) - delayed BullMQ
 * jobs normally survive a restart on their own. This reconciliation pass
 * covers the case AOF alone doesn't: if Redis's data is ever lost (volume
 * wiped, fresh container, disk issue) while Postgres still has EmailJob rows
 * sitting in SCHEDULED/RESCHEDULED/PROCESSING, those rows would otherwise be
 * silently orphaned - never sent, and never flagged - because nothing else
 * checks that a queue job still exists for them.
 *
 * Idempotency is preserved: we reuse each row's existing bullJobId (falling
 * back to the row's own id), so BullMQ simply no-ops if a live job with that
 * id is already present. Safe to call on every boot.
 *
 * Known limitation: a row in PROCESSING could theoretically represent a send
 * that actually completed but crashed before the DB write confirming SENT -
 * re-enqueuing it risks a duplicate send in that narrow window. This is an
 * inherent trade-off of at-least-once processing without a two-phase commit
 * between SMTP send and DB update; not solved here, called out in the README.
 */
export async function reconcileScheduledJobs(): Promise<void> {
  const pending = await prisma.emailJob.findMany({
    where: { status: { in: ['SCHEDULED', 'RESCHEDULED', 'PROCESSING'] } },
  });

  let reEnqueued = 0;

  for (const row of pending) {
    const jobId = row.bullJobId ?? row.id;
    const existing = await emailQueue.getJob(jobId);
    if (existing) continue; // already live in Redis, nothing to do

    const delay = Math.max(row.scheduledAt.getTime() - Date.now(), 0);
    await emailQueue.add(
      'send-email',
      { emailJobId: row.id },
      {
        jobId,
        delay,
        attempts: 3,
        backoff: { type: 'exponential', delay: 10_000 },
        removeOnComplete: true,
        removeOnFail: false,
      }
    );

    if (!row.bullJobId) {
      await prisma.emailJob.update({ where: { id: row.id }, data: { bullJobId: jobId } });
    }
    reEnqueued++;
  }

  if (reEnqueued > 0) {
    logger.warn(
      `[reconcile] re-enqueued ${reEnqueued} EmailJob row(s) that had no live BullMQ job (Redis data was missing/lost)`
    );
  } else {
    logger.info('[reconcile] all pending EmailJob rows already have a live BullMQ job - nothing to do');
  }
}
