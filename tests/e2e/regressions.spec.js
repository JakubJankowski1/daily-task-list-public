import {
  test,
  expect,
  add,
  button,
  seed,
  item,
  storedTasks,
  rawData,
} from "./fixtures.js";

test("malformed JSON survives startup and subsequent input", async ({
  page,
}) => {
  const raw = '[{"id":"partial"';
  await seed(page, raw);
  await expect(page.locator("#storage-note")).toContainText(/temporary/i);
  expect(await rawData(page)).toBe(raw);
  await add(page, "Memory only");
  expect(await rawData(page)).toBe(raw);
});

test("a malformed row cannot silently destroy the original collection", async ({
  page,
}) => {
  const raw = JSON.stringify([
    { id: "a", text: "Keep me" },
    { id: "b", text: 42 },
  ]);
  await seed(page, raw);
  await expect(item(page, "Keep me")).toBeVisible();
  expect(await rawData(page)).toBe(raw);
  await expect(page.locator("#storage-note")).toContainText(/temporary/i);
});

test("deleting one record with a duplicate ID leaves the other intact", async ({
  page,
}) => {
  await seed(page, [
    { id: "a", text: "First" },
    { id: "a", text: "Second" },
  ]);
  await button(page, "Delete task: Second").click();
  await expect(page.locator(".task-text")).toHaveText(["First"]);
  await page.reload();
  await expect(page.locator(".task-text")).toHaveText(["First"]);
});

test("normalization and updates preserve additional fields", async ({
  page,
}) => {
  const task = {
    id: "a",
    text: "Parent",
    description: "Notes",
    subtasks: [{ id: "c", text: "Child" }],
  };
  await seed(page, [task]);
  await page.getByRole("checkbox", { name: "Complete: Parent" }).click();
  await expect
    .poll(() => storedTasks(page))
    .toMatchObject([{ ...task, completed: true }]);
});

test("two tabs adding independent tasks keep both records", async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await other.goto("/");
  await Promise.all([add(page, "Alpha"), add(other, "Beta")]);
  await expect(page.locator(".task-text")).toHaveCount(2);
  await expect(other.locator(".task-text")).toHaveCount(2);
  await page.reload();
  await expect(page.locator(".task-text")).toHaveCount(2);
  expect((await storedTasks(page)).map((t) => t.text).sort()).toEqual([
    "Alpha",
    "Beta",
  ]);
});

test("completing another task preserves unsaved input", async ({ page }) => {
  await add(page, "Original");
  await add(page, "Other");
  await button(page, "Edit task: Original").click();
  const draft = page.getByLabel("Task name", { exact: true });
  await draft.fill("Unsaved draft");
  await page.getByRole("checkbox", { name: "Complete: Other" }).click();
  await expect(
    page.getByRole("checkbox", { name: "Reopen: Other" }),
  ).toBeChecked();
  await expect(draft).toHaveValue("Unsaved draft");
});

test("toggling completion keeps keyboard focus", async ({ page }) => {
  await add(page, "Check me");
  const checkbox = page.getByRole("checkbox");
  await checkbox.press("Space");
  await expect(
    page.getByRole("checkbox", { name: "Reopen: Check me" }),
  ).toBeChecked();
  await expect(checkbox).toBeFocused();
});

test("bulk removal during search leaves hidden completed tasks alone", async ({
  page,
}) => {
  await seed(page, [
    { id: "a", text: "Visible", completed: true },
    { id: "b", text: "Hidden", completed: true },
  ]);
  await page.getByRole("searchbox", { name: "Search tasks" }).fill("Visible");
  await button(page, "Clear completed").click();
  await expect
    .poll(async () => (await storedTasks(page)).map((t) => t.text))
    .toEqual(["Hidden"]);
});

for (const operation of ["update", "delete"]) {
  test(
    "a concurrent " + operation + " cannot silently overwrite a draft",
    async ({ page, context }) => {
      await add(page, "Original");
      const other = await context.newPage();
      await other.goto("/");
      await button(page, "Edit task: Original").click();
      const draft = page.getByLabel("Task name", { exact: true });
      await draft.fill("Local draft");
      if (operation === "update") {
        await button(other, "Edit task: Original").click();
        await other
          .getByLabel("Task name", { exact: true })
          .fill("Remote edit");
        await button(other, "Save").click();
        await expect(other.locator(".task-text")).toHaveText("Remote edit");
      } else {
        await button(other, "Delete task: Original").click();
        await expect(other.locator(".task-text")).toHaveCount(0);
      }
      await expect(button(page, "Save as new")).toBeVisible();
      await button(page, "Save").click();
      await expect(button(page, "Save as new")).toBeVisible();
      await expect(draft).toHaveValue("Local draft");
      expect((await storedTasks(page)).map((t) => t.text)).toEqual(
        operation === "update" ? ["Remote edit"] : [],
      );
      await button(page, "Save as new").click();
      await expect(item(page, "Local draft")).toBeVisible();
      if (operation === "update")
        await expect(item(page, "Remote edit")).toBeVisible();
    },
  );
}

test("a quota error warns the user and leaves tasks usable in memory", async ({
  page,
}) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("Storage full", "QuotaExceededError");
    };
  });
  await page.reload();
  await add(page, "Temporary task");
  await expect(page.locator("#storage-note")).toContainText(/temporary/i);
  await page
    .getByRole("checkbox", { name: "Complete: Temporary task" })
    .click();
  await expect(
    page.getByRole("checkbox", { name: "Reopen: Temporary task" }),
  ).toBeChecked();
  expect(await storedTasks(page)).toEqual([]);
});
test("keyboard completion stays in the visible slot across sorting and filtering", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 720 });
  await seed(
    page,
    Array.from({ length: 80 }, (_, i) => ({
      id: String(i),
      text: "Work " + i,
    })),
  );
  const checkbox = (i) =>
    page.getByRole("checkbox", { name: "Complete: Work " + i, exact: true });
  const checkFocus = async (locator) => {
    await expect(locator).toBeFocused();
    await expect(locator).toBeInViewport({ ratio: 1 });
    await expect
      .poll(() =>
        locator.evaluate((control) => {
          const label = control.closest(".check");
          if (!label) return true;
          const rect = label.getBoundingClientRect();
          const style = getComputedStyle(label);
          const ring =
            parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
          return rect.top >= ring && rect.bottom + ring <= innerHeight;
        }),
      )
      .toBe(true);
  };
  await checkbox(0).press("Space");
  await expect(
    page.getByRole("checkbox", { name: "Reopen: Work 0" }),
  ).toBeChecked();
  await checkFocus(checkbox(1));
  await button(page, "Active").click();
  await checkbox(1).press("Space");
  await checkFocus(checkbox(2));
  await expect(checkbox(1)).toHaveCount(0);
  await button(page, "Completed").click();
  await page.getByRole("checkbox", { name: "Reopen: Work 0" }).press("Space");
  await checkFocus(page.getByRole("checkbox", { name: "Reopen: Work 1" }));
  await page.getByRole("checkbox", { name: "Reopen: Work 1" }).press("Space");
  await checkFocus(button(page, "Completed"));
});

test("an open date summary keeps keyboard focus during a remote insertion", async ({
  page,
  context,
}) => {
  await add(page, "Review", { dueAt: "2033-12-01T10:00" });
  const summary = page.locator("summary");
  await summary.press("Enter");
  const other = await context.newPage();
  await other.goto("/");
  await add(other, "New task");
  await expect(item(page, "New task")).toBeVisible();
  await expect(summary).toBeFocused();
  await expect(page.locator("details")).toHaveJSProperty("open", true);
});

test("undo respects a new insertion before the original neighbours", async ({
  page,
}) => {
  await add(page, "B");
  await add(page, "A");
  await button(page, "Delete task: B").click();
  await expect(item(page, "B")).toHaveCount(0);
  await add(page, "C");
  await button(page, "Undo").click();
  await expect(page.locator(".task-text")).toHaveText(["C", "A", "B"]);
  await page.reload();
  await expect(page.locator(".task-text")).toHaveText(["C", "A", "B"]);
});
