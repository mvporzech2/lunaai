// Motyw jasny, ciemny albo taki jak w systemie. Wybór jest zapisany na tym urządzeniu.
export type Theme = "light" | "dark" | "system";
const KEY = "luna-motyw";
const media = matchMedia("(prefers-color-scheme: dark)");

export const savedTheme = (): Theme => {
  const t = localStorage.getItem(KEY);
  return t === "dark" || t === "system" ? t : "light";
};

function paint(fade: boolean) {
  const t = savedTheme(), dark = t === "dark" || (t === "system" && media.matches), root = document.documentElement;
  if (fade) {
    // Krótkie, miękkie przejście kolorów całej strony.
    root.classList.add("theme-fade");
    setTimeout(() => root.classList.remove("theme-fade"), 500);
  }
  root.dataset.theme = dark ? "dark" : "light";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0e1526" : "#eaf2fb");
}

export function setTheme(t: Theme) {
  localStorage.setItem(KEY, t);
  paint(true);
}

paint(false);
media.addEventListener("change", () => { if (savedTheme() === "system") paint(true); });

// Kolory z nastroju: cała strona lekko zmienia odcień razem z nastrojem zapisanym na dziś. „Tak sobie” to zwykłe barwy Luny.
const MOOD = "luna-kolory";
let mood: number | null = null, fading = 0;
export const moodColors = () => localStorage.getItem(MOOD) !== "nie";
function tint() {
  const root = document.documentElement, next = mood && moodColors() ? String(mood) : undefined;
  if (root.dataset.mood === next) return;
  root.classList.add("mood-fade");
  clearTimeout(fading);
  fading = window.setTimeout(() => root.classList.remove("mood-fade"), 1800);
  if (next) root.dataset.mood = next; else delete root.dataset.mood;
}
export function setMoodColors(on: boolean) { localStorage.setItem(MOOD, on ? "tak" : "nie"); tint(); }
export function setDayMood(score: number | null) { mood = score; tint(); }
