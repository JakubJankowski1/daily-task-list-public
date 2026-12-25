import { applyAction, readRecords } from "./tasks.js";

export const STORAGE_KEY = "daily-tasks";

// Some engines publish a localStorage snapshot at the end of the task.
// Keep the lock across that boundary before another tab can read it.
function nextTask() {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      port2.close();
      resolve();
    };
    port2.postMessage(null);
  });
}

function decode(raw) {
  if (raw === null) return { tasks: [], corrupt: false };
  try {
    const records = JSON.parse(raw);
    if (Array.isArray(records)) return readRecords(records);
  } catch {
    // Invalid payloads must never be replaced with an empty list.
  }
  return { tasks: [], corrupt: true };
}

// The snapshot read and write occur under a single origin-wide lock.
// A storage event is a hint to refresh, never an authoritative snapshot.
export function createStore(onChange, env = globalThis) {
  let tasks = [];
  let status = "ready";
  let initialized = false;

  function transact(action, fallback) {
    let raw;
    let migrate = false;
    if (status === "ready") {
      try {
        raw = env.localStorage.getItem(STORAGE_KEY);
      } catch {
        status = "memory";
      }
      if (status === "ready") {
        const payload = decode(raw);
        migrate = raw === null || payload.migrated;
        if (!payload.corrupt || !initialized) tasks = payload.tasks;
        if (payload.corrupt) status = "corrupt";
        else if (fallback) status = fallback;
      }
    }

    const result = action ? applyAction(tasks, action) : { ok: true, tasks };
    tasks = result.tasks;
    if (status === "ready" && (migrate || (action && result.ok))) {
      try {
        // Old app versions may not cooperate with Web Locks. A final check
        // narrows that window but cannot make non-cooperating writers atomic.
        if (env.localStorage.getItem(STORAGE_KEY) !== raw) status = "memory";
        else env.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
      } catch {
        // Keep edits visible. Do not mix unsaved changes with later disk data.
        status = "memory";
      }
    }
    initialized = true;
    onChange({ tasks, status });
    return result;
  }

  async function run(action) {
    if (status !== "ready") return transact(action);
    let entered = false;
    try {
      if (env.navigator?.locks) {
        return await env.navigator.locks.request(STORAGE_KEY, async () => {
          entered = true;
          // WebKit can deliver a previous writer's storage update several
          // tasks after lock handoff. Allow about one 60 Hz frame for the
          // receiving cache to settle. A timer also runs in hidden tabs.
          if (action) await new Promise((resolve) => setTimeout(resolve, 16));
          const result = transact(action);
          await nextTask();
          return result;
        });
      }
    } catch (error) {
      // Only a failure to acquire the lock warrants a fallback; never repeat
      // an action if the callback itself threw.
      if (entered) throw error;
      return transact(action, "memory");
    }
    return transact(action, "unlocked");
  }

  function refresh(event) {
    if (
      status === "ready" &&
      (event.key === STORAGE_KEY || event.key === null)
    ) {
      void run();
    }
  }

  return {
    start() {
      env.addEventListener("storage", refresh);
      return run();
    },
    apply: run,
    stop() {
      env.removeEventListener("storage", refresh);
    },
  };
}
