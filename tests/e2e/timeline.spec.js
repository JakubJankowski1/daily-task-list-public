import { test, expect, add, button, seed, timeline } from "./fixtures.js";

test("the annual timeline clips ranges and aligns the axis across rows", async ({
  page,
}) => {
  // Fixed day offsets in a non-leap year, independent of production date helpers.
  const cases = [
    ["Full year", "2030-01-01", "2031-01-01", 0, 365],
    ["One day", "2030-01-06", "2030-01-07", 5, 1],
    ["July", "2030-07-01", "2030-08-01", 181, 31],
    ["Same day", "2030-02-10", "2030-02-10", 40, 0],
    ["Across years", "2029-10-01", "2031-03-01", 0, 365],
    ["From last year", "2029-12-01", "2030-02-01", 0, 31],
    ["Into next year", "2030-12-01", "2031-01-22", 334, 31],
    ["First day", null, "2030-01-01", 0, 0],
    ["Last day", null, "2030-12-31", 364, 0],
    ["Short December range", "2030-12-30", "2030-12-31", 363, 1],
  ];
  await seed(
    page,
    cases.map(([text, start, due]) => ({
      id: text,
      text,
      startAt: start && start + "T08:00",
      dueAt: due + "T18:00",
    })),
  );
  await timeline(page, 2030);
  const rows = page.locator(".timeline-row");
  await expect(rows).toHaveCount(cases.length);
  const measured = await rows.evaluateAll((rows) => {
    const axis = document
      .querySelector(".timeline-months")
      .getBoundingClientRect();
    return Object.fromEntries(
      rows.map((row) => {
        const track = row
          .querySelector(".timeline-track")
          .getBoundingClientRect();
        const bar = row.querySelector(".timeline-bar").getBoundingClientRect();
        return [
          row.querySelector(".task-text").textContent,
          {
            alignment: Math.max(
              Math.abs(axis.left - track.left),
              Math.abs(axis.right - track.right),
            ),
            span: track.width,
            left: bar.left - track.left,
            right: bar.right - track.left,
            width: bar.width,
            height: bar.height,
          },
        ];
      }),
    );
  });
  for (const [title, , , offset, days] of cases) {
    const box = measured[title];
    expect(box.alignment, title).toBeLessThan(1);
    expect(box.height, title).toBeGreaterThan(0);
    expect(box.left, title).toBeGreaterThanOrEqual(-0.5);
    expect(box.right, title).toBeLessThanOrEqual(box.span + 0.5);
    // Markers are 10px dots. Short ranges keep a minimum 6px width.
    const expectedWidth = days ? Math.max(6, (days * box.span) / 365) : 10;
    const start = (offset * box.span) / 365 - (days ? 0 : 5);
    const expectedLeft = Math.max(0, Math.min(start, box.span - expectedWidth));
    expect(Math.abs(box.width - expectedWidth), title + " width").toBeLessThan(
      1,
    );
    expect(Math.abs(box.left - expectedLeft), title + " position").toBeLessThan(
      1,
    );
  }
  const clipped = rows
    .filter({ hasText: "Across years" })
    .locator(".timeline-bar");
  await expect(clipped).toHaveClass(/continues-before/);
  await expect(clipped).toHaveClass(/continues-after/);
});

test("December tasks are visible on narrow screens until the user pans the timeline", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2026-12-20T12:00:00Z"));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await button(page, "Try with sample tasks").click();
  await page.getByRole("tab", { name: "Timeline" }).click();
  const scroll = page.locator("#timeline-scroll");
  await scroll.scrollIntoViewIfNeeded();
  const visible = () =>
    scroll.evaluate((view) => {
      const header = view.querySelector(".timeline-header");
      const start = header
        .querySelector("strong")
        .getBoundingClientRect().right;
      const end = view.getBoundingClientRect().left + view.clientWidth;
      const month = header
        .querySelector(".timeline-months span:nth-child(12)")
        .getBoundingClientRect();
      const marker = view.querySelector(".today-line").getBoundingClientRect();
      const bar = view
        .querySelector(".timeline-row .timeline-bar")
        .getBoundingClientRect();
      return [month, marker, bar].every(
        (box) =>
          box.width > 0 &&
          box.left >= start - 1 &&
          box.right <= end + 1 &&
          box.top >= 0 &&
          box.top < innerHeight &&
          (box === marker || box.bottom <= innerHeight),
      );
    });
  await expect.poll(visible).toBe(true);
  for (const width of [768, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await scroll.scrollIntoViewIfNeeded();
    await expect.poll(visible).toBe(true);
  }
  await scroll.evaluate((el) => (el.scrollLeft = 110));
  await button(page, "Active").click();
  await expect
    .poll(() => scroll.evaluate((el) => el.scrollLeft))
    .toBeCloseTo(110, 0);
  await page.getByRole("tab", { name: "List" }).click();
  await page.getByRole("tab", { name: "Timeline" }).click();
  await expect
    .poll(() => scroll.evaluate((el) => el.scrollLeft))
    .toBeCloseTo(110, 0);
});

test("timeline respects search, filters, keyboard navigation and the chosen year", async ({
  page,
}) => {
  await add(page, "Active report", {
    startAt: "2030-01-01T08:00",
    dueAt: "2030-02-01T08:00",
  });
  await add(page, "Completed report", {
    startAt: "2030-03-01T08:00",
    dueAt: "2030-04-01T08:00",
  });
  await page
    .getByRole("checkbox", { name: "Complete: Completed report" })
    .click();
  await expect(
    page.getByRole("checkbox", { name: "Reopen: Completed report" }),
  ).toBeChecked();
  await page.getByRole("tab", { name: "List" }).press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Timeline" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await timeline(page, 2030);
  const rows = page.locator(".timeline-row");
  await expect(rows).toHaveCount(2);
  await button(page, "Next year").click();
  await expect(page.locator("#timeline-empty")).toBeVisible();
  await button(page, "Previous year").click();
  await button(page, "Active").click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("Active report");
  await page.getByRole("searchbox", { name: "Search tasks" }).fill("unmatched");
  await expect(page.locator("#timeline-empty")).toBeVisible();
});
