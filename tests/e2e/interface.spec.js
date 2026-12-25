import { createRequire } from "node:module";
import {
  test,
  expect,
  add,
  button,
  item,
  rawData,
  timeline,
} from "./fixtures.js";

test("the system theme can be overridden and the chosen language and theme survive reload", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.reload();
  const theme = button(page, "Dark mode");
  await expect(theme).toHaveAttribute("aria-pressed", "true");
  await theme.click();
  await expect(theme).toHaveAttribute("aria-pressed", "false");
  await page.getByRole("combobox", { name: "Language" }).selectOption("pl");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "pl");
  await expect(page.locator("#theme")).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(".add-button")).toHaveAccessibleName(/Dodaj/);
});

test("sample edits never mix with a real task added in another tab", async ({
  page,
  context,
}) => {
  const real = await context.newPage();
  await real.goto("/");
  await page.getByLabel("New task", { exact: true }).fill("Private draft");
  await button(page, "Try with sample tasks").click();
  await expect(page.getByLabel("New task", { exact: true })).toHaveValue("");
  await expect(page.locator(".overdue-badge").first()).toBeVisible();
  await expect(
    page.getByRole("checkbox", { checked: true }).first(),
  ).toBeVisible();
  await add(real, "Personal notes");
  const original = await rawData(real);
  await add(page, "Only in demo");
  await expect(item(page, "Personal notes")).toHaveCount(0);
  expect(await rawData(page)).toBe(original);
  await button(page, "Exit demo").click();
  await expect(page.getByLabel("New task", { exact: true })).toHaveValue(
    "Private draft",
  );
  await expect(page.locator(".task-text")).toHaveText(["Personal notes"]);
  expect(await rawData(page)).toBe(original);
  await expect(button(page, "Try with sample tasks")).toHaveCount(0);
});

test("long tasks, editing and timeline fit the viewport at phone through desktop sizes", async ({
  page,
}) => {
  // This scenario exercises three views at nine separate viewport sizes.
  test.setTimeout(60_000);
  const title = "A".repeat(120);
  await add(page, title, {
    startAt: "2030-01-01T08:00",
    dueAt: "2030-12-01T18:00",
  });
  const expectFit = async () =>
    expect
      .poll(() =>
        page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        ),
      )
      .toBe(0);
  for (const width of [320, 375, 390, 430, 768, 1024, 1366, 1440, 1920]) {
    await test.step(width + "px", async () => {
      await page.setViewportSize({ width, height: 844 });
      await expectFit();
      await button(page, "Edit task: " + title).click();
      await expect(page.getByLabel("Task name", { exact: true })).toBeVisible();
      await expectFit();
      await button(page, "Cancel").click();
      await timeline(page, 2030);
      await expect(page.locator(".timeline-row")).toBeVisible();
      await expectFit();
      if (width <= 430) {
        const scroll = page.locator("#timeline-scroll");
        expect(
          await scroll.evaluate((el) => el.scrollWidth > el.clientWidth),
        ).toBe(true);
      }
      await page.getByRole("tab", { name: "List" }).click();
    });
  }
});

const axePath = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

for (const theme of ["light", "dark"]) {
  test(
    "axe scans empty, populated, edit and timeline views in " + theme + " mode",
    async ({ page }) => {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.reload();
      await expect(button(page, "Dark mode")).toHaveAttribute(
        "aria-pressed",
        String(theme === "dark"),
      );
      await page.addScriptTag({ path: axePath });
      const scan = async (view) =>
        test.step(view, async () => {
          const issues = await page.evaluate(async () => {
            const result = await window.axe.run(document, {
              runOnly: {
                type: "tag",
                values: [
                  "wcag2a",
                  "wcag2aa",
                  "wcag21a",
                  "wcag21aa",
                  "wcag22aa",
                ],
              },
            });
            return result.violations.map(({ id, nodes }) => ({
              id,
              nodes: nodes.map(({ target, failureSummary }) => ({
                target,
                failureSummary,
              })),
            }));
          });
          expect.soft(issues, view + " accessibility violations").toEqual([]);
        });
      await scan("Empty list");
      await button(page, "Try with sample tasks").click();
      await expect(page.locator(".task-text").first()).toBeVisible();
      await scan("Sample tasks");
      if (await page.evaluate(() => matchMedia("(hover: hover)").matches)) {
        const row = page.locator(".task-item").first();
        await row.locator(".task-text").hover();
        const contrast = await row.evaluate((element) => {
          function luminance(rgb) {
            const [r, g, b] = rgb.match(/\d+/g).map((channel) => {
              const c = Number(channel) / 255;
              return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
          }
          const box = element.querySelector(".task-checkbox");
          const edge = luminance(getComputedStyle(box).borderTopColor);
          const background = luminance(
            getComputedStyle(element).backgroundColor,
          );
          return (
            (Math.max(edge, background) + 0.05) /
            (Math.min(edge, background) + 0.05)
          );
        });
        expect(
          contrast,
          "Unchecked border on a hovered row",
        ).toBeGreaterThanOrEqual(3);
      }
      await page
        .getByRole("button", { name: /^Edit task:/ })
        .first()
        .click();
      await scan("Editing");
      await button(page, "Cancel").click();
      await page.getByRole("tab", { name: "Timeline" }).click();
      await expect(page.locator(".timeline-row").first()).toBeVisible();
      await scan("Timeline");
    },
  );
}
