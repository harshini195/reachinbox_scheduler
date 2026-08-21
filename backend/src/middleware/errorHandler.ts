import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

export function errorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  logger.error(err?.message ?? 'Unhandled error', err?.stack);
  res.status(err?.status ?? 500).json({ error: err?.message ?? 'Internal server error' });
}
