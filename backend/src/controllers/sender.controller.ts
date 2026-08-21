import { Response, NextFunction } from 'express';
import nodemailer from 'nodemailer';
import { prisma } from '../db/client';
import { AuthedRequest } from '../middleware/auth.middleware';

/**
 * Creates a brand new Ethereal (fake SMTP) test account and stores it as a
 * Sender the user can pick when composing a campaign. This is how the app
 * supports "multiple senders" without needing real mailbox credentials.
 */
export async function createEtherealSender(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { name, hourlyLimit } = req.body as { name?: string; hourlyLimit?: number | string };
    const testAccount = await nodemailer.createTestAccount();

    const parsedHourlyLimit =
      hourlyLimit !== undefined && hourlyLimit !== null && `${hourlyLimit}`.trim() !== ''
        ? Math.max(parseInt(String(hourlyLimit), 10) || 0, 1)
        : null;

    const sender = await prisma.sender.create({
      data: {
        name: name?.trim() || testAccount.user,
        email: testAccount.user,
        smtpHost: testAccount.smtp.host,
        smtpPort: testAccount.smtp.port,
        smtpUser: testAccount.user,
        smtpPass: testAccount.pass,
        hourlyLimit: parsedHourlyLimit,
        userId: req.user!.id,
      },
    });

    res.status(201).json({ sender });
  } catch (err) {
    next(err);
  }
}

/**
 * Updates a sender's standing hourly rate limit. Passing null/empty clears
 * the override so the sender falls back to MAX_EMAILS_PER_HOUR_PER_SENDER.
 */
export async function updateSenderLimit(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { hourlyLimit } = req.body as { hourlyLimit?: number | string | null };

    const sender = await prisma.sender.findFirst({ where: { id, userId: req.user!.id } });
    if (!sender) return res.status(404).json({ error: 'Sender not found' });

    const parsedHourlyLimit =
      hourlyLimit !== undefined && hourlyLimit !== null && `${hourlyLimit}`.trim() !== ''
        ? Math.max(parseInt(String(hourlyLimit), 10) || 0, 1)
        : null;

    const updated = await prisma.sender.update({
      where: { id },
      data: { hourlyLimit: parsedHourlyLimit },
    });

    res.json({ sender: updated });
  } catch (err) {
    next(err);
  }
}

export async function listSenders(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const senders = await prisma.sender.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ senders });
  } catch (err) {
    next(err);
  }
}
