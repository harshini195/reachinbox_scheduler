import { Response, NextFunction } from 'express';
import { prisma } from '../db/client';
import { AuthedRequest } from '../middleware/auth.middleware';

export async function listScheduled(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const jobs = await prisma.emailJob.findMany({
      where: {
        campaign: { userId: req.user!.id },
        status: { in: ['SCHEDULED', 'PROCESSING', 'RESCHEDULED'] },
      },
      include: {
        campaign: {
          select: { subject: true, attachments: true, sender: { select: { email: true } } },
        },
      },
      orderBy: { scheduledAt: 'asc' },
      take: 300,
    });
    res.json({ jobs });
  } catch (err) {
    next(err);
  }
}

export async function listSent(req: AuthedRequest, res: Response, next: NextFunction) {
  try {
    const jobs = await prisma.emailJob.findMany({
      where: {
        campaign: { userId: req.user!.id },
        status: { in: ['SENT', 'FAILED'] },
      },
      include: {
        campaign: {
          select: { subject: true, attachments: true, sender: { select: { email: true } } },
        },
      },
      orderBy: [{ sentAt: 'desc' }, { updatedAt: 'desc' }],
      take: 300,
    });
    res.json({ jobs });
  } catch (err) {
    next(err);
  }
}
