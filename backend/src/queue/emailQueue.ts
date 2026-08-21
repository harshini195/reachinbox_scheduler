import { Queue } from 'bullmq';
import { connection } from './connection';

export const EMAIL_QUEUE_NAME = 'email-send-queue';

export interface EmailJobData {
  emailJobId: string;
}

// A single shared Queue instance used by both the API process (to enqueue)
// and the worker process (to re-enqueue on reschedule).
export const emailQueue = new Queue<EmailJobData>(EMAIL_QUEUE_NAME, {
  connection,
  defaultJobOptions: {
    // Delayed jobs live in Redis until their time comes, and Redis is
    // configured with AOF persistence (see docker-compose.yml), so a server
    // restart does NOT lose scheduled work.
    removeOnComplete: 1000,
    removeOnFail: false,
  },
});
