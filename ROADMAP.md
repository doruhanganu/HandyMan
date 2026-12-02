# Roadmap

The core of the project is the **marketplace engine**: search, routing, booking, storage and the
simulator that measures them. The web app is the marketplace around it. Every phase ends with
tests, a benchmark where the engine is involved, and a working page in the browser.

## Phase 0: foundation (done)

- Node HTTP server without a framework, JSON API, strict CSP, demo sign-in.
- Journal store: one JSON line per transaction, replay on open, cut-off of an interrupted last
  line, compaction.
- Directory search and lead routing as simple full scans (`shared/matching.js`). They stay as the
  reference implementations for the engine.
- Simulated membership (free, trial, PRO, cancel, resume) as a pure state machine.
- Web app: search, profile, job request, sign-in, professional dashboard, client requests.
- Static checks, unit tests, API tests.

## Phase 1: synthetic marketplace and benchmark harness

- Seeded generator: 20k localities with a realistic size distribution, 100k professionals, 1M job
  requests over 90 days with daily and weekly patterns.
- Behaviour model for professionals: probability and delay of answering a lead, by trade, hour,
  membership and current workload. Deterministic for a seed.
- Benchmark runner (`npm run bench`) recording time, percentiles and peak memory, failing on a
  budget breach; a `--quick` mode.

## Phase 2: storage engine

- Secondary indexes in memory (pros by trade, leads by pro and day, requests by client), rebuilt
  on open, checked against full scans.
- Snapshot plus journal tail, so reopening stays under budget.
- Group commit: concurrent transactions share one write and one fsync; nobody is told "saved"
  before their bytes are on disk. Target ≥ 5,000 transactions/s.
- Crash tests: a child process is killed at random points; every acknowledged write must survive.

## Phase 3: search index

- Grid index over professionals per trade; radius search identical to the full scan.
- Text index over business names and trades: prefix search and one-typo matches, accent-insensitive.
- Target: p99 < 5 ms on 100k professionals.

## Phase 4: routing engine

- Requests collected into short batches and assigned as a min-cost flow: each request needs up to
  k professionals, each professional has remaining daily capacity, edge costs combine distance,
  rating, expected response and recent lead count.
- Brute-force solver for small batches used in property tests: same total cost.
- Caps hold under concurrent requests.
- Target on the 1M replay: Gini ≤ 0.35, median distance ≤ 1.25 × nearest-first.

## Phase 5: marketplace simulator

- Discrete-event simulation over 90 days: requests arrive, leads are sent, professionals answer
  according to the behaviour model, bookings fill calendars.
- Reports per routing policy (nearest-first, greedy fair, batch min-cost flow): time to first
  acceptance p50/p90, unanswered share, Gini, utilisation.
- Target: 1M requests in < 120 s; the same seed always gives the same report.

## Phase 6: booking with travel time

- Working hours, days off, jobs of several hours or days, travel time between consecutive job
  sites.
- Earliest feasible slot for one professional and across all matching ones; naive hour-by-hour
  version as the test oracle.
- Booking as a store transaction; concurrent attempts on the same slot: one wins, the others get a
  clear conflict.
- Target: earliest slot across 100k calendars < 50 ms; zero double bookings in 1,000 concurrent
  attempts.

## Phase 7: server under load

- Load generator in `bench/` with a mixed workload (search, requests, lead answers, bookings).
- Target: 1,000 requests/s on 4 cores with p99 < 100 ms, no errors.

## Phase 8: web app at scale

- Search page with 100k professionals: first paint < 300 ms, text search box, paging and filters.
- Dashboard for professionals with thousands of leads; calendar view for bookings.
- Simulator report page with charts drawn as SVG.
- English and Romanian interface; accessibility pass.

## Phase 9: reputation and listings

- Reviews only from clients whose request was accepted, one per job, with professional replies.
- Claiming an unclaimed listing and removal requests, with a review queue.

## Out of scope

- Real payments, real maps, sending email or SMS, any external API. Payments stay simulated and
  places stay invented.
- Hosting for many users; this is a local, single-machine application.
