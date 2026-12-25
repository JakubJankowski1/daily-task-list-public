import { $, el, t, icon, priorityName, dateText, days, lang } from "./ui.js";
import {
  getDayDifference,
  getToday,
  isOverdue,
  parseCalendarDate,
} from "./dates.js";

function control(type, task) {
  const button = el("button", type + "-button icon");
  const label = t(type === "edit" ? "Edit task" : "Delete task");
  button.title = label;
  button.setAttribute("aria-label", label + ": " + task.text);
  button.append(icon(type));
  return button;
}

function schedule(task) {
  const today = getToday();
  const info = el("div", "schedule");
  const { startAt, dueAt } = task;
  const duration = getDayDifference(startAt, dueAt);
  const overdue = isOverdue(task);
  function describe(value) {
    const date = parseCalendarDate(value);
    const distance = date.ordinal - today.ordinal;
    const day =
      distance === 0
        ? t("Today")
        : distance === 1
          ? t("Tomorrow")
          : dateText(value, date.year === today.year ? "short" : "year");
    return day + " " + value.slice(11, 16);
  }
  const labels = [];
  if (startAt) labels.push(describe(startAt));
  if (dueAt) labels.push(describe(dueAt));
  const badge = el(
    "span",
    "date-badge",
    (!dueAt ? t("Start") + " · " : "") + labels.join(" – "),
  );
  badge.prepend(icon("calendar"));

  if (overdue) badge.append(el("span", "overdue-badge", t("Overdue")));
  const details = [];
  if (duration !== null) details.push(t("Duration") + ": " + days(duration));
  if (!task.completed) {
    const start = parseCalendarDate(startAt);
    if (start && start.ordinal > today.ordinal)
      details.push(
        t("Days until start") + ": " + (start.ordinal - today.ordinal),
      );
    if (dueAt) {
      const left = parseCalendarDate(dueAt).ordinal - today.ordinal;
      if (!overdue || left < 0)
        details.push(
          left < 0
            ? t("Overdue") + ": " + days(-left)
            : lang === "en"
              ? days(left) + " left"
              : "Pozostało: " + days(left),
        );
    }
  }
  if (details.length) {
    const disclosure = el("details", "timing");
    const summary = el("summary");
    if (
      !task.completed &&
      dueAt &&
      parseCalendarDate(dueAt).ordinal - today.ordinal > 1
    )
      badge.append(el("span", "remaining", details.at(-1)));
    summary.append(badge, icon("right"));
    disclosure.append(summary, el("small", "", details.join(" · ")));
    info.append(disclosure);
  } else info.append(badge);
  return info;
}
function rowFor(task) {
  const row = el("li", "task-item" + (task.completed ? " completed" : ""));
  row.dataset.taskId = task.id;
  const checkbox = el("input", "task-checkbox");
  checkbox.type = "checkbox";
  checkbox.checked = task.completed;
  checkbox.setAttribute(
    "aria-label",
    t(task.completed ? "Reopen" : "Complete") + ": " + task.text,
  );
  const label = el("label", "check");
  label.append(checkbox, icon("check"));
  const content = el("div", "task-content");
  content.append(el("span", "task-text", task.text));
  if (task.startAt || task.dueAt) content.append(schedule(task));
  const priority = el(
    "span",
    "priority-badge " + task.priority,
    priorityName(task.priority),
  );
  priority.prepend(icon("flag"));
  const actions = el("div", "actions");
  actions.append(control("edit", task), control("delete", task));
  row.append(label, content, priority, actions);
  return row;
}

// Keep the editor node alive across storage notifications and filter changes.
// Rows are immutable snapshots. A new task object invalidates its cached row.
let rows = new WeakMap();
export function invalidateRows() {
  rows = new WeakMap();
}
export function renderList(tasks, editor, hasTasks) {
  const list = $("#task-list");
  const focus = document.activeElement;
  const editing = editor?.node.contains(focus);
  const expanded = new Set(
    [...list.querySelectorAll("details[open]")].map(
      (node) => node.closest("li").dataset.taskId,
    ),
  );
  const nodes = [];
  for (const task of tasks) {
    if (task.id === editor?.before.id) {
      nodes.push(editor.node);
      continue;
    }
    if (!rows.has(task)) {
      const row = rowFor(task);
      const disclosure = expanded.has(task.id) && row.querySelector("details");
      if (disclosure) disclosure.open = true;
      rows.set(task, row);
    }
    nodes.push(rows.get(task));
  }
  if (editor && !nodes.includes(editor.node)) nodes.unshift(editor.node);
  list.replaceChildren(...nodes);
  if (editing) focus.focus({ preventScroll: true });
  $("#empty-state").hidden = nodes.length > 0;
  $("#empty-state h2").textContent = t(
    hasTasks ? "No tasks match this view" : "No tasks yet",
  );
  $("#empty-state p").textContent = t(
    hasTasks
      ? "Try another search or filter."
      : "Add your first task above or explore a sample list.",
  );
  $("#sample").hidden = hasTasks;
}
export function sampleTasks(createTask) {
  function at(offset, hour) {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    const pad = (n) => String(n).padStart(2, "0");
    return (
      date.getFullYear() +
      "-" +
      pad(date.getMonth() + 1) +
      "-" +
      pad(date.getDate()) +
      "T" +
      pad(hour) +
      ":00"
    );
  }
  const items = [
    [
      "Send the revised proposal",
      "Wyślij poprawioną ofertę",
      "high",
      null,
      -1,
      16,
    ],
    [
      "Review the onboarding flow",
      "Sprawdź proces wdrożenia",
      "normal",
      -5,
      0,
      18,
    ],
    [
      "Plan the team workshop",
      "Zaplanuj warsztaty zespołu",
      "high",
      null,
      1,
      11,
    ],
    [
      "Prepare the quarterly roadmap",
      "Przygotuj plan na kwartał",
      "normal",
      2,
      32,
      14,
    ],
    ["Book train tickets", "Kup bilety na pociąg", "low", null, null],
    [
      "Share notes from the design review",
      "Udostępnij notatki z przeglądu projektu",
      "normal",
      -13,
      -3,
      15,
      true,
    ],
    [
      "Update the project brief",
      "Zaktualizuj opis projektu",
      "low",
      -39,
      -8,
      12,
      true,
    ],
  ];
  return items.map(
    ([en, pl, priority, start, end, hour, completed = false]) => ({
      ...createTask(
        lang === "en" ? en : pl,
        priority,
        start === null ? null : at(start, 9),
        end === null ? null : at(end, hour),
      ),
      completed,
    }),
  );
}
