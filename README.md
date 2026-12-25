# Daily Task List

[![Tests](https://github.com/JakubJankowski1/daily-task-list-public/actions/workflows/tests.yml/badge.svg?branch=main)](https://github.com/JakubJankowski1/daily-task-list-public/actions/workflows/tests.yml)

A browser-based task planner with a searchable list and a yearly timeline. No account, backend or runtime dependencies. The interface starts in English and includes Polish.

[Live demo (published version)](https://jakubjankowski1.github.io/daily-task-list-public/) · [Testing and engineering case studies](TESTING.md) · [Historical performance comparison](benchmarks/comparison.md)

![A populated list with deadlines, priorities and completed tasks](docs/images/desktop.png)

## Try it

On an empty list, choose **Try with sample tasks**. The sample dates are relative to today. Edit a task, expand its dates to inspect the remaining days and switch to **Timeline**. **Exit demo** discards the in-memory sample list and returns to your own tasks.

- Quickly add a title, or open **Task details** for a start, deadline and priority.
- Search within active or completed tasks. Earlier deadlines come first, with priority breaking ties. Undated tasks follow, then completed tasks.
- Edit inline, use Escape to cancel, or undo successive deletions. **Clear completed** affects matching completed tasks in the current view, excluding the open editor.
- The initial theme follows the system setting until you choose a theme. Language and theme preferences are local.

<table>
<tr><td width="72%" valign="top">

![Dark task list](docs/images/dark.png)

![Annual timeline with date ranges](docs/images/timeline.png)

</td><td valign="top">

![Phone layout](docs/images/mobile.png)

</td></tr>
</table>

[December on mobile](docs/images/mobile-timeline.png) · [Empty state](docs/images/empty.png) · [Inline editing](docs/images/edit.png)

## Run locally

Use Node.js 24 and pnpm 11.9.0. Serve the ES modules over HTTP.

```sh
pnpm install --frozen-lockfile
pnpm start
```

Open [localhost](http://127.0.0.1:4173/). Stop the server before running Playwright, which starts its own instance on the same port. The app itself needs no build step.

## Verify

```sh
pnpm lint
pnpm format:check
pnpm test:unit
pnpm exec playwright install chromium firefox webkit
pnpm test
pnpm test:report
```

The [test guide](TESTING.md) covers browser projects, axe scans, failure traces and regressions. The [benchmark guide](benchmarks/README.md) explains the separate Python CLI and pytest suite. Python is optional for running the web app.

## Design

| Area                                                                | Responsibility                                                                     |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [app.js](src/app.js)                                                | Events, open editor, filters, undo history, deadline scheduling and demo isolation |
| [tasks.js](src/tasks.js)                                            | Task operations, migration, ordering and snapshot conflict checks                  |
| [storage.js](src/storage.js)                                        | Local persistence, Web Locks, cross-tab refresh and fallback mode                  |
| [dates.js](src/dates.js)                                            | Local time validation, calendar differences and year clipping                      |
| [task-list.js](src/task-list.js) and [timeline.js](src/timeline.js) | Cached list rows and an on-demand timeline                                         |
| [ui.js](src/ui.js)                                                  | Icons, localization, date formatters and theme preferences                         |

**Privacy and limits.** Tasks stay in the current browser profile under `daily-tasks`. Storage is scoped to the origin, so the local and hosted sites have separate lists. Other scripts on the same origin can access these data. Avoid sensitive information. Clearing site data removes tasks. There is no cloud sync or backup. Undo history and open drafts end on reload.

When the browser cannot safely persist changes, a warning indicates temporary mode. Copy unsaved work before refreshing. If stored data are damaged, the original payload is preserved. Back it up from browser storage before attempting recovery. The app cannot repair arbitrary corruption. Use strings for IDs and exact large numbers in extensions. JSON numbers outside JavaScript’s safe integer range may lose precision.

Dates are local calendar values without a stored time zone. Editing a title after travel preserves the original date strings, even if a clock change skips that time locally. New entries must use a time that exists in the current zone.

## Delivery

[GitHub Actions](.github/workflows/tests.yml) runs quality checks, unit tests, the Python analyzer tests and Playwright on every push, on pull requests targeting main and on manual runs. HTML reports are retained for seven days. Timing changes are advisory.

Only `index.html`, `style.css`, `favicon.svg` and `src/` are needed on a static host. Branch-based Pages can publish a merge independently of CI. To migrate safely, verify the pull request first. Before merging, switch the Pages source to **GitHub Actions** with `DEPLOY_PAGES` unset. After the merged revision passes verification on `main`, set the repository variable `DEPLOY_PAGES` to `true` and run Tests manually on that revision of `main`. This run and subsequent pushes to `main` deploy only after verification succeeds.
