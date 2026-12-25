import { $, el, t, dateText } from "./ui.js";
import { getTimelineEntry, getYearAxis, getToday, ordinal } from "./dates.js";

// Follow the closest scheduled day until the user pans. Keep the chosen
// position through filtering, hidden tabs and viewport changes.
const scroller = $("#timeline-scroll");
let position;

function reveal() {
  if (!position || !scroller.clientWidth) return;
  const axis = $(".timeline-months");
  const width = axis.offsetWidth;
  const viewport = scroller.clientWidth - axis.offsetLeft;
  if (viewport <= 0) return;
  scroller.scrollLeft =
    position.manual ?? position.target * width - viewport / 2;
  position.applied = scroller.scrollLeft;
  position.viewport = viewport;
}

scroller.addEventListener("scroll", () => {
  if (!position || !scroller.clientWidth) return;
  // Resizing can clamp scrollLeft before the observer runs.
  const viewport = scroller.clientWidth - $(".timeline-months").offsetLeft;
  if (
    position.viewport === viewport &&
    scroller.scrollLeft !== position.applied
  )
    position.manual = scroller.scrollLeft;
});
new ResizeObserver(reveal).observe(scroller);

export function renderTimeline(tasks, year) {
  const axis = getYearAxis(year);
  const today = getToday();
  const months = el("div", "timeline-months");
  for (let i = 1; i <= 12; i++) {
    const month = el("span", "", dateText(new Date(2024, i - 1, 1), "month"));
    month.style.width =
      ((ordinal(year, i + 1) - ordinal(year, i)) / axis.span) * 100 + "%";
    months.append(month);
  }
  const header = el("div", "timeline-header");
  header.append(el("strong", "timeline-task-name", t("Task")), months);
  const timeline = $("#timeline");
  timeline.replaceChildren(header);
  const entries = [];
  const target =
    year === today.year ? (today.ordinal - axis.start) / axis.span : 0;
  let closest;
  for (const task of tasks) {
    const entry = getTimelineEntry(task, year);
    if (!entry) continue;
    entries.push(task);
    const day =
      Math.max(entry.left, Math.min(target * 100, entry.left + entry.width)) /
      100;
    if (
      closest === undefined ||
      Math.abs(target - day) < Math.abs(target - closest)
    )
      closest = day;
    const row = el(
      "div",
      "timeline-row" + (task.completed ? " completed" : ""),
    );
    const name = el("div", "timeline-task-name");
    name.append(el("span", "task-text", task.text));
    const label = [task.startAt, task.dueAt]
      .filter(Boolean)
      .map((value) =>
        dateText(value, Number(value.slice(0, 4)) === year ? "short" : "year"),
      )
      .join(" – ");
    const prefix =
      entry.type === "start"
        ? t("Start") + ": "
        : entry.type === "due"
          ? t("Due") + ": "
          : "";
    name.append(el("small", "", prefix + label));
    const track = el("div", "timeline-track");
    const grid = months.cloneNode(true);
    grid.className = "timeline-grid";
    grid.setAttribute("aria-hidden", "true");
    const bar = el(
      "div",
      "timeline-bar " + task.priority + " timeline-" + entry.type,
    );
    for (const property of ["left", "width"]) {
      bar.style.setProperty("--" + property, entry[property] + "%");
    }
    bar.classList.toggle("continues-before", entry.continuesBefore);
    bar.classList.toggle("continues-after", entry.continuesAfter);
    bar.title = task.text + " · " + prefix + label;
    track.append(grid, bar);
    row.append(name, track);
    timeline.append(row);
  }
  if (today.year === year) {
    const line = el("div", "today-line");
    line.style.left = ((today.ordinal - axis.start) / axis.span) * 100 + "%";
    months.append(line);
  }
  $("#timeline-scroll").hidden = !entries.length;
  $("#timeline-empty").hidden = !!entries.length;
  const skipped = tasks.filter((task) => !task.startAt && !task.dueAt).length;
  $("#timeline-skipped").textContent = skipped
    ? t("Undated") + " · " + skipped
    : "";
  if (entries.length) {
    const demo = !$("#demo-note").hidden;
    if (position?.year !== year || position.demo !== demo)
      position = { year, demo, target: closest };
    reveal();
  }
  return entries;
}
