import { Response, NextFunction } from 'express';
import { prisma } from '../db/client';
import { extractEmailsFromCsv } from '../utils/csvParser';
import { computeScheduleTimes } from '../services/scheduler.service';
import { emailQueue } from '../queue/emailQueue';
import { AuthedRequest } from '../middleware/auth.middleware';
import { config } from '../config/env';

export async function createCampaign(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { subject, body, senderId, startTime, delayMs, hourlyLimit } = req.body as Record<
      string,
      string
    >;
    const files = req.files as { [field: string]: Express.Multer.File[] } | undefined;
    const file = files?.leads?.[0];
    const attachmentFiles = files?.attachments ?? [];

    if (!file) {
      return res.status(400).json({ error: 'A CSV/text file of leads is required' });
    }
    if (!subject || !body || !senderId || !startTime) {
      return res
        .status(400)
        .json({ error: 'subject, body, senderId and startTime are required' });
    }

    // Any file type is accepted here (images, txt, pdf, docs, ...) - these
    // ride along as real email attachments, unlike the leads file above.
    const attachments = attachmentFiles.map((f) => ({
      filename: f.originalname,
      contentType: f.mimetype,
      size: f.size,
      dataBase64: f.buffer.toString('base64'),
    }));

    const sender = await prisma.sender.findFirst({
      where: { id: senderId, userId: req.user!.id },
    });
    if (!sender) return res.status(404).json({ error: 'Sender not found' });

    const recipients = extractEmailsFromCsv(file.buffer);
    if (recipients.length === 0) {
      return res.status(400).json({ error: 'No valid email addresses found in the uploaded file' });
    }

    const parsedDelayMs = Math.max(parseInt(delayMs, 10) || config.minDelayBetweenEmailsMs, 0);
    // Priority: explicit per-campaign override > sender's own standing limit
    // > global MAX_EMAILS_PER_HOUR_PER_SENDER default.
    const requestedHourlyLimit = parseInt(hourlyLimit, 10);
    const parsedHourlyLimit = Math.max(
      Number.isFinite(requestedHourlyLimit) && requestedHourlyLimit > 0
        ? requestedHourlyLimit
        : sender.hourlyLimit ?? config.maxEmailsPerHourPerSender,
      1
    );
    const parsedStartTime = new Date(startTime);
    if (Number.isNaN(parsedStartTime.getTime())) {
      return res.status(400).json({ error: 'startTime is not a valid date' });
    }

    const campaign = await prisma.campaign.create({
      data: {
        subject,
        body,
        senderId,
        userId: req.user!.id,
        startTime: parsedStartTime,
        delayMs: parsedDelayMs,
        hourlyLimit: parsedHourlyLimit,
        attachments: attachments.length > 0 ? attachments : undefined,
      },
    });

    // Pre-compute a spread-out send time per recipient (see scheduler.service.ts).
    const scheduleTimes = computeScheduleTimes({
      count: recipients.length,
      startTime: parsedStartTime,
      delayMs: parsedDelayMs,
      hourlyLimit: parsedHourlyLimit,
    });

    // 1) Write rows to Postgres FIRST - the DB is the source of truth.
    await prisma.emailJob.createMany({
      data: recipients.map((email, i) => ({
        campaignId: campaign.id,
        recipientEmail: email,
        subject,
        body,
        scheduledAt: scheduleTimes[i],
      })),
    });

    const createdJobs = await prisma.emailJob.findMany({
      where: { campaignId: campaign.id },
      orderBy: { scheduledAt: 'asc' },
    });

    // 2) Enqueue a BullMQ delayed job per row, using the row's own id as the
    //    BullMQ jobId. BullMQ silently no-ops if a job with that id already
    //    exists, which is what makes re-submitting the same rows idempotent.
    await Promise.all(
      createdJobs.map((job: { id: string; scheduledAt: Date }) => {
        const delay = Math.max(job.scheduledAt.getTime() - Date.now(), 0);
        return emailQueue
          .add(
            'send-email',
            { emailJobId: job.id },
            {
              jobId: job.id,
              delay,
              attempts: 3,
              backoff: { type: 'exponential', delay: 10_000 },
              removeOnComplete: true,
              removeOnFail: false,
            }
          )
          .then(() => prisma.emailJob.update({ where: { id: job.id }, data: { bullJobId: job.id } }));
      })
    );

    res.status(201).json({
      campaign,
      recipientsDetected: recipients.length,
      firstScheduledAt: scheduleTimes[0],
      lastScheduledAt: scheduleTimes[scheduleTimes.length - 1],
    });
  } catch (err) {
    next(err);
  }
}
