# Browser benchmark protocol

The benchmark checks how a populated task list responds to common actions in
headless Google Chrome. It serves a snapshot of the local HTML, scripts, styles
and SVG assets on an ephemeral loopback port. The JSON includes the Git HEAD
and a SHA-256 digest of the actual asset bytes. Two working trees can share a
HEAD while having different assets. Line endings can also affect the digest.

## Run locally

Use Node.js, the project's locked dependencies, Git, Google Chrome (stable
channel) and Python 3.11 or newer. Run from the repository root. Start on
the version to measure, close other intensive workloads and use the same
machine, power settings and browser for both runs.

```sh
pnpm install --frozen-lockfile
node scripts/benchmark.mjs before.json
# Apply the change under test, keeping the benchmark script identical.
node scripts/benchmark.mjs after.json
python scripts/analyze_performance.py before.json after.json --output report.md
```

For a single local measurement, `pnpm benchmark` writes to `benchmarks/local.json`.
Compare local runs under matching conditions and keep archived evidence separate.
To benchmark `b864b17`, use a separate checkout with the same runner copied
into `scripts/benchmark.mjs` and matching Playwright dependencies. The original
revision predates this runner. Keep its application assets unchanged.

The analyzer uses the Python standard library. Omit `--output` to print
Markdown to stdout. Protocol, browser environment and scenario keys must
match. Each v1 run must include all twelve cases, UTC, en-US, reduced motion
and offset-aware timestamps. Invalid data fails the command. Performance changes
are advisory. Decimal comparisons use the unrounded medians.
The default review flag requires both a median increase of 5 ms or more and
a relative increase of at least 20% (adjust with `--threshold`). A zero baseline
has an undefined percentage and uses only the absolute criterion.

Run the analyzer tests in a Python virtual environment with
`python -m pip install -r requirements-dev.txt` followed by
`python -m pytest tests/python`. The tests check that the archived JSON files reproduce the committed comparison.

## Workload

Each size gets a fresh browser context with a 1366 × 900 viewport, UTC time,
an en-US locale and reduced motion. The displayed clock is fixed at 10:00 UTC
on 15 June 2026. A deterministic seed populates 50, 100, 500 or 1,000 tasks,
alternating Article and Report titles. Every fifth task is complete.
Three priorities rotate and five-day ranges span past and upcoming dates.

| Action | Reset outside timed section | Timed event                           | Expected number of rows |
| ------ | --------------------------- | ------------------------------------- | ----------------------- |
| Search | All tasks                   | Dispatch an input event with `report` | Half                    |
| Filter | All tasks                   | Click the active filter               | Four fifths             |
| Render | Search with zero results    | Clear search via an input event       | All                     |

Each action includes three discarded warmups and 15 retained observations.
Before and after each sample, outside the timed interval, the runner verifies
the complete set of rendered task IDs. Missing, duplicate or unexpected IDs
invalidate the run even when the row count is correct. Browser script exceptions
also invalidate the run. Render includes clearing a query and restoring rows
that may already be cached. It does not measure cold startup.

- **syncMs** measures elapsed time around the event dispatch, including synchronous
  work done by listeners. For search and render it also includes setting the field.
- **frameMs** runs from the same start through two animation frame callbacks.
  It includes synchronous work and allows a rendering opportunity between callbacks.
  This proxy cannot establish the exact time pixels appeared on a physical display.

## Historical optimization results

[Baseline JSON](baseline.json) records the app at `b864b17` (assets `84b7c6712014`).
[Optimized JSON](current.json) records the working tree after the original
optimization (assets `0073e3c9c1c5`). Both predate the final fixes and used
row-count checks. New runs verify task identities outside the timed interval.
The archived digests identify those historical snapshots only.
The [comparison](comparison.md) shows medians and nearest-rank 90th percentiles.
These measurements describe a single pair of runs. Timing noise, garbage collection
and browser frame scheduling can dominate small deltas, particularly at 50 tasks.
Repeat runs in alternating order before drawing conclusions about small differences.
