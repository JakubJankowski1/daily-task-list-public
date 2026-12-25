# Testing Daily Task List

Prioritize silent loss of work, stale data and time calculations. Exercise business rules in Node, integrate them with actual browser storage and verify user-visible outcomes across engines. Python tests check that performance evidence is comparable before reporting a difference.

## Local checks

With Node 24, pnpm 11.9.0 and an unused loopback port 4173:

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install --with-deps chromium firefox webkit
pnpm lint
pnpm format:check
pnpm audit --audit-level high
pnpm test:unit
pnpm test
```

For the Python CLI use Python 3.11+ in an activated virtual environment:

```sh
python -m pip install -r requirements-dev.txt
python -m pytest -q tests/python
python scripts/analyze_performance.py benchmarks/baseline.json benchmarks/current.json
```

## Coverage by risk

| Risk                                                  | Evidence                                                                                                                                 |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Overwriting damaged records or stale edits            | [Browser regressions](tests/e2e/regressions.spec.js), [storage units](tests/unit/storage.test.mjs)                                       |
| Concurrent writers losing independent updates         | [Burst test](tests/e2e/storage-stress.spec.js) with two pages in a shared browser context                                                |
| Wrong status, search results, undo or deletion scope  | [Task journeys](tests/e2e/tasks.spec.js), [task units](tests/unit/tasks.test.mjs)                                                        |
| Incorrect deadlines or year boundaries                | [Clock scenarios](tests/e2e/dates.spec.js), [calendar units](tests/unit/dates.test.mjs), [timeline geometry](tests/e2e/timeline.spec.js) |
| Demo data leaking into a personal list                | [Interface tests](tests/e2e/interface.spec.js) with a real update from a second tab                                                      |
| Layout, theme, language and accessibility regressions | [Interface tests](tests/e2e/interface.spec.js), keyboard and focus checks across suites                                                  |
| Misleading performance comparisons                    | [Analyzer tests](tests/python/) and [measurement protocol](benchmarks/README.md)                                                         |

A single scenario runs once per configured project. Chromium, Firefox and WebKit use desktop profiles. Mobile Chrome and Mobile Safari use Playwright's Pixel 7 and iPhone 13 profiles. These are emulations. Each test starts in a fresh browser context. The fixture collects unexpected script and console errors across tabs. Travel cases reopen the same local dates in UTC, Europe/Warsaw and America/New_York. The long-list test checks both the focused control and its viewport intersection. Timeline tests compare rendered rectangles with calendar offsets, including clipped year boundaries and December on a narrow screen.

The responsive journey checks a 120-character unbroken title, editing and timeline scrolling at 320, 375, 390, 430, 768, 1024, 1366, 1440 and 1920 CSS pixels. Axe checks selected WCAG A/AA tags on empty, populated, edit and timeline views in light and dark mode. Include manual keyboard, screen reader and real touch-device reviews before making accessibility claims.

## Targeted Mutation Testing

We introduced one deliberate defect at a time in isolated copies and ran the relevant tests before and after strengthening them. **Survived** means the selected checks still passed. **Killed** means a check failed on the intended behavior. These are selected experiments with limited scope. They provide no project-wide mutation score.

| Mutation                            | Before   | After  | Regression check                                                  |
| ----------------------------------- | -------- | ------ | ----------------------------------------------------------------- |
| Set timeline left and width to zero | Survived | Killed | Chromium compares actual rectangles to the track within one pixel |
| Allow duplicate task IDs on add     | Survived | Killed | Node checks rejection and unchanged state                         |
| Remove the storage listener         | Survived | Killed | Storage units observe a remote update without a local write       |
| Round P90 rank down                 | Survived | Killed | Nearest rank for 15 distinct samples                              |
| Require more than 5 ms              | Survived | Killed | An increase from 20 to 25 ms qualifies                            |
| Require more than 20%               | Killed   | Killed | Exact percentage and decimal boundary cases                       |
| Accept frameMs below syncMs         | Survived | Killed | Analyzer rejects reversed timing samples                          |

The storage result covers only the unit suite. Browser tests already exercised cross-tab updates.

## Debugging

```sh
pnpm exec playwright test regressions --project=chromium
pnpm exec playwright test storage-stress --project=firefox --repeat-each=8
pnpm test:report
```

Open the failed step in the HTML report and inspect the assertion, screenshot, trace and browser console. Use `pnpm exec playwright show-trace <path-to-trace.zip>` for a local trace. CI also retains video for failures. The workflow allows one retry and treats a flaky result as a failure. Download the report artifact and open it with `pnpm exec playwright show-report <extracted-directory>`. Do not upload diagnostic files containing private data.

## Engineering case studies

### 1. Two tabs, one missing task

Open two tabs before adding an item in each. The old implementation wrote each tab's entire cached array. Whichever tab saved last could drop the other task. The first regression reproduced that loss. Editing or deleting the same record remotely also discarded the local draft.

The store now re-reads under an origin-wide Web Lock and applies one operation against the latest records. Updates and deletes check the original task snapshot. A stale editor offers **Save as new**. Storage events refresh other tabs without replacing the editor node.

A second experiment revealed a narrower race. Firefox retained 38 of 40 additions in an early stress run even with a lock. Keeping the lock through a subsequent event-loop task gave the browser an opportunity to publish the storage snapshot. Linux WebKit also lost additions when the next writer read immediately on lock handoff. Writers now yield one event-loop turn after acquiring the lock, allowing a queued update to reach the receiving tab before it reads. The stress case checks all 80 titles in both tabs through observed updates. This mitigation cannot guarantee consistency across all browser implementations. Eight consecutive targeted Firefox runs passed. Older clients that ignore the lock can still compete with this version.

### 2. Broken data appeared to be an empty list

Store truncated JSON or mix a valid record with an invalid one, then reload. At the original revision, startup immediately wrote an empty or filtered array and showed normal storage status. The new reader distinguishes missing data from invalid data. On corruption, valid rows remain usable in memory and a warning explains that edits are temporary. Tests compare the raw string before and after interaction. Separate cases cover unknown fields, duplicate IDs and blocked writes.

### 3. Searching rendered an invisible chart

Search a populated list without opening Timeline. Each input used to reconstruct both panels, including month grids for every dated task. The new list reuses DOM rows keyed by immutable task objects. The timeline is constructed only when active. The benchmark checks matching task IDs on every iteration and separates synchronous listener cost from a two-frame proxy. See the [archived comparison](benchmarks/comparison.md) for all sizes and tail latencies. The benchmark measures warm interactions, not cold startup or an exact physical paint time.
