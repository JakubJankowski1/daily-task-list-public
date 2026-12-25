# Working on Daily Task List

- Inspect the working tree and the relevant tests before editing. Preserve unrelated work. Keep browser code dependency-free and use relative module URLs so project Pages paths work.
- Model a reported defect as a failing test first. Record the steps and check that failure occurs for the intended reason. Run the focused case again after the fix, then the wider suite.
- Keep browser storage access in `src/storage.js` for tasks. Preserve `daily-tasks`, legacy records and unknown fields. Re-read inside the write lock. Reject stale edits and preserve drafts. Never overwrite malformed data or write demo tasks to persistent storage.
- Treat task text as untrusted. Use DOM text nodes. Keep dynamic messages, accessible names and calendar labels usable in both supported languages.
- Use role-based locators, isolated contexts and controlled clocks. Use DOM geometry for chart-specific assertions. Avoid sleeps, skipped regressions and assertions that merely reproduce implementation logic.
- Run `pnpm lint`, `pnpm format:check`, `pnpm test:unit` and `pnpm test`. For analyzer changes, also run `python -m pytest tests/python`. See [TESTING.md](TESTING.md) for setup.
- Inspect actual screenshots after UI changes. Include narrow screens, keyboard focus, both themes, long titles, an empty state and the timeline. Check the console.
- Review AI-assisted changes against the requirement, inspect the diff for unexpected files and verify claims independently. Report the exact commands, failed checks and coverage gaps. Never treat generated output as evidence without running it.
- Do not use real private tasks in fixtures, screenshots, traces or benchmarks. Keep local measurements separate from the archived JSON. Compare only matching protocols and environments.
- Keep publishing and repository settings separate from local verification. Do not deploy or push without authorization.
