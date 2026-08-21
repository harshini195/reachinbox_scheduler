import dotenv from 'dotenv';
dotenv.config();

function num(name: string, fallback: number): number {
  const v = process.env[name];
  return v ? parseInt(v, 10) : fallback;
}

export const config = {
  port: num('PORT', 4000),
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  databaseUrl: process.env.DATABASE_URL || '',
  // Shared secret with the frontend's NextAuth instance. The frontend signs a
  // short-lived JWT with this secret after Google login; the backend verifies it.
  nextAuthSecret: process.env.NEXTAUTH_SECRET || 'dev-secret-change-me',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',

  // ---- Concurrency / throughput (all configurable, nothing hardcoded) ----
  // How many jobs the BullMQ worker processes in parallel.
  workerConcurrency: num('WORKER_CONCURRENCY', 5),
  // Minimum gap enforced by BullMQ's worker limiter between ANY two sends
  // handled by this worker (mimics provider throttling).
  minDelayBetweenEmailsMs: num('MIN_DELAY_BETWEEN_EMAILS_MS', 2000),
  // Default hourly cap per sender, used when a campaign doesn't override it.
  // Default hourly cap PER SENDER, used when a campaign doesn't override it
  // and the sender has no standing limit of its own set. This is not a
  // global shared cap - every sender gets its own counter (see rateLimiter.ts).
  maxEmailsPerHourPerSender: num('MAX_EMAILS_PER_HOUR_PER_SENDER', 200),
};
