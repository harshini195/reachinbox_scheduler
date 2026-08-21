# ReachInbox Email Scheduler

A production-style email scheduler + dashboard: schedule campaigns via API, throttle and
rate-limit sends with BullMQ + Redis (no cron), send through Ethereal (fake SMTP), and
survive restarts without losing or duplicating jobs.

```
reachinbox-scheduler/
├── backend/     Express + TypeScript API + BullMQ worker (Postgres via Prisma)
└── frontend/    Next.js (App Router) + Tailwind + NextAuth (Google login)
```

---

## 1. Prerequisites

- Node.js 18+
- Docker (recommended, for Redis + Postgres) — or your own local instances
- A Google OAuth Client ID/Secret (console.cloud.google.com → APIs & Services → Credentials)

---

## 2. Backend setup

```bash
cd backend
cp .env.example .env        # then fill in NEXTAUTH_SECRET (see below)
docker compose up -d        # starts Redis (AOF persistence) + Postgres
npm install
npm run prisma:migrate      # creates tables
npm run prisma:generate     # generate Prisma client (auto-run by migrate too)

# two separate processes — API and worker are decoupled on purpose,
# so you can scale/restart them independently
npm run dev:api             # http://localhost:4000
npm run dev:worker          # picks up and processes BullMQ jobs
```

Generate a shared secret once and paste it into **both** `backend/.env` (`NEXTAUTH_SECRET`)
and `frontend/.env.local` (`NEXTAUTH_SECRET`) — they must match exactly:

```bash
openssl rand -base64 32
```

### Ethereal Email (fake SMTP)

No manual signup needed. The dashboard has a **"+ New Ethereal sender"** button that calls
`POST /api/senders/ethereal`, which uses `nodemailer.createTestAccount()` to mint a fresh
Ethereal inbox on the fly and stores its SMTP credentials as a `Sender` row. Create one or
more senders before composing a campaign. Every send response includes an Ethereal preview
URL (visible in the worker logs) where you can view the "delivered" email.

---

## 3. Frontend setup

```bash
cd frontend
cp .env.local.example .env.local   # fill in Google OAuth creds + NEXTAUTH_SECRET (must match backend's)
npm install
npm run dev                         # http://localhost:3000
```

Google Cloud Console → OAuth Client (Web application):
- Authorized redirect URI: `http://localhost:3000/api/auth/callback/google`

Visit `http://localhost:3000`, sign in with Google, and you're redirected to `/dashboard`.

> **Never commit `.env.local` (or `backend/.env`).** Both are already in
> `.gitignore`, but that only protects `git push` — it does nothing if you
> zip or email the whole folder, so double check before sharing the project
> outside git. If real credentials ever leave your machine that way, rotate
> them in Google Cloud Console.

---

## 4. Throughput & rate limiting (delay, concurrency, hourly cap)

This is called out on its own, separate from the architecture diagram below,
because the assignment specifically asks for it to be documented clearly.

**Minimum delay between sends: 2 seconds (`MIN_DELAY_BETWEEN_EMAILS_MS=2000`, configurable).**

How it's enforced: BullMQ's built-in worker **limiter** option —

```ts
new Worker(EMAIL_QUEUE_NAME, processor, {
  connection,
  concurrency: config.workerConcurrency,       // parallel jobs
  limiter: { max: 1, duration: config.minDelayBetweenEmailsMs }, // global throttle
});
```

`limiter: { max: 1, duration: 2000 }` caps the *whole worker* to at most 1 job
start per 2 seconds, no matter how many jobs are running in parallel under
`concurrency`. That's the simplest correct way to "mimic provider throttling"
without hand-rolled `setTimeout`/sleep logic scattered through the send path.
Trade-off: it's a global gate, not per-sender — if you need independent
delays per sender you'd run one worker process per sender, or replace this
with a custom per-sender token-bucket in Redis.

**Emails-per-hour limit: 200/hour PER SENDER by default (`MAX_EMAILS_PER_HOUR_PER_SENDER=200`), configurable.**

This is per-sender, not a single shared cap — every sender gets its own
independent counter (see the Redis key below), so two senders each get their
own 200/hr, not a combined pool of 200 split between them.

How it's enforced, in two layers:

1. **At creation time** (`scheduler.service.ts`) — every recipient in a
   campaign is pre-assigned a `scheduledAt` timestamp that already respects
   `hourlyLimit`: once a window fills up, subsequent recipients roll into the
   next hour, in order. This is what keeps a 1000+ recipient campaign from
   dumping 1000 jobs due at the same instant.
2. **At send time, authoritatively** (`queue/rateLimiter.ts`) — a **Redis
   `INCR`** keyed by `ratelimit:{senderId}:{UTC-hour}` is checked immediately
   before each send. `INCR`/`EXPIRE` are atomic Redis operations, so this
   holds even with several worker *processes* or *instances* running at once
   — nothing is counted in-memory. This layer is the real safety net for
   edge cases the pre-spread can't see, e.g. two separate campaigns sharing
   one sender.

**Where the limit's value comes from** — resolved once, at
`POST /api/campaigns` time (`campaign.controller.ts`), and then stored as
the fixed `Campaign.hourlyLimit` that both the scheduler and the worker read:

```
explicit hourlyLimit in the schedule request
  → else the sender's own standing limit (Sender.hourlyLimit, settable via PATCH /api/senders/:id/limit)
  → else MAX_EMAILS_PER_HOUR_PER_SENDER (the per-sender default, not a shared global cap)
```

Because this is resolved once at creation rather than re-read live inside
the worker, `worker.ts` only ever needs `campaign.hourlyLimit` — you won't
see `sender.hourlyLimit` referenced there directly, it's already baked in.

**When the hourly limit is hit for a job that's actually about to send:**
the job is **never dropped or marked failed**. `tryReserveSlot()` returns
`false`, the row is set to `RESCHEDULED`, and a *new* delayed BullMQ job is
enqueued for the start of the next UTC hour (+ up to 5s random jitter, so a
whole backlog rolling over together doesn't fire in the same millisecond).
Order is preserved as much as possible since everyone in the same backlog
rolls forward by the same one hour.

---

## 5. Architecture overview

```
 ┌────────────┐   POST /api/campaigns    ┌───────────────┐
 │  Next.js   │ ───────────────────────▶ │  Express API  │
 │  Dashboard │                          │   (backend)   │
 └────────────┘ ◀─────────────────────── └───────┬───────┘
   Google OAuth        GET scheduled/sent         │ 1. write rows to Postgres
   (NextAuth)                                      │ 2. enqueue delayed BullMQ jobs
                                                    ▼
                                          ┌───────────────────┐
                                          │   Redis (BullMQ)   │  AOF persistence
                                          └─────────┬──────────┘
                                                     │ delayed job fires
                                                     ▼
                                          ┌───────────────────┐
                                          │   BullMQ Worker    │  concurrency + limiter
                                          │ (separate process) │
                                          └─────────┬──────────┘
                                     check Redis hourly counter, then
                                                     ▼
                                          ┌───────────────────┐
                                          │  Ethereal SMTP     │
                                          └───────────────────┘
```

### How scheduling works (no cron)

1. `POST /api/campaigns` parses the uploaded CSV/TXT for email addresses
   (`src/utils/csvParser.ts`), then calls `computeScheduleTimes()`
   (`src/services/scheduler.service.ts`) to pre-assign every recipient a
   `scheduledAt` timestamp — spacing them by the requested `delayMs` and
   rolling into the next hour whenever the requested `hourlyLimit` would be
   exceeded. This means even a 1000+ recipient campaign scheduled "for now"
   is spread sanely across time immediately, instead of dumping 1000 jobs
   due at the same instant.
2. One `EmailJob` row is written to Postgres per recipient — **this row is
   the source of truth**, not the queue.
3. One BullMQ **delayed job** is added per row (`emailQueue.add(..., { delay })`).
   BullMQ stores delayed jobs in a Redis sorted set and fires them exactly
   when their delay elapses — no polling, no OS/node cron involved anywhere.

### How persistence on restart is handled

- Redis runs with `--appendonly yes` (see `backend/docker-compose.yml`), so
  the delayed-job sorted set survives a Redis restart, not just a Node
  restart. This is the primary mechanism.
- **Defense-in-depth on top of that**: both the API process and the worker
  process run `reconcileScheduledJobs()` (`src/queue/reconcile.ts`) once on
  boot, before doing anything else. It reads every `EmailJob` row still in
  `SCHEDULED` / `RESCHEDULED` / `PROCESSING`, checks whether a live BullMQ
  job actually exists for it, and re-enqueues one (reusing the same
  `bullJobId`, so it's a no-op if the job is already there) if not. This
  covers the case AOF alone doesn't: if Redis's data were ever genuinely
  lost — a wiped volume, a fresh container, anything — those rows would
  otherwise sit forever in Postgres with nothing sending them and nothing
  telling you why.
- The **API process** and the **worker process** are separate. Restarting
  either one does not affect jobs already sitting in Redis — the worker just
  reconnects and keeps consuming from the same queue.
- Because the `EmailJob` row (not the in-memory job) is the source of truth,
  the worker always re-reads current status from Postgres before acting, so
  a restart mid-flight can't "forget" or duplicate work — see idempotency below.
- **Honest edge case**: a row caught in `PROCESSING` at the exact moment of
  a crash — i.e. the SMTP send to Ethereal actually succeeded, but the
  worker died before writing `status: 'SENT'` back to Postgres — will be
  re-enqueued by the reconciliation pass and sent again. There's no
  two-phase commit between "email left our server" and "we recorded that,"
  so this one narrow window is a real, undissolved trade-off rather than
  something fully solved by the current design.

### How rate limiting & concurrency are implemented

Full write-up — the configured delay value, the limiter/Redis-counter
mechanism, and the trade-offs — is in **section 4 above**. Quick summary
table for the remaining pieces:

| Requirement | Implementation |
|---|---|
| **Worker concurrency** | `Worker(..., { concurrency: WORKER_CONCURRENCY })` — configurable via env, default `5`. |
| **1000+ emails at once** | Handled at *creation* time by `computeScheduleTimes()` (pre-spread across hour windows respecting `delayMs`/`hourlyLimit`) and again at *send* time by the Redis counter as a safety net (e.g. two campaigns sharing one sender). |
| **Idempotency** | Each `EmailJob.id` is used as the **BullMQ `jobId`** — BullMQ refuses to create a second job with an id that already exists, so re-submitting the same schedule request can't double-enqueue. As a second layer, the worker checks `status === 'SENT'` in Postgres before sending anything, so even an at-least-once redelivery from Redis can't cause a duplicate send. |

---

## 6. Feature checklist

### Backend
- [x] API to accept email scheduling requests (`POST /api/campaigns`, multipart: subject, body, senderId, startTime, delayMs, hourlyLimit, leads file)
- [x] Requests stored in Postgres (Prisma: `User`, `Sender`, `Campaign`, `EmailJob`)
- [x] Scheduling via BullMQ delayed jobs — **no cron** anywhere
- [x] Multiple senders via Ethereal SMTP (`POST /api/senders/ethereal`, `GET /api/senders`)
- [x] Survives restarts: Redis AOF persistence + Postgres as source of truth + boot-time reconciliation pass (`reconcileScheduledJobs()`) that re-enqueues any row missing a live queue job
- [x] No duplicate/restarted-from-scratch sends after restart
- [x] Configurable worker concurrency (`WORKER_CONCURRENCY`)
- [x] Configurable minimum delay between sends (`MIN_DELAY_BETWEEN_EMAILS_MS`, BullMQ limiter)
- [x] Configurable emails/hour limit — **per sender** (each sender has its own independent counter, not a shared pool), three-tier: campaign override > `Sender.hourlyLimit` (persistent, editable) > `MAX_EMAILS_PER_HOUR_PER_SENDER` default
- [x] Redis-backed rate counters (safe across multiple worker instances)
- [x] Rate-limited jobs are rescheduled into the next hour window, never dropped
- [x] Defined behavior for 1000+ emails scheduled at once
- [x] Idempotent — same email never sent twice (`jobId` de-dupe + DB status check)
- [x] `GET /api/emails/scheduled`, `GET /api/emails/sent`

### Frontend
- [x] Real Google OAuth login (NextAuth, no mock) → redirects to `/dashboard`
- [x] Header shows name, email, avatar, and Logout
- [x] Tabs: Scheduled Emails / Sent Emails
- [x] "Compose New Email" primary action → modal
- [x] Compose: subject, body, CSV/TXT upload with live detected-recipient count, sender picker (+ create new Ethereal sender inline), start time, delay, hourly limit
- [x] Scheduled table: email, subject, scheduled time, status, loading + empty states
- [x] Sent table: email, subject, sent time, status (sent/failed), loading + empty states
- [x] Reusable UI kit (`components/ui`: Button, Input, Textarea, Select, Modal, Badge, EmptyState, Spinner, Toast)
- [x] Typed API responses/props throughout (`lib/types.ts`)
- [x] Basic error handling via toasts

---

## 7. What's been verified vs. what still needs a fresh-clone check

Traced against the actual code (not just described from memory) before this
README was finalized:

| Claim | Status |
|---|---|
| Redis AOF actually enabled | ✅ `command: redis-server --appendonly yes` in `docker-compose.yml` |
| BullMQ `jobId` really uses `EmailJob.id` | ✅ `campaign.controller.ts`: `jobId: job.id` where `job` is the created Postgres row |
| Worker checks `status === 'SENT'` before sending | ✅ `queue/worker.ts`, guards against re-sending an already-sent row |
| Rate-limit Redis counter is atomic | ✅ `queue/rateLimiter.ts` uses `INCR` (atomic) with a `DECR` giveback if over limit |
| Restart doesn't lose/orphan scheduled work | ✅ now backed by both Redis AOF *and* the boot-time reconciliation pass added in this update (`queue/reconcile.ts`) |
| Restart can never cause a **duplicate** send | ⚠️ true in the normal case; one narrow exception documented above (a crash exactly between SMTP success and the `SENT` DB write) |
| Full `npm install` → `prisma:generate` → `prisma:migrate` on a clean checkout | ❌ **not run end-to-end in this environment** — this sandbox's network policy blocks the Prisma engine binary download (`binaries.prisma.sh`), so `npx prisma generate` fails here specifically. This is a sandbox restriction, not a code issue, but it means I could not compile/typecheck the final backend myself. **Run this yourself before submitting**, exactly as the assignment expects reviewers to. |
| Google OAuth works from a fresh environment | ❌ not independently re-tested here — depends on your real Google Cloud credentials, which I don't have |
| Ethereal account creation works without manual SMTP entry | ✅ code path traced (`nodemailer.createTestAccount()` in the ethereal-sender route), but not executed live here |

---

## 8. Trade-offs / notes

- **Auth bridging**: Google OAuth itself is handled entirely by NextAuth on the frontend
  (no OAuth logic duplicated in the backend). On every session read, the frontend mints a
  short-lived JWT signed with `NEXTAUTH_SECRET`, sent as `Authorization: Bearer <token>` to
  the backend, which verifies it with the same secret and upserts a local `User` row. This
  avoids re-implementing Google's OAuth dance server-side while still giving the backend a
  real, database-backed user to scope campaigns to.
- **Rate limiting** is enforced by UTC-hour buckets rather than a rolling 60-minute window
  for simplicity; a rolling window (e.g. Redis sorted sets with per-send timestamps) would
  be a natural follow-up for stricter fairness at hour boundaries.
- **CSV parsing** is intentionally format-agnostic (regex-extracts any email-looking token
  from the file) so it works whether the upload is a strict CSV, a one-per-line list, or a
  messy export with extra columns.
