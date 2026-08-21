import { connection } from './connection';

/**
 * Redis-backed hourly rate limiter, keyed by sender + UTC hour window.
 *
 * Why Redis and not an in-memory counter: the worker may run as multiple
 * processes/instances, and in-memory counters would not be shared across
 * them, letting the true send rate exceed the configured limit. A single
 * Redis INCR is atomic across all worker instances, so the limit holds
 * globally no matter how many worker processes are running.
 */

function hourWindowKey(date: Date): string {
  // e.g. "2026-08-20T14" -> one bucket per UTC hour
  return date.toISOString().slice(0, 13);
}

export function getHourWindowKey(date: Date = new Date()): string {
  return hourWindowKey(date);
}

export function nextHourWindowStart(from: Date = new Date()): Date {
  const next = new Date(from);
  next.setUTCMinutes(0, 0, 0);
  next.setUTCHours(next.getUTCHours() + 1);
  return next;
}

/**
 * Atomically attempts to reserve one send slot for `senderId` in the hour
 * window that `at` falls into. Returns true if the send is allowed to
 * proceed now, false if the sender's hourly limit is already reached for
 * that window (caller should reschedule, never drop, the job).
 */
export async function tryReserveSlot(
  senderId: string,
  limit: number,
  at: Date = new Date()
): Promise<boolean> {
  const key = `ratelimit:${senderId}:${hourWindowKey(at)}`;
  const count = await connection.incr(key);
  if (count === 1) {
    // First increment in this window: set an expiry so old counters don't
    // accumulate forever in Redis (2x the window as a safety margin).
    await connection.expire(key, 3600 * 2);
  }
  if (count > limit) {
    await connection.decr(key); // give the slot back, we didn't use it
    return false;
  }
  return true;
}
