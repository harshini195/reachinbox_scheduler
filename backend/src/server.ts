import { app } from './app';
import { config } from './config/env';
import { logger } from './utils/logger';
import { reconcileScheduledJobs } from './queue/reconcile';

async function main() {
  // Defense-in-depth: make sure every pending EmailJob row still has a live
  // BullMQ job before we start serving traffic. See queue/reconcile.ts.
  await reconcileScheduledJobs();

  app.listen(config.port, () => {
    logger.info(`API server listening on port ${config.port}`);
  });
}

main().catch((err) => {
  logger.error('Fatal error during startup', err);
  process.exit(1);
});
