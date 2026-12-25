const paths = {
  list: "M9 6h12M9 12h12M9 18h12M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2",
  timeline: "M3 5h8v3H3zM8 11h10v3H8zM15 17h6v3h-6z",
  moon: "M20 14A9 9 0 0 1 10 3a9 9 0 1 0 10 11Z",
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
  search: "M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5 5",
  plus: "M5 12h14M12 5v14",
  close: "M6 6l12 12M6 18 18 6",
  details:
    "M3 7h3m4 0h11M3 17h11m4 0h3M10 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm8 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z",
  edit: "M15 5l4 4M4 16 17 3q1-1 2 0l2 2q1 1 0 2L8 20l-5 1Z",
  delete: "M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7",
  flag: "M5 21V4q4-3 8 0t7 0v10q-3 3-7 0t-8 0",
  calendar: "M4 5h16v16H4ZM8 3v4m8-4v4M4 10h16",
  left: "M15 6l-6 6 6 6",
  right: "M9 6l6 6-6 6",
  check: "M5 12l5 5L20 7",
  undo: "M9 4 3 10l6 6M3 10h11q7 0 7 9",
  demo: "M8 4 20 12 8 20Z",
};
const polish = {
  "Dark mode": "Tryb ciemny",
  View: "Widok",
  List: "Lista",
  Timeline: "Harmonogram",
  "Sample tasks · Changes are temporary": "Przykłady · Zmiany są tymczasowe",
  "Exit demo": "Zakończ demo",
  "New task": "Nowe zadanie",
  "What needs to be done?": "Co chcesz zrobić?",
  "Task details": "Szczegóły zadania",
  "Add task": "Dodaj",
  Status: "Status",
  All: "Wszystkie",
  Active: "Aktywne",
  Completed: "Wykonane",
  "Search tasks": "Szukaj zadań",
  "Clear search": "Wyczyść wyszukiwanie",
  Tasks: "Zadania",
  "Try with sample tasks": "Wypróbuj przykładowe zadania",
  "Previous year": "Poprzedni rok",
  Year: "Rok",
  "Next year": "Następny rok",
  "Annual timeline": "Roczny harmonogram",
  "No scheduled tasks this year": "Brak zaplanowanych zadań w tym roku",
  "Clear completed": "Usuń wykonane",
  Undo: "Cofnij",
  Start: "Początek",
  Due: "Termin",
  Priority: "Priorytet",
  Low: "Niski",
  Normal: "Normalny",
  High: "Wysoki",
  "Task name": "Treść zadania",
  Cancel: "Anuluj",
  "Save as new": "Zapisz jako nowe",
  Save: "Zapisz",
  "My tasks": "Moje zadania",
  "Sample tasks": "Przykładowe zadania",
  "Edit task": "Edytuj zadanie",
  "Delete task": "Usuń zadanie",
  Complete: "Wykonaj",
  Reopen: "Przywróć",
  Overdue: "Po terminie",
  Today: "Dzisiaj",
  Tomorrow: "Jutro",
  "No tasks yet": "Nie masz jeszcze zadań",
  "Add your first task above or explore a sample list.":
    "Dodaj pierwsze zadanie lub sprawdź przykładową listę.",
  "Enter a valid date and time.": "Wpisz poprawną datę i godzinę.",
  "This time does not exist in your time zone. Choose another time.":
    "Ta godzina nie istnieje w Twojej strefie czasowej. Wybierz inną godzinę.",
  "Try another search or filter.": "Zmień zapytanie lub filtr.",
  "Saved in this browser only": "Zapis lokalny w tej przeglądarce",
  "Enter a task name.": "Wpisz treść zadania.",
  "Check the dates. Due cannot be earlier than start.":
    "Sprawdź daty. Termin nie może poprzedzać rozpoczęcia.",
  "This task changed in another tab. Save a copy or cancel to see the latest list.":
    "Zadanie zmieniono w innej karcie. Zapisz kopię lub anuluj, aby zobaczyć aktualną listę.",
  "The list changed. Review it and try again.":
    "Lista się zmieniła. Sprawdź ją i spróbuj ponownie.",
  "Finish editing first.": "Najpierw zakończ edycję.",
  "Stored data is damaged. Original preserved. Changes are temporary until reload.":
    "Dane są uszkodzone. Oryginał zachowany. Zmiany znikną po odświeżeniu.",
  "Safe storage unavailable. Changes are temporary until reload.":
    "Bezpieczny zapis jest niedostępny. Zmiany znikną po odświeżeniu.",
  "Task added outside the current view.":
    "Dodano zadanie poza bieżącym widokiem.",
  Task: "Zadanie",
  Undated: "Bez daty",
  Removed: "Usunięto",
  Language: "Język",
  Duration: "Czas trwania",
  "Days until start": "Dni do rozpoczęcia",
  "No tasks match this view": "Brak zadań w tym widoku",
  "Task restored": "Przywrócono zadanie",
  "Changes saved": "Zapisano zmiany",
};
export const $ = (selector, root = document) => root.querySelector(selector);
export function el(tag, cls = "", text = "") {
  const node = document.createElement(tag);
  node.className = cls;
  node.textContent = text;
  return node;
}
export function preference(key, value) {
  try {
    if (value !== undefined) localStorage.setItem("daily-" + key, value);
    return localStorage.getItem("daily-" + key);
  } catch {
    return null;
  }
}
export let lang = preference("lang") === "pl" ? "pl" : "en";
export const t = (text) => (lang === "pl" ? (polish[text] ?? text) : text);
export function icon(name) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(ns, "path");
  path.setAttribute("d", paths[name]);
  svg.append(path);
  return svg;
}
export function localize(root, language = lang) {
  lang = language;
  document.documentElement.lang = lang;
  for (const node of root.querySelectorAll("[data-t]"))
    node.textContent = t(node.dataset.t);
  for (const node of root.querySelectorAll("[data-label]")) {
    const value = t(node.dataset.label);
    node.setAttribute("aria-label", value);
    if (node.tagName === "BUTTON") node.title = value;
  }
  for (const node of root.querySelectorAll("[data-icon]")) {
    node.querySelector("svg")?.remove();
    node.prepend(icon(node.dataset.icon));
  }
  for (const node of root.querySelectorAll("[data-placeholder]"))
    node.placeholder = t(node.dataset.placeholder);
}
export function setupTheme() {
  const media = matchMedia("(prefers-color-scheme: dark)");
  let choice = preference("theme");
  function update() {
    const dark = choice ? choice === "dark" : media.matches;
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    $("#theme").setAttribute("aria-pressed", String(dark));
    $("#theme").replaceChildren(icon(dark ? "sun" : "moon"));
  }
  media.onchange = update;
  $("#theme").onclick = () => {
    choice =
      document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    preference("theme", choice);
    update();
  };
  update();
}
const formats = new Map();
export function dateText(value, mode = "short") {
  const key = lang + mode;
  const options = {
    long: { weekday: "long", day: "numeric", month: "long", year: "numeric" },
    month: { month: "short" },
    short: { day: "numeric", month: "short" },
    year: { day: "numeric", month: "short", year: "numeric" },
    time: { hour: "2-digit", minute: "2-digit", hourCycle: "h23" },
  };
  if (!formats.has(key))
    formats.set(
      key,
      new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "pl-PL", options[mode]),
    );
  return formats.get(key).format(new Date(value));
}
export function days(n) {
  return (
    n +
    " " +
    (lang === "en" ? (n === 1 ? "day" : "days") : n === 1 ? "dzień" : "dni")
  );
}
export function priorityName(priority) {
  return t(priority[0].toUpperCase() + priority.slice(1));
}
