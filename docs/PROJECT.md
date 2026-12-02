# Project overview

## What it is

HandyMan is a marketplace for trades professionals that runs entirely on one machine. Clients find
professionals by trade and place, or post a job once and let the system send it to a few matching
professionals. Professionals receive leads, accept or decline them, book the work and manage their
profile and membership. The core is the engine that searches, decides who gets each lead, books
their time, and a simulator that measures how well those decisions work.

## Why

In a marketplace like this the pages are the easy part. The difficult part is the matching: who
should get a job request so that clients get an answer quickly, professionals get a fair share,
limits are respected and nothing breaks when many requests arrive at once. Those goals pull
against each other, and the only honest way to compare approaches is to measure them on the same
data. This project builds the engine as tested, benchmarked code, and a simulator to compare
routing policies, all with invented data and no external services.

## The hard problems

- Search over 100k professionals by place, trade and name with typos, in milliseconds, with the
  geo part identical to a full scan.
- Routing as an optimisation problem (min-cost flow over batches) with hard rules and a fairness
  goal, checked against a brute-force solver.
- A discrete-event simulation of 90 days and 1M requests that is fast, deterministic and gives
  numbers you can trust.
- Booking with travel time between job sites, without double bookings under concurrency.
- A storage layer that sustains thousands of writes per second and never loses an acknowledged
  write.
- A server and browser UI that stay fast on large data.

## What success looks like

| Part | Done when |
|---|---|
| Synthetic data | A seeded generator builds a 100k-professional, 1M-request marketplace with a behaviour model |
| Search | p99 < 5 ms on 100k professionals; geo results identical to the full scan |
| Storage | ≥ 5,000 transactions/s with fsync; 1M-transaction reopen < 10 s; kill tests lose nothing acknowledged |
| Routing | Same cost as brute force on small batches; Gini ≤ 0.35 and median distance ≤ 1.25 × nearest-first on 1M requests |
| Simulation | 1M requests over 90 days in < 120 s, deterministic, comparing routing policies |
| Booking | Earliest slot across 100k calendars < 50 ms; zero double bookings in 1,000 concurrent attempts |
| Server | 1,000 mixed requests/s with p99 < 100 ms |
| Platform | Every budget has a benchmark that fails on a breach; every logic module has tests |
