import {
  $,
  t,
  lang,
  preference,
  localize,
  setupTheme,
  dateText,
} from "./ui.js";
import { createTask, visibleTasks, applyAction } from "./tasks.js";
import { createStore } from "./storage.js";
import {
  wallTimeKey,
  isDateRangeValid,
  isValidWallTime,
  getToday,
} from "./dates.js";
import { renderList, invalidateRows, sampleTasks } from "./task-list.js";
import { renderTimeline } from "./timeline.js";

const form = $("#task-form");
const search = $("#task-search");
const tabs = [...document.querySelectorAll("[role=tab]")];
const filters = [...document.querySelectorAll("[data-filter]")];
let filter = "all",
  timeline = false,
  year = getToday().year;
let personal = [],
  demo = null,
  status = "ready",
  editor = null,
  shown = [];
const history = { personal: [], demo: [] };
const tasks = () => demo ?? personal;
const stack = () => (demo ? history.demo : history.personal);
const store = createStore((state) => {
  personal = state.tasks;
  status = state.status;
  if (!demo) {
    if (
      editor &&
      !editor.node.querySelector("form").inert &&
      JSON.stringify(personal.find((task) => task.id === editor.before.id)) !==
        JSON.stringify(editor.before)
    )
      conflict();
    render();
    schedule();
  }
});
let timer;
let personalDraft;
function schedule() {
  clearTimeout(timer);
  const now = Date.now();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  let next = midnight.getTime();
  for (const task of tasks()) {
    if (!task.completed && task.dueAt) {
      const due = Date.parse(task.dueAt);
      if (due >= now) next = Math.min(next, due);
    }
  }
  timer = setTimeout(
    () => {
      invalidateRows();
      render();
      schedule();
    },
    Math.max(1, next - now + 1),
  );
}
function notify(message = "") {
  $("#notice").textContent = t(message);
}
function render() {
  const active = document.activeElement;
  const id = active.closest(".task-item")?.dataset.taskId;
  const matching = visibleTasks(tasks(), filter, search.value);
  $("#today").textContent = dateText(Date.now(), "long");
  $("h1").textContent = t(demo ? "Sample tasks" : "My tasks");
  $("#demo-note").hidden = !demo;
  $("#storage-note").textContent =
    demo || status === "ready"
      ? ""
      : t(
          status === "corrupt"
            ? "Stored data is damaged. Original preserved. Changes are temporary until reload."
            : "Safe storage unavailable. Changes are temporary until reload.",
        );
  $("#footer").textContent =
    !demo && status === "ready" ? t("Saved in this browser only") : "";
  for (const button of filters)
    button.setAttribute(
      "aria-pressed",
      String(filter === button.dataset.filter),
    );
  $("#clear-search").hidden = !search.value;
  tabs.forEach((tab, i) => {
    const selected = Boolean(i) === timeline;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
  });
  $("#list-panel").hidden = timeline;
  $("#timeline-panel").hidden = !timeline;
  $("#timeline-year").value = year;
  if (timeline) {
    shown = renderTimeline(matching, year);
  } else {
    shown = matching;
    renderList(shown, editor, tasks().length > 0 || !!demo);
  }
  const done = tasks().filter((task) => task.completed).length;
  const count = tasks().length - done;
  $("#task-count").textContent =
    lang === "en"
      ? count + " active · " + done + " completed"
      : "Aktywne: " + count + " · Wykonane: " + done;
  $("#clear-completed").hidden = !shown.some(
    (task) => task.completed && task.id !== editor?.before.id,
  );
  $("#undo-bar").hidden = !stack().length;
  $("#undo-bar span").textContent = stack().length
    ? t("Removed") + " · " + stack().at(-1).length
    : "";
  if (id && document.activeElement !== active) {
    const selector = [
      "summary",
      ".task-checkbox",
      ".edit-button",
      ".delete-button",
    ].find((selector) => active.matches(selector));
    if (selector) focusRow(id, selector);
  }
}
function focusRow(id, selector) {
  const row = [...$("#task-list").children].find(
    (item) => item.dataset.taskId === id,
  );
  const target =
    row?.querySelector(selector) ??
    row?.querySelector(".task-checkbox") ??
    $("#task-input");
  focusVisible(target);
}
function focusVisible(target) {
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "nearest", inline: "nearest" });
}
function conflict() {
  $(".form-error", editor.node).textContent = t(
    "This task changed in another tab. Save a copy or cancel to see the latest list.",
  );
  $(".copy", editor.node).hidden = false;
}
async function commit(action) {
  notify();
  const undoStack = stack();
  let result;
  if (demo) {
    result = applyAction(demo, action);
    demo = result.tasks;
  } else result = await store.apply(action);
  if (!result.ok) {
    if (editor && action.type === "update" && action.before === editor.before)
      conflict();
    else notify("The list changed. Review it and try again.");
    render();
    return false;
  }
  if (result.removed) undoStack.push(result.removed);
  if (action.type === "restore") undoStack.pop();
  render();
  schedule();
  return true;
}
function fields(container, task) {
  container.append($("#field-template").content.cloneNode(true));
  for (const input of container.querySelectorAll("input,select")) {
    if (input.name === "priority") input.setAttribute("data-label", "Priority");
    if (task) input.value = task[input.name] ?? "";
    else
      input.id =
        "task-" +
        { startAt: "start-at", dueAt: "due-at", priority: "priority" }[
          input.name
        ];
  }
}
function details(open) {
  $("#options").hidden = !open;
  $("#details").setAttribute("aria-expanded", String(open));
}
function validate(target, original) {
  const { text, startAt, dueAt, priority } = target.elements;
  const error = $(".form-error", target);
  error.textContent = "";
  for (const input of [text, startAt, dueAt]) {
    input.removeAttribute("aria-invalid");
    input.setAttribute("aria-describedby", error.id);
  }
  // An unchanged local time can fall in a DST gap after travel. Preserve
  // the original representation, including seconds normalized by the input.
  const unchanged = (input) =>
    original && wallTimeKey(original[input.name]) === wallTimeKey(input.value);
  const value = (input) =>
    unchanged(input) ? original[input.name] : input.value || null;
  const start = value(startAt),
    due = value(dueAt);
  let invalid;
  let message;
  if (!text.value.trim()) {
    invalid = text;
    message = "Enter a task name.";
  } else {
    for (const input of [startAt, dueAt]) {
      if (
        input.validity.badInput ||
        (!unchanged(input) && !input.validity.valid)
      ) {
        invalid = input;
        message = "Enter a valid date and time.";
        break;
      }
      if (!unchanged(input) && !isValidWallTime(input.value)) {
        invalid = input;
        message =
          "This time does not exist in your time zone. Choose another time.";
        break;
      }
    }
    if (!invalid && !isDateRangeValid(start, due)) {
      invalid = dueAt;
      message = "Check the dates. Due cannot be earlier than start.";
    }
  }
  if (invalid) {
    if (target === form && invalid !== text) details(true);
    error.dataset.message = message;
    error.textContent = t(message);
    invalid.setAttribute("aria-invalid", "true");
    invalid.focus();
    return null;
  }
  return {
    text: text.value.trim(),
    startAt: start,
    dueAt: due,
    priority: priority.value,
  };
}
$("#details").onclick = () => details($("#options").hidden);
form.onsubmit = async (event) => {
  event.preventDefault();
  if (form.ariaBusy === "true") return;
  const data = validate(form);
  if (!data) return;
  const task = createTask(data.text, data.priority, data.startAt, data.dueAt);
  form.ariaBusy = "true";
  const snapshot = new URLSearchParams(new FormData(form)).toString();
  try {
    if (await commit({ type: "add", task })) {
      if (snapshot === new URLSearchParams(new FormData(form)).toString()) {
        form.reset();
        details(false);
      }
      if (!shown.some((item) => item.id === task.id))
        notify("Task added outside the current view.");
      $("#task-input").focus();
    }
  } finally {
    form.ariaBusy = "false";
  }
};
function closeEditor() {
  const { before } = editor;
  editor = null;
  render();
  focusRow(before.id, ".edit-button");
}
function edit(before) {
  if (editor) {
    notify("Finish editing first.");
    $(".edit-task-text").focus();
    return;
  }
  const node = $("#edit-template").content.firstElementChild.cloneNode(true);
  const target = $("form", node);
  fields($(".fields", node), before);
  localize(node);
  target.elements.text.value = before.text;
  editor = { before, node };
  $(".cancel-edit-button", node).onclick = closeEditor;
  target.onkeydown = (event) => {
    if (event.key === "Escape" && target.ariaBusy !== "true") closeEditor();
  };
  async function save(copy) {
    if (target.ariaBusy === "true") return;
    const data = validate(target, before);
    if (!data) return;
    const action = copy
      ? { type: "add", task: { ...before, ...data, id: crypto.randomUUID() } }
      : { type: "update", before, task: data };
    target.ariaBusy = "true";
    target.inert = true;
    try {
      if (await commit(action)) {
        closeEditor();
        if (!demo && status === "ready") notify("Changes saved");
      }
    } finally {
      target.inert = false;
      target.ariaBusy = "false";
    }
  }
  target.onsubmit = (event) => {
    event.preventDefault();
    save(false);
  };
  $(".copy", node).onclick = () => save(true);
  render();
  target.elements.text.focus();
}
const list = $("#task-list");
function taskAt(node) {
  const row = node.closest(".task-item");
  return row && tasks().find((task) => task.id === row.dataset.taskId);
}
list.onchange = async ({ target }) => {
  if (!target.matches(".task-checkbox")) return;
  const before = taskAt(target);
  const slot = [...list.children].indexOf(target.closest("li"));
  target.disabled = true;
  await commit({ type: "update", before, task: { completed: target.checked } });
  // A completed task can move several screens. Continue at the old visual
  // position, falling back to the last row or the selected filter.
  const row = list.children[Math.min(slot, list.children.length - 1)];
  focusVisible(
    row?.querySelector(".task-checkbox, .edit-task-text") ??
      filters.find((button) => button.dataset.filter === filter),
  );
};
list.onclick = async ({ target }) => {
  const button = target.closest(".actions button");
  if (!button) return;
  const task = taskAt(button);
  if (button.matches(".edit-button")) edit(task);
  else {
    const index = shown.indexOf(task);
    if (await commit({ type: "remove", items: [task] }))
      focusRow(shown[index]?.id ?? shown.at(-1)?.id, ".delete-button");
  }
};
$("#clear-completed").onclick = async () => {
  const items = shown.filter(
    (task) => task.completed && task.id !== editor?.before.id,
  );
  if (items.length && (await commit({ type: "remove", items })))
    $("#undo").focus({ preventScroll: true });
};
$("#undo").onclick = async () => {
  if (!stack().length || $("#undo").disabled) return;
  const removed = stack().at(-1);
  $("#undo").disabled = true;
  try {
    if (await commit({ type: "restore", removed })) {
      if (!stack().length) $("#task-input").focus({ preventScroll: true });
      notify("Task restored");
    }
  } finally {
    $("#undo").disabled = false;
  }
};
for (const button of filters)
  button.onclick = () => {
    filter = button.dataset.filter;
    render();
  };
search.oninput = () => render();
$("#clear-search").onclick = () => {
  search.value = "";
  render();
  search.focus();
};
function view(next) {
  if (editor && next) {
    notify("Finish editing first.");
    $(".edit-task-text").focus();
    return;
  }
  timeline = next;
  render();
  tabs[Number(next)].focus();
}
tabs.forEach((tab, i) => {
  tab.onclick = () => view(Boolean(i));
  tab.onkeydown = (event) => {
    if (["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      view(
        event.key === "Home" ? false : event.key === "End" ? true : !timeline,
      );
    }
  };
});
function selectYear(value) {
  year = Math.max(1, Math.min(9999, Math.trunc(value) || getToday().year));
  render();
}
$("#previous-year").onclick = () => selectYear(year - 1);
$("#next-year").onclick = () => selectYear(year + 1);
$("#timeline-year").onchange = (event) =>
  selectYear(Number(event.target.value));
function switchMode(next) {
  if (form.ariaBusy === "true" || editor?.node.querySelector("form").inert)
    return;
  if (next) {
    personalDraft = {
      fields: new FormData(form),
      expanded: !$("#options").hidden,
      query: search.value,
      filter,
      year,
    };
  }
  demo = next;
  history.demo = [];
  editor = null;
  search.value = "";
  filter = "all";
  year = getToday().year;
  timeline = false;
  form.reset();
  details(false);
  for (const field of form.querySelectorAll("[aria-invalid]"))
    field.removeAttribute("aria-invalid");
  if (!next && personalDraft) {
    for (const [name, value] of personalDraft.fields)
      form.elements[name].value = value;
    details(personalDraft.expanded);
    filter = personalDraft.filter;
    year = personalDraft.year;
    search.value = personalDraft.query;
    personalDraft = null;
  }
  $("#task-date-error").textContent = "";
  notify();
  render();
  schedule();
  $("#task-input").focus();
}
$("#sample").onclick = () => switchMode(sampleTasks(createTask));
$("#exit").onclick = () => switchMode(null);
function translate(language) {
  localize(document, language);
  $("#lang").value = lang;
  $("#lang").setAttribute("aria-label", t("Language"));
  invalidateRows();
  if (initialized) {
    notify();
    for (const error of document.querySelectorAll(".form-error")) {
      if (error.textContent && error.dataset.message)
        error.textContent = t(error.dataset.message);
    }
    if (editor && !$(".copy", editor.node).hidden) conflict();
    render();
  }
}
$("#lang").onchange = (event) => {
  preference("lang", event.target.value);
  translate(event.target.value);
};
let initialized = false;
fields($("#options"));
setupTheme();
translate(lang);
await store.start();
initialized = true;
