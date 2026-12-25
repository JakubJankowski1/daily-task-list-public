import { monitored as test, expect } from "./fixtures.js";

test("two tabs retain every write during interleaved bursts", async ({
  page,
  context,
}) => {
  // Exercise the real storage module without UI rendering between writes.
  // Rendering can mask a race between unlocking and the storage snapshot flush.
  await context.route("**/burst.html", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>Storage test</title>",
    }),
  );
  const tabs = [page, await context.newPage()];
  await Promise.all(
    tabs.map(async (tab) => {
      await tab.goto("/burst.html");
      await tab.evaluate(async () => {
        const { createStore } = await import("/src/storage.js");
        const { createTask } = await import("/src/tasks.js");
        const store = createStore(({ status, tasks }) => {
          window.observedTasks = tasks.map((task) => task.text).sort();
          if (status !== "ready") throw new Error("Cannot persist: " + status);
        });
        await store.start();
        window.writeBurst = async (prefix, count) => {
          for (let n = 0; n < count; n++) {
            const result = await store.apply({
              type: "add",
              task: createTask(prefix + n),
            });
            if (!result.ok) throw new Error(result.reason);
          }
        };
      });
    }),
  );

  const count = 40;
  await Promise.all(
    tabs.map((tab, i) =>
      tab.evaluate(
        ([prefix, total]) => window.writeBurst(prefix, total),
        [i + "-", count],
      ),
    ),
  );

  const expected = tabs
    .flatMap((_, i) => Array.from({ length: count }, (_, n) => i + "-" + n))
    .sort();
  for (const tab of tabs) {
    await expect
      .poll(() =>
        tab.evaluate(() =>
          JSON.parse(localStorage.getItem("daily-tasks"))
            .map((task) => task.text)
            .sort(),
        ),
      )
      .toEqual(expected);
    await expect
      .poll(() => tab.evaluate(() => window.observedTasks))
      .toEqual(expected);
  }
});
