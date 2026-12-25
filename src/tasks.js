import { isDateRangeValid } from "./dates.js";

const legacyDefaults = {
  completed: false,
  priority: "normal",
  startAt: null,
  dueAt: null,
};
const priorities = ["high", "normal", "low"];

export function createTask(
  text,
  priority = "normal",
  startAt = null,
  dueAt = null,
) {
  return {
    id: crypto.randomUUID(),
    text: text.trim(),
    completed: false,
    priority,
    startAt: startAt || null,
    dueAt: dueAt || null,
  };
}

function isValid(task) {
  return (
    typeof task?.id === "string" &&
    task.id.trim().length > 0 &&
    typeof task.text === "string" &&
    task.text.trim().length > 0 &&
    typeof task.completed === "boolean" &&
    priorities.includes(task.priority) &&
    [task.startAt, task.dueAt].every(
      (value) => value === null || (typeof value === "string" && value !== ""),
    ) &&
    isDateRangeValid(task.startAt, task.dueAt)
  );
}

// Only recover fields with a well-defined legacy default. Preserve unknown
// fields (including nested objects) through both migration and later updates.
export function readRecords(records) {
  const ids = new Set();
  const tasks = [];
  let corrupt = false;
  let migrated = false;
  for (const record of records) {
    const task = { ...record };
    for (const [field, value] of Object.entries(legacyDefaults)) {
      if (!Object.hasOwn(task, field)) {
        task[field] = value;
        migrated = true;
      }
    }
    if (typeof task.id !== "string" || !task.id.trim() || ids.has(task.id)) {
      task.id = crypto.randomUUID();
      migrated = true;
    }
    if (!isValid(task)) {
      corrupt = true;
      continue;
    }
    ids.add(task.id);
    tasks.push(task);
  }
  return { tasks, corrupt, migrated };
}

export function visibleTasks(tasks, filter = "all", query = "") {
  const needle = query.trim().toLowerCase();
  const matching = tasks.filter(
    (task) =>
      (filter !== "active" || !task.completed) &&
      (filter !== "completed" || task.completed) &&
      (!needle || task.text.toLowerCase().includes(needle)),
  );
  // Earlier deadlines (including overdue tasks) come first. Stable sort
  // preserves insertion order for ties and for completed tasks.
  return matching.sort((a, b) => {
    if (a.completed !== b.completed)
      return Number(a.completed) - Number(b.completed);
    if (a.completed) return 0;
    if (Boolean(a.dueAt) !== Boolean(b.dueAt)) return a.dueAt ? -1 : 1;
    return (
      (a.dueAt && Date.parse(a.dueAt) - Date.parse(b.dueAt)) ||
      priorities.indexOf(a.priority) - priorities.indexOf(b.priority)
    );
  });
}

function unchanged(current, snapshot) {
  return !!current && JSON.stringify(current) === JSON.stringify(snapshot);
}

export function applyAction(tasks, action) {
  const fail = (reason) => ({ ok: false, reason, tasks });
  const result = (next) => ({ ok: true, tasks: next });
  const { type, task, before, items, removed } = action;
  switch (type) {
    case "add":
      if (!isValid(task) || task.text.length > 120) return fail("invalid");
      if (tasks.some((row) => row.id === task.id)) return fail("conflict");
      return result([task, ...tasks]);
    case "update": {
      if (
        !unchanged(
          tasks.find((row) => row.id === before.id),
          before,
        )
      )
        return fail("conflict");
      const next = { ...before, ...task };
      if (
        !isValid(next) ||
        next.id !== before.id ||
        (next.text !== before.text && next.text.length > 120)
      )
        return fail("invalid");
      return result(tasks.map((row) => (row.id === before.id ? next : row)));
    }
    case "remove": {
      const byId = new Map(tasks.map((row) => [row.id, row]));
      if (
        !items.length ||
        !items.every((item) => unchanged(byId.get(item.id), item))
      )
        return fail("conflict");
      const ids = new Set(items.map((item) => item.id));
      const deleted = [];
      const remaining = tasks.filter((row) => !ids.has(row.id));
      // Adjacent removals share a surviving successor. Keep the immediate
      // predecessor too, since earlier deleted rows are restored first.
      let nextId;
      for (let i = tasks.length - 1; i >= 0; i--) {
        const row = tasks[i];
        if (ids.has(row.id))
          deleted.push({ task: row, previousId: tasks[i - 1]?.id, nextId });
        else nextId = row.id;
      }
      return { ...result(remaining), removed: deleted.reverse() };
    }
    case "restore": {
      const next = [...tasks];
      const ids = new Set(tasks.map((row) => row.id));
      for (const row of removed) {
        if (!isValid(row.task)) return fail("invalid");
        if (ids.has(row.task.id)) return fail("conflict");
        ids.add(row.task.id);
        const previous = next.findIndex((item) => item.id === row.previousId);
        const position =
          previous >= 0
            ? previous + 1
            : next.findIndex((item) => item.id === row.nextId);
        // Additions are prepended. With neither anchor left, older rows go last.
        next.splice(position < 0 ? next.length : position, 0, row.task);
      }
      return result(next);
    }
    default:
      return fail("invalid");
  }
}
