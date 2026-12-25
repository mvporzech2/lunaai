// Kafelek rośnie na cały ekran, a przy powrocie strona kurczy się z powrotem do kafelka.
// Robi to jedna warstwa nad stroną, więc zwykłe przejścia i ładowanie stron działają bez zmian.
let last: { id: string; scroll: number } | null = null;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const OUT = "cubic-bezier(.22, .9, .3, 1)";
type Box = Pick<DOMRect, "left" | "top" | "width" | "height">;
const px = (b: Box, radius: number) => ({ left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px`, borderRadius: `${radius}px` });

/** Kopia obrazka albo tła kafelka, bez podpisów. */
function layer(tile: HTMLElement) {
  const el = document.createElement("div"), img = tile.querySelector("img"), art = tile.querySelector(".tile-art");
  el.className = "grow"; el.setAttribute("aria-hidden", "true");
  if (img) { const copy = new Image(); copy.src = img.currentSrc || img.src; copy.alt = ""; copy.style.objectPosition = getComputedStyle(img).objectPosition; el.append(copy); }
  else el.style.backgroundImage = [art, tile].map((x) => (x ? getComputedStyle(x).backgroundImage : "none")).find((x) => x !== "none") ?? "";
  document.body.append(el);
  return el;
}
const stage = (): Box => document.querySelector(".shell > main")?.getBoundingClientRect() ?? { left: 0, top: 0, width: innerWidth, height: innerHeight };

export function growFrom(tile: HTMLElement, id: string) {
  last = { id, scroll: tile.closest(".page")?.scrollTop ?? 0 };
  if (calm()) return;
  const el = layer(tile);
  el.animate([px(tile.getBoundingClientRect(), 28), px(stage(), 0)], { duration: 420, easing: OUT, fill: "forwards" });
  el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 340, delay: 380, easing: "ease-out", fill: "forwards" }).finished.finally(() => el.remove());
}
/** Czy zakładka „Inne” otwiera się po powrocie z kafelka. */
export const cameBack = () => !!last;
export function shrinkBack(page: HTMLElement) {
  const from = last;
  last = null;
  if (!from) return;
  page.scrollTop = from.scroll;
  const tile = page.querySelector<HTMLElement>(`.tile[href="#${from.id}"]`);
  if (!tile || calm()) return;
  // Strona wjeżdża z dołu, więc odejmujemy to przesunięcie od położenia kafelka.
  const el = layer(tile), at = tile.getBoundingClientRect(), slide = new DOMMatrix(getComputedStyle(page).transform).m42;
  el.animate([px(stage(), 0), px({ left: at.left, top: at.top - slide, width: at.width, height: at.height }, 28)], { duration: 400, easing: OUT, fill: "forwards" });
  el.animate([{ opacity: 0.85 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], { duration: 470, fill: "forwards" }).finished.finally(() => el.remove());
}
/** Przejście do innej zakładki kasuje pamięć o kafelku. */
export const forgetTile = () => { last = null; };
