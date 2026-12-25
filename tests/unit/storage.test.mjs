import assert from "node:assert/strict";
import test from "node:test";
import { createStore, STORAGE_KEY } from "../../src/storage.js";
import { createTask } from "../../src/tasks.js";

function fixture(initial = null) {
  let raw = initial;
  let queue = Promise.resolve();
  const listeners = new EventTarget();
  const env = {
    addEventListener: listeners.addEventListener.bind(listeners),
    removeEventListener: listeners.removeEventListener.bind(listeners),
    navigator: {
      locks: {
        request(key, operation) {
          assert.equal(key, STORAGE_KEY);
          queue = queue.then(operation);
          return queue;
        },
      },
    },
    localStorage: {
      getItem() {
        return raw;
      },
      setItem(key, value) {
        assert.equal(key, STORAGE_KEY);
        raw = value;
      },
    },
  };
  const tab = () => {
    let state;
    const store = createStore((next) => {
      state = next;
    }, env);
    return { store, state: () => state };
  };
  function dispatch(key) {
    listeners.dispatchEvent(
      Object.assign(new Event("storage"), { key, newValue: "[]" }),
    );
    return queue;
  }
  return { env, raw: () => raw, tab, dispatch };
}

test("malformed payloads never get replaced, even after a local edit", async () => {
  for (const raw of [
    "{",
    "null",
    "{}",
    '[{"text":"Valid"},null]',
    '[{"text":"A","completed":"false"}]',
  ]) {
    const db = fixture(raw);
    const { store, state } = db.tab();
    await store.start();
    assert.equal(state().status, "corrupt");
    await store.apply({ type: "add", task: createTask("Temporary") });
    assert.equal(state().tasks[0].text, "Temporary");
    assert.equal(db.raw(), raw);
  }
});

test("migration repairs duplicate IDs once and preserves extension fields during updates", async () => {
  const db = fixture(
    JSON.stringify([
      { id: "x", text: "A" },
      {
        id: "x",
        text: "B",
        subtasks: [{ id: "child", text: "C" }],
        description: "legacy",
      },
    ]),
  );
  const { store, state } = db.tab();
  await store.start();
  const [a, b] = state().tasks;
  assert.notEqual(a.id, b.id);
  assert.equal(b.startAt, null);
  assert.equal(b.priority, "normal");
  const result = await store.apply({
    type: "update",
    before: b,
    task: { text: "B2" },
  });
  assert.equal(result.ok, true);
  const saved = JSON.parse(db.raw());
  assert.deepEqual(saved, [a, { ...b, text: "B2" }]);
  assert.deepEqual(saved[1].subtasks, [{ id: "child", text: "C" }]);
  assert.equal(saved[1].description, "legacy");
});

test("concurrent writers re-read inside a lock even if no storage event arrives", async () => {
  const db = fixture();
  const a = db.tab();
  const b = db.tab();
  await Promise.all([a.store.start(), b.store.start()]);
  const first = createTask("First");
  const second = createTask("Second");
  await Promise.all([
    a.store.apply({ type: "add", task: first }),
    b.store.apply({ type: "add", task: second }),
  ]);
  assert.deepEqual(JSON.parse(db.raw()), [second, first]);

  const edit = { type: "update", before: first, task: { text: "Revised" } };
  await b.store.apply(edit);
  const stale = await a.store.apply({ ...edit, task: { text: "Other edit" } });
  assert.equal(stale.reason, "conflict");
  assert.equal(a.state().tasks[1].text, "Revised");
  const bulk = await a.store.apply({ type: "remove", items: [first, second] });
  assert.equal(bulk.reason, "conflict");
  assert.equal(JSON.parse(db.raw()).length, 2);

  await b.store.apply({ type: "remove", items: [second] });
  const deleted = await a.store.apply({
    type: "update",
    before: second,
    task: { completed: true },
  });
  assert.equal(deleted.reason, "conflict");
  assert.equal(JSON.parse(db.raw()).length, 1);
});

test("missing Web Locks, denied lock requests or quota failures keep edits in memory", async () => {
  for (const mode of ["missing", "denied", "quota"]) {
    const raw = JSON.stringify([createTask("Saved")]);
    const db = fixture(raw);
    if (mode === "missing") delete db.env.navigator.locks;
    if (mode === "denied")
      db.env.navigator.locks.request = () =>
        Promise.reject(new Error("Denied"));
    if (mode === "quota")
      db.env.localStorage.setItem = () => {
        throw new Error("Quota");
      };
    const { store, state } = db.tab();
    await store.start();
    await store.apply({ type: "add", task: createTask("New") });
    await store.apply({ type: "add", task: createTask("Newest") });
    assert.equal(state().status, mode === "missing" ? "unlocked" : "memory");
    assert.deepEqual(
      state().tasks.map((task) => task.text),
      ["Newest", "New", "Saved"],
    );
    assert.equal(db.raw(), raw);
  }
});

test("losing read access after initialization keeps the last snapshot", async () => {
  const db = fixture(JSON.stringify([createTask("Saved")]));
  const { store, state } = db.tab();
  await store.start();
  db.env.localStorage.getItem = () => {
    throw new Error("Blocked");
  };
  await store.apply({ type: "add", task: createTask("New") });
  assert.equal(state().status, "memory");
  assert.equal(state().tasks.length, 2);
});

test("storage events refresh a passive subscriber from disk until it stops", async () => {
  const db = fixture();
  const { store, state } = db.tab();
  await store.start();
  const remote = createTask("From another tab");
  db.env.localStorage.setItem(STORAGE_KEY, JSON.stringify([remote]));
  await db.dispatch("unrelated");
  assert.deepEqual(state().tasks, []);
  await db.dispatch(STORAGE_KEY);
  assert.deepEqual(state().tasks, [remote]);
  db.env.localStorage.setItem(STORAGE_KEY, null);
  await db.dispatch(null);
  assert.deepEqual(state().tasks, []);
  store.stop();
  db.env.localStorage.setItem(STORAGE_KEY, JSON.stringify([remote]));
  await db.dispatch(STORAGE_KEY);
  assert.deepEqual(state().tasks, []);
});

test("saved local times survive travel and a title edit without disabling persistence", async () => {
  const previous = process.env.TZ;
  const trip = createTask(
    "Travel",
    "normal",
    "2026-03-29T02:45",
    "2026-03-29T03:15",
  );
  const other = createTask("Other");
  try {
    for (const zone of ["UTC", "America/New_York", "Europe/Warsaw"]) {
      process.env.TZ = zone;
      const db = fixture(JSON.stringify([trip, other]));
      const { store, state } = db.tab();
      await store.start();
      assert.equal(state().status, "ready", zone);
      assert.deepEqual(state().tasks, [trip, other]);
      await store.apply({
        type: "update",
        before: trip,
        task: { text: "Trip" },
      });
      assert.deepEqual(JSON.parse(db.raw()), [
        { ...trip, text: "Trip" },
        other,
      ]);
    }
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});

test("a writer reads the remote snapshot delivered after lock handoff", async () => {
  const db = fixture("[]");
  const { store } = db.tab();
  await store.start();
  const remote = createTask("Remote");
  const local = createTask("Local");
  const request = db.env.navigator.locks.request;
  let visible = "[]";
  const storage = db.env.localStorage;
  storage.setItem(STORAGE_KEY, JSON.stringify([remote]));
  storage.getItem = () => visible;
  db.env.navigator.locks.request = (key, operation) =>
    request(key, () => {
      // The other tab committed, but this tab's cache has a pending update.
      setTimeout(() => {
        visible = db.raw();
      }, 5);
      return operation();
    });
  await store.apply({ type: "add", task: local });
  assert.deepEqual(JSON.parse(db.raw()), [local, remote]);
});
