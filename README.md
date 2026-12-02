# HandyMan

A local-first marketplace for trades professionals (electricians, plumbers, builders and so on),
built around a **marketplace engine**: search, lead routing, booking and a simulator that measures
how well the whole thing works, at the scale of 100k professionals and a million job requests.

Clients search a directory or post a job once; the engine decides which professionals receive it.
Professionals see their leads, accept or decline them, book the work into their calendar and manage
a simulated membership (free, trial, PRO). Everything runs on one machine with Node 22: no
database server, no external services, no npm dependencies. All places, businesses and people are
invented.

## Why the engine is the hard part

Sending each job to "the 5 nearest professionals" is easy and bad: the same few people get every
lead, others get nothing, daily limits break when requests arrive together, clients wait for hours
because the chosen professionals rarely answer, and two clients can book the same morning. The
engine has to:

- search 100k profiles by place, trade and name (with typos) in milliseconds,
- assign requests to professionals as an optimisation problem over batches, with hard rules
  (trade, service radius, daily cap) and a measurable fairness goal,
- book time slots with travel time between job sites, without double bookings under concurrency,
- keep every acknowledged write after a crash while sustaining thousands of writes per second,
- and prove all of this with a simulator that replays 90 days of a synthetic marketplace and
  compares routing policies on the same data.

## Targets

Measured on a 4-core, 16 GB Linux machine with Node 22, on data from the seeded generator.

| Area | Target |
|---|---|
| Synthetic marketplace | Seeded generator: 20k localities, 100k professionals, 1M job requests over 90 days, plus a behaviour model (who answers, how fast, depending on trade, time of day and workload) |
| Search | Geo + text index (business names and trades, prefix and 1-typo matches): p99 < 5 ms on 100k professionals; geo results identical to the full scan in `shared/matching.js` |
| Storage | Group commit: ≥ 5,000 acknowledged transactions/s with fsync on; reopen a 1M-transaction store in < 10 s; 200 random kill tests lose no acknowledged write |
| Routing | Requests assigned in batches as a min-cost flow with caps and fairness costs; same cost as a brute-force solver on small batches; on the 1M replay Gini of leads ≤ 0.35 and median distance ≤ 1.25 × nearest-first |
| Simulation | 90-day discrete-event simulation of 1M requests in < 120 s, reporting time to first acceptance (p50/p90), share of unanswered requests, fairness and utilisation, for each routing policy |
| Booking | Calendars with working hours, days off and travel time between job sites; earliest feasible slot across 100k calendars < 50 ms; zero double bookings in 1,000 concurrent attempts |
| Server | Built-in load generator: 1,000 mixed requests/s on 4 cores with p99 < 100 ms |
| Web app | Search results first paint < 300 ms with 100k professionals |

Today (phase 0) the app works end to end with simple reference implementations. ROADMAP.md lists
the phases that reach these targets.

## Run

Needs Node 22 or newer. Nothing to install.

```
npm start            # http://127.0.0.1:8080/ , creates demo data on first start
npm run reset        # start again from fresh demo data
npm test             # unit and API tests
npm run check        # static checks + tests
```

Data is kept in `data/handyman.jsonl` (ignored by git). Sign in from the "Sign in" page by picking
one of the invented demo accounts; there are no passwords in this local demo.

## What works now

- Directory search by trade, locality and radius; PRO members first, then rating (Bayesian
  average), then distance.
- Job request form with validation shared by browser and server; each request is routed to up to
  5 matching professionals; a professional named on the request gets it first.
- Professional dashboard: leads inbox (client contact shown only after accepting), profile and
  lead settings (trades, service radius, daily cap, pause), simulated membership with trial,
  subscribe, cancel and resume.
- Client page with their requests and who accepted them.
- Journal store with atomic transactions, recovery from an interrupted last write, compaction.

## Layout

```
shared/   pure logic used by server and browser (trades, geo, matching, membership, validation)
server/   HTTP server, API, service layer, journal store, demo data generator
web/      browser app (plain ES modules, no build step)
scripts/  static checks
tests/    node:test unit and API tests
docs/     project overview and architecture
engine/   (planned) search index, routing, booking, simulator
bench/    (planned) benchmarks and load generator with the budgets above
```

## License

[MIT](LICENSE)
