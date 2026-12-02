# Architecture

## Layers

```
web/ (browser)  --fetch /api/-->  server/app.js  -->  server/service.js  -->  server/store.js
      |                                                     |
      +---------------- imports -------------------> shared/ (pure logic)
```

- **shared/** holds the domain logic as pure functions: trades, distances, matching, membership,
  validation, seeded random numbers. No DOM, no file system, no clock (time is passed in). The
  browser loads these files from `/shared/`, so form validation is the same in both places.
- **server/store.js** is the only code that touches the data file.
- **server/service.js** is the business logic on top of the store (search, request routing, lead
  answers, profile, billing). It throws `HttpError` for the HTTP layer.
- **server/app.js** maps URLs to service calls, reads JSON bodies (64 KB limit), serves static
  files from `web/` and `shared/` only, and sets the security headers.
- **web/** is plain ES modules with a hash router. Views build DOM through `h()` in `web/dom.js`.

## Journal store

- One JSON line per transaction: `{"seq":N,"at":ISO,"ops":[{op,coll,id,doc}, ...]}`.
- `transaction(fn)` buffers `put` and `del`, writes one line (then `fsync`), then applies it in
  memory. If `fn` throws, nothing is written.
- On open, the journal is replayed. An incomplete last line is an interrupted write and is cut
  off. A bad line anywhere else stops the open with the line number.
- `compact()` writes a snapshot to a temporary file and renames it over the journal.

Collections: `localities`, `users`, `pros`, `requests`, `leads`.

## Matching (reference version)

`shared/matching.js` scans every professional:

- `searchPros`: trade, distance to the searched place within the radius; order: premium, rating
  (Bayesian average), distance, id.
- `routeLead`: trade overlap, accepting leads, job inside the professional's own service radius,
  below the daily cap; order: named professional, premium, distance, rating, id; first 5.

The planned engine (`engine/`) replaces the scans and is tested against these functions:

- `engine/searchIndex.js`: grid index per trade plus a text index (prefix and one-typo matches).
- `engine/routing.js`: batch assignment as a min-cost flow with capacities (daily caps) and costs
  (distance, rating, expected response, recent leads); brute-force solver for small batches in tests.
- `engine/booking.js`: calendars with working hours, days off and travel time between job sites.
- `engine/simulate.js`: discrete-event simulation of the marketplace with a behaviour model for
  professionals, used to compare routing policies.
- `bench/`: benchmarks with the budgets from the README, and an HTTP load generator.

## Membership

`shared/membership.js` is a state machine (`start-trial`, `subscribe`, `cancel`, `resume`). The
effective tier is computed from the saved state and the current time, so trials and cancelled
subscriptions end without a background job. Payments are simulated.

## Security

- Server binds to 127.0.0.1. Strict CSP (`default-src 'self'`), no inline scripts.
- Static files only from `web/` and `shared/`; paths outside them return 404.
- Demo sign-in only (no passwords); session token in an HttpOnly, SameSite=Strict cookie, kept in
  memory.
- `npm run check` fails on raw HTML injection and on calls to other hosts.
