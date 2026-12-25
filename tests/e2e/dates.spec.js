import {
  test,
  expect,
  add,
  button,
  item,
  seed,
  storedTasks,
} from "./fixtures.js";

test("legacy tasks migrate and sort behind overdue, upcoming and higher priority tasks", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2030-06-15T10:00:00Z"));
  await seed(page, [
    { id: "legacy", text: "Legacy" },
    { id: "none", text: "No deadline", priority: "high" },
    {
      id: "future",
      text: "Upcoming",
      priority: "low",
      dueAt: "2030-06-16T12:00",
    },
    { id: "past", text: "Late", dueAt: "2030-06-14T12:00" },
    {
      id: "done",
      text: "Done",
      completed: true,
      priority: "high",
      dueAt: "2030-06-14T12:00",
    },
  ]);
  await expect(page.locator(".task-text")).toHaveText([
    "Late",
    "Upcoming",
    "No deadline",
    "Legacy",
    "Done",
  ]);
  await expect(page.locator(".overdue-badge")).toHaveCount(1);
  await expect(item(page, "Late")).toContainText("Overdue");
  expect(
    (await storedTasks(page)).find((t) => t.id === "legacy"),
  ).toMatchObject({
    priority: "normal",
    startAt: null,
    dueAt: null,
    completed: false,
  });
});

test("calendar duration spans 99 days irrespective of partial hours", async ({
  page,
}) => {
  const dates = { startAt: "2030-01-06T08:00", dueAt: "2030-04-15T18:00" };
  await add(page, "Review", dates);
  await item(page, "Review").locator("summary").click();
  await expect(item(page, "Review").getByText(/99 days/)).toBeVisible();
  expect(await storedTasks(page)).toMatchObject([dates]);
});

test("invalid dates cannot change the collection, equal timestamps are valid", async ({
  page,
}) => {
  await page.getByLabel("New task", { exact: true }).fill("Trial");
  await button(page, "Task details").click();
  await page.getByLabel("Start", { exact: true }).fill("2030-06-15T18:00");
  const due = page.getByLabel("Due", { exact: true });
  await due.fill("2030-06-15T17:59");
  await button(page, "Add task").click();
  await expect(page.locator("#task-date-error")).toBeVisible();
  expect(await storedTasks(page)).toEqual([]);
  await due.fill("2030-06-15T18:00");
  await button(page, "Add task").click();
  await expect(item(page, "Trial")).toBeVisible();
  const before = await storedTasks(page);
  await button(page, "Edit task: Trial").click();
  const form = page.locator(".task-edit-form");
  await form.getByLabel("Due", { exact: true }).fill("2030-06-14T18:00");
  await button(page, "Save").click();
  await expect(form.locator(".form-error")).toBeVisible();
  expect(await storedTasks(page)).toEqual(before);
});

test("the clock marks only active tasks overdue without a calendar day change", async ({
  page,
}) => {
  await page.clock.install({ time: new Date("2030-06-15T10:00:00Z") });
  await page.reload();
  const dueAt = await page.evaluate(() => {
    const next = new Date(Date.now() + 60_000);
    return new Date(next.getTime() - next.getTimezoneOffset() * 60_000)
      .toISOString()
      .slice(0, 16);
  });
  await add(page, "Active deadline", { dueAt });
  await add(page, "Finished deadline", { dueAt });
  await page
    .getByRole("checkbox", { name: "Complete: Finished deadline" })
    .click();
  await expect(
    page.getByRole("checkbox", { name: "Reopen: Finished deadline" }),
  ).toBeChecked();
  const active = item(page, "Active deadline");
  await expect(active).toContainText("0 days left");
  await expect(page.locator(".overdue-badge")).toHaveCount(0);
  await page.clock.fastForward(60_001);
  await expect(active.locator(".overdue-badge")).toHaveText("Overdue");
  await expect(active).not.toContainText("0 days left");
  await page.locator("#lang").selectOption("pl");
  await expect(active).toContainText("Po terminie");
  await expect(active).not.toContainText("Pozostało");
  await page.locator("#lang").selectOption("en");
  await expect(item(page, "Finished deadline")).not.toContainText("Overdue");
});
for (const zone of ["UTC", "Europe/Warsaw", "America/New_York"]) {
  test.describe(zone, () => {
    test.use({ timezoneId: zone });
    test("travelling retains stored local values through edits and reload", async ({
      page,
    }) => {
      const range = { startAt: "2026-03-29T02:45", dueAt: "2026-03-29T03:15" };
      const seconds = "2027-05-01T13:00:15";
      await seed(page, [
        { id: "trip", text: "Travel", ...range },
        { id: "other", text: "Other", dueAt: seconds },
      ]);
      await expect(page.locator("#storage-note")).toBeEmpty();
      await expect(item(page, "Travel")).toContainText("02:45");
      for (const name of ["Travel", "Other"]) {
        await button(page, "Edit task: " + name).click();
        await page
          .getByLabel("Task name", { exact: true })
          .fill(name + " updated");
        await button(page, "Save").click();
        await expect(item(page, name + " updated")).toBeVisible();
      }
      await add(page, "New");
      await page.reload();
      await expect(page.locator(".task-text")).toHaveCount(3);
      expect(await storedTasks(page)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ text: "Travel updated", ...range }),
          expect.objectContaining({ text: "Other updated", dueAt: seconds }),
          expect.objectContaining({ text: "New" }),
        ]),
      );
    });
  });
}

test("a new time in the Warsaw DST gap gives a localized field error", async ({
  page,
}) => {
  await page.getByLabel("New task", { exact: true }).fill("Trial");
  await button(page, "Task details").click();
  const start = page.locator("#task-start-at");
  await start.fill("2026-03-29T02:45");
  await button(page, "Add task").click();
  await expect(start).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#task-date-error")).toContainText(
    "does not exist",
  );
  await page.locator("#lang").selectOption("pl");
  await expect(page.locator("#task-date-error")).toContainText("nie istnieje");
  await start.fill("2026-03-29T03:15");
  await button(page, "Dodaj").click();
  await expect(item(page, "Trial")).toBeVisible();
  await button(page, "Edytuj zadanie: Trial").click();
  await page.locator(".task-edit-form [name=dueAt]").fill("2026-03-29T02:50");
  await button(page, "Zapisz").click();
  await expect(page.locator("#edit-error")).toContainText("nie istnieje");
  expect((await storedTasks(page))[0].dueAt).toBeNull();
});
