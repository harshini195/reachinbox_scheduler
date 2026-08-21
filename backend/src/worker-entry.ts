import { startWorker } from './queue/worker';
import { logger } from './utils/logger';
import { reconcileScheduledJobs } from './queue/reconcile';

async function main() {
  // Same defense-in-depth pass as the API process - whichever process boots
  // first after an outage should be the one to catch orphaned rows.
  await reconcileScheduledJobs();

  const worker = startWorker();
  logger.info(`Email worker started (concurrency handled by BullMQ)`);

  async function shutdown(signal: string) {
    logger.info(`Received ${signal}, closing worker gracefully...`);
    await worker.close();
    process.exit(0);
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  logger.error('Fatal error during worker startup', err);
  process.exit(1);
});
