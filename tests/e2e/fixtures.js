import { test as base, expect } from "playwright/test";

const key = "daily-tasks";

export const monitored = base.extend({
  context: async ({ context }, use) => {
    const errors = [];
    let number = 0;
    function monitor(tab) {
      const source = "Page " + ++number;
      tab.on("pageerror", (error) =>
        errors.push(source + " " + tab.url() + " " + error.message),
      );
      tab.on("console", (message) => {
        if (message.type() === "error")
          errors.push(source + " " + tab.url() + " " + message.text());
      });
    }
    context.pages().forEach(monitor);
    context.on("page", monitor);
    await use(context);
    expect(errors, "Unexpected JavaScript or console errors").toEqual([]);
  },
});
export const test = monitored.extend({
  page: async ({ page }, use) => {
    await page.goto("/");
    await expect(
      page.getByRole("button", { name: "Add task", exact: true }),
    ).toBeEnabled();
    await expect(page.locator("#task-count")).toHaveText(/\d/);
    await use(page);
  },
});

export { expect };

export const rawData = (page) =>
  page.evaluate((key) => localStorage.getItem(key), key);
export const storedTasks = async (page) =>
  JSON.parse(await rawData(page)) ?? [];

export async function seed(page, value) {
  await page.evaluate(
    ([key, raw]) => localStorage.setItem(key, raw),
    [key, typeof value === "string" ? value : JSON.stringify(value)],
  );
  await page.reload();
  await expect(page.locator("#task-count")).toHaveText(/\d/);
}

export const item = (page, title) =>
  page
    .getByRole("listitem")
    .filter({ has: page.getByText(title, { exact: true }) });
export const button = (page, name) =>
  page.getByRole("button", { name, exact: true });

export async function add(page, title, { startAt, dueAt, priority } = {}) {
  await page
    .getByRole("textbox", { name: "New task", exact: true })
    .fill(title);
  if (startAt || dueAt || priority) {
    if (!(await page.locator("#task-form select[name=priority]").isVisible()))
      await button(page, "Task details").click();
    if (startAt) await page.getByLabel("Start", { exact: true }).fill(startAt);
    if (dueAt) await page.getByLabel("Due", { exact: true }).fill(dueAt);
    if (priority)
      await page
        .getByRole("combobox", { name: "Priority", exact: true })
        .selectOption(priority);
  }
  await button(page, "Add task").click();
  await expect(item(page, title)).toBeVisible();
}

export async function timeline(page, year) {
  await page.getByRole("tab", { name: "Timeline" }).click();
  const field = page.getByRole("spinbutton", { name: "Year" });
  await field.fill(String(year));
  await field.blur();
}
