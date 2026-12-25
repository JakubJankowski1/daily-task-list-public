import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, existsSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { cpus, platform, release, arch } from "node:os";
import { extname } from "node:path";
import { chromium } from "playwright";

const output = process.argv[2];
if (!output) throw new Error("Provide an output JSON path");
const files = new Map();
const hash = createHash("sha256");
for (const dir of [".", "src"]) {
  if (!existsSync(dir)) continue;
  for (const entry of readdirSync(dir, { recursive: dir === "src" }).sort()) {
    const name = (dir === "." ? "" : "src/") + entry.replaceAll("\\", "/");
    if (
      !/^(index\.html|script\.js|[^/]+\.(css|svg)|src\/.+\.(js|css|svg))$/.test(
        name,
      )
    )
      continue;
    const bytes = readFileSync(name);
    hash.update(name).update(bytes);
    files.set("/" + name, bytes);
  }
}
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".svg": "image/svg+xml",
};
const server = createServer(({ url }, res) => {
  const path = url === "/" ? "/index.html" : url.split("?")[0];
  if (!files.has(path)) return res.writeHead(404).end();
  res
    .writeHead(200, { "Content-Type": types[extname(path)] })
    .end(files.get(path));
});
const now = "2026-06-15T10:00:00Z";
const viewport = { width: 1366, height: 900 };
const warmups = 3;
const repeats = 15;
const browser = await chromium.launch({ channel: "chrome" });
try {
  const result = {
    captured: new Date().toISOString(),
    revision: execFileSync("git", ["rev-parse", "HEAD"], {
      encoding: "utf8",
    }).trim(),
    assetsSha256: hash.digest("hex"),
    environment: {
      os: [platform(), release(), arch()].join(" "),
      cpu: cpus()[0].model,
      cores: cpus().length,
      node: process.version,
      playwright: createRequire(import.meta.url)("playwright/package.json")
        .version,
      chrome: browser.version(),
    },
    protocol: {
      version: 1,
      now,
      viewport,
      warmups,
      repeats,
      timezoneId: "UTC",
      locale: "en-US",
      reducedMotion: "reduce",
    },
    measurements: [],
  };
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  for (const count of [50, 100, 500, 1000]) {
    const page = await browser.newPage({
      viewport,
      timezoneId: "UTC",
      locale: "en-US",
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.clock.setFixedTime(new Date(now));
    await page.addInitScript((size) => {
      const stamp = (offset) =>
        new Date(Date.UTC(2026, 5, 15 + offset, 12)).toISOString().slice(0, 16);
      const tasks = Array.from({ length: size }, (_, i) => ({
        id: "task-" + i,
        text: (i % 2 ? "Report" : "Article") + " #" + i,
        completed: i % 5 === 0,
        priority: ["high", "normal", "low"][i % 3],
        startAt: stamp((i % 60) - 30),
        dueAt: stamp((i % 60) - 25),
      }));
      localStorage.setItem("daily-tasks", JSON.stringify(tasks));
    }, count);
    await page.goto("http://127.0.0.1:" + server.address().port + "/");
    await page.waitForFunction(
      (size) => document.querySelectorAll("#task-list > li").length === size,
      count,
    );
    for (const operation of ["search", "filter", "render"]) {
      const samples = await page.evaluate(
        async ({ operation, count, warmups, repeats }) => {
          const search = document.querySelector("#task-search");
          const query = (text) => {
            search.value = text;
            search.dispatchEvent(new Event("input", { bubbles: true }));
          };
          const filter = (value) =>
            document.querySelector('[data-filter="' + value + '"]').click();
          const frame = () =>
            new Promise((resolve) => requestAnimationFrame(() => resolve()));
          const waitTwo = async () => {
            await frame();
            await frame();
          };
          // Check task identities outside the timed interval. Both title groups
          // have the same size, so counts alone cannot validate a search.
          const all = Array.from({ length: count }, (_, i) => "task-" + i);
          const initial = operation === "render" ? [] : all;
          const expected = all.filter((_, i) => {
            if (operation === "search") return i % 2 === 1;
            if (operation === "filter") return i % 5 !== 0;
            return true;
          });
          const check = (ids) => {
            const remaining = new Set(ids);
            for (const row of document.querySelectorAll("#task-list > li")) {
              const id = row.dataset.taskId;
              if (!remaining.delete(id))
                throw new Error(
                  operation + ": unexpected or duplicate task " + id,
                );
            }
            if (remaining.size)
              throw new Error(
                operation + ": missing " + remaining.size + " tasks",
              );
          };
          const samples = [];
          for (let i = 0; i < warmups + repeats; i++) {
            if (operation === "filter") filter("all");
            else query(operation === "render" ? "no matches" : "");
            await waitTwo();
            check(initial);
            const start = performance.now();
            if (operation === "filter") filter("active");
            else query(operation === "search" ? "report" : "");
            const syncMs = performance.now() - start;
            await waitTwo();
            const frameMs = performance.now() - start;
            check(expected);
            if (i >= warmups) samples.push({ syncMs, frameMs });
          }
          if (operation === "filter") filter("all");
          else query("");
          await waitTwo();
          return samples;
        },
        { operation, count, warmups, repeats },
      );
      result.measurements.push({ count, operation, samples });
      console.log(
        count,
        operation,
        samples.map((s) => s.syncMs).sort((a, b) => a - b)[
          Math.floor(repeats / 2)
        ],
      );
    }
    await page.close();
    if (errors.length) throw new Error(errors.join("\n"));
  }
  writeFileSync(output, JSON.stringify(result, null, 2) + "\n");
} finally {
  await browser.close();
  server.close();
}
