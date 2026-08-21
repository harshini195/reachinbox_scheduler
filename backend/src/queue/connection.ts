import IORedis from 'ioredis';
import { config } from '../config/env';

// BullMQ requires this option to be null (it manages retries itself).
export const connection = new IORedis(config.redisUrl, {
  maxRetriesPerRequest: null,
});
