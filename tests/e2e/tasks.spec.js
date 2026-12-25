import { test, expect, add, button, item, storedTasks } from "./fixtures.js";

test("a new task retains its defaults after reload", async ({ page }) => {
  await add(page, "Buy bread");
  await expect(item(page, "Buy bread")).toContainText("Normal");
  expect(await storedTasks(page)).toMatchObject([
    {
      text: "Buy bread",
      completed: false,
      priority: "normal",
      startAt: null,
      dueAt: null,
    },
  ]);
  await page.reload();
  await expect(item(page, "Buy bread")).toBeVisible();
});

test("cancel, Escape and save apply only the intended edit", async ({
  page,
}) => {
  await add(page, "Draft");
  const edit = button(page, "Edit task: Draft");
  const name = page.getByLabel("Task name", { exact: true });
  await edit.click();
  await name.fill("Discard");
  await button(page, "Cancel").click();
  await expect(edit).toBeFocused();
  await edit.click();
  await name.fill("Discard again");
  await name.press("Escape");
  await expect(edit).toBeFocused();
  await edit.click();
  await name.fill("Final");
  const form = page.locator(".task-edit-form");
  await form
    .getByRole("combobox", { name: "Priority", exact: true })
    .selectOption("high");
  await form.getByLabel("Start", { exact: true }).fill("2030-06-10T09:15");
  await form.getByLabel("Due", { exact: true }).fill("2030-06-15T18:30");
  await button(page, "Save").click();
  await expect(item(page, "Final")).toContainText("High");
  expect(await storedTasks(page)).toMatchObject([
    {
      text: "Final",
      priority: "high",
      startAt: "2030-06-10T09:15",
      dueAt: "2030-06-15T18:30",
    },
  ]);
});

test("search intersects with status filters without changing data or global counts", async ({
  page,
}) => {
  await add(page, "Draft report");
  await add(page, "Buy bread");
  await add(page, "Send report");
  await page.getByRole("checkbox", { name: "Complete: Send report" }).click();
  await expect(
    page.getByRole("checkbox", { name: "Reopen: Send report" }),
  ).toBeChecked();
  const counter = page.locator("#task-count");
  await expect(counter).toContainText("2 active");
  await expect(counter).toContainText("1 completed");
  const before = await storedTasks(page);
  const search = page.getByRole("searchbox", { name: "Search tasks" });
  const names = page.locator(".task-text");
  await search.fill("REPORT");
  await expect(names).toHaveText(["Draft report", "Send report"]);
  await button(page, "Active").click();
  await expect(names).toHaveText(["Draft report"]);
  await expect(button(page, "Active")).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "All")).toHaveAttribute("aria-pressed", "false");
  await expect(counter).toContainText("2 active");
  await button(page, "Completed").click();
  await expect(names).toHaveText(["Send report"]);
  await button(page, "Clear search").click();
  await expect(search).toHaveValue("");
  await expect(names).toHaveText(["Send report"]);
  expect(await storedTasks(page)).toEqual(before);
  await page.getByRole("checkbox", { name: "Reopen: Send report" }).click();
  await expect(names).toHaveCount(0);
  await button(page, "Active").click();
  await expect(names).toHaveCount(3);
  await expect(counter).toContainText("0 completed");
});

test("single and bulk deletions persist, successive undo restores each operation", async ({
  page,
}) => {
  for (const name of ["Remove", "Finish", "Keep"]) await add(page, name);
  await button(page, "Delete task: Remove").click();
  await page.getByRole("checkbox", { name: "Complete: Finish" }).click();
  await expect(
    page.getByRole("checkbox", { name: "Reopen: Finish" }),
  ).toBeChecked();
  await button(page, "Clear completed").click();
  await expect(page.locator(".task-text")).toHaveText(["Keep"]);
  expect(await storedTasks(page)).toHaveLength(1);
  await button(page, "Undo").click();
  await expect(item(page, "Finish")).toBeVisible();
  await button(page, "Undo").click();
  await expect(item(page, "Remove")).toBeVisible();
  await page.reload();
  await expect(page.locator(".task-text")).toHaveCount(3);
  await expect(
    page.getByRole("checkbox", { name: "Reopen: Finish" }),
  ).toBeChecked();
});

test("empty or whitespace-only names are rejected and long names respect the 120 character limit", async ({
  page,
}) => {
  const field = page.getByLabel("New task", { exact: true });
  for (const text of ["", "   "]) {
    await field.fill(text);
    await button(page, "Add task").click();
    await expect(field).toBeFocused();
    expect(await storedTasks(page)).toHaveLength(0);
  }
  await field.fill("A".repeat(150));
  await button(page, "Add task").click();
  await expect(page.locator(".task-text")).toHaveText(["A".repeat(120)]);
});

test("rapid submission adds a single literal Unicode and markup string", async ({
  page,
}) => {
  const text = "Zażółć gęślą jaźń 🧪 <b>docs</b> & 'release'";
  await page.getByLabel("New task", { exact: true }).fill(text);
  await button(page, "Add task").dblclick();
  await expect(page.locator(".task-text")).toHaveText([text]);
  await expect(page.locator(".task-text b")).toHaveCount(0);
  expect(await storedTasks(page)).toHaveLength(1);
});
