import assert from "node:assert/strict";
import test from "node:test";
import {
  createTask,
  applyAction,
  readRecords,
  visibleTasks,
} from "../../src/tasks.js";

test("search, filter and stable sorting leave the original list intact", () => {
  const high = createTask("Żółć", "high");
  const tie = createTask("Żółć", "high");
  const low = createTask("Other", "low");
  const due = createTask("Żółć", "low", null, "2027-01-03T11:00");
  const done = { ...high, completed: true, id: "finished" };
  const tasks = Object.freeze([done, low, high, tie, due]);
  assert.deepEqual(visibleTasks(tasks), [due, high, tie, low, done]);
  assert.deepEqual(visibleTasks(tasks, "active", " ŻÓŁĆ "), [due, high, tie]);
  assert.deepEqual(visibleTasks(tasks, "completed"), [done]);
});

test("undo restores the removed rows in original order without reverting unrelated edits", () => {
  const [a, b, c] = ["A", "B", "C"].map((name) => createTask(name));
  const removed = applyAction([a, b, c], { type: "remove", items: [c, a] });
  const revised = { ...b, completed: true };
  const restore = { type: "restore", removed: removed.removed };
  const result = applyAction([revised], restore);
  assert.deepEqual(result.tasks, [a, revised, c]);
  assert.equal(applyAction(result.tasks, restore).reason, "conflict");
});

test("invalid inputs cannot enter the list through mutations or coercion", () => {
  const base = createTask("Test");
  for (const patch of [
    { text: "   " },
    { priority: "urgent" },
    { completed: "false" },
    { dueAt: 0 },
    { startAt: "2026-03-04T10:00", dueAt: "2026-03-04T09:00" },
  ]) {
    const task = { ...base, ...patch };
    assert.equal(applyAction([], { type: "add", task }).reason, "invalid");
    assert.equal(readRecords([task]).corrupt, true);
  }
  assert.equal(
    applyAction([], { type: "add", task: createTask("x".repeat(121)) }).reason,
    "invalid",
  );
});

test("adding a duplicate ID fails without replacing the existing record", () => {
  const saved = createTask("Original");
  const tasks = Object.freeze([saved]);
  const result = applyAction(tasks, {
    type: "add",
    task: { ...saved, text: "Collision" },
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "conflict");
  assert.deepEqual(result.tasks, [saved]);
});

test("undo keeps newer additions ahead of restored rows, including adjacent removals", () => {
  const [a, b, c, d] = ["A", "B", "C", "D"].map((name) => createTask(name));
  const remove = (tasks, items) =>
    applyAction(tasks, { type: "remove", items }).removed;
  const restore = (tasks, removed) =>
    applyAction(tasks, { type: "restore", removed }).tasks;
  assert.deepEqual(restore([c, a], remove([a, b], [b])), [c, a, b]);
  assert.deepEqual(restore([d, c], remove([a, b, c], [a, b])), [d, a, b, c]);
  assert.deepEqual(restore([d], remove([a, b], [a, b])), [d, a, b]);
  assert.deepEqual(restore([d, c], remove([a, b, c], [b])), [d, b, c]);
});
