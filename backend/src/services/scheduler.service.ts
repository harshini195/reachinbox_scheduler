/**
 * Pre-computes a send time for every recipient in a campaign, honoring:
 *  - the requested minimum delay between consecutive emails (delayMs)
 *  - the requested hourly cap (hourlyLimit) for the sender
 *
 * This is what makes "1000+ emails scheduled for the same time" behave
 * sanely: instead of enqueuing 1000 jobs all due "now" and hammering the
 * hourly limit, we spread them out up front. The Redis-backed rate limiter
 * in the worker is a second, authoritative safety net for edge cases (e.g.
 * clock drift, or two campaigns sharing one sender).
 */
export function computeScheduleTimes({
  count,
  startTime,
  delayMs,
  hourlyLimit,
}: {
  count: number;
  startTime: Date;
  delayMs: number;
  hourlyLimit: number;
}): Date[] {
  const times: Date[] = [];

  let current = new Date(startTime);
  let windowStart = new Date(current);
  let sentInWindow = 0;

  for (let i = 0; i < count; i++) {
    // Roll into a new hour window if we've drifted past the current one.
    if (current.getTime() - windowStart.getTime() >= 3_600_000) {
      windowStart = new Date(current);
      sentInWindow = 0;
    }

    // Hourly cap reached for this window -> jump straight to the next hour,
    // preserving relative order of recipients.
    if (sentInWindow >= hourlyLimit) {
      windowStart = new Date(windowStart.getTime() + 3_600_000);
      current = new Date(windowStart);
      sentInWindow = 0;
    }

    times.push(new Date(current));
    sentInWindow++;
    current = new Date(current.getTime() + delayMs);
  }

  return times;
}
