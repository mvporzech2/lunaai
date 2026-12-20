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
