// Lista plików postaci 3D i pobieranie ich z wyprzedzeniem. Bez three.js, żeby reszta aplikacji mogła z tego korzystać za darmo.
import { fullLook, type FullLook, type Look } from "../shared/look.ts";
import type { Gender } from "../shared/types.ts";

// Vite dodaje do nazw skrót zawartości, więc przeglądarka może trzymać te pliki na stałe.
const urls = import.meta.glob<string>("./postac/*", { eager: true, query: "?url", import: "default" });
const ready = new Map<string, string>(), asked = new Map<string, Promise<void>>();
/** Adres pliku: z pamięci, jeśli jest już pobrany. */
export const asset = (file: string) => ready.get(file) ?? urls[`./postac/${file}`];
/** Pobiera plik raz i trzyma go w pamięci karty, więc wyprzedzenie działa niezależnie od pamięci podręcznej przeglądarki. */
export function grab(file: string): Promise<void> {
  const known = asked.get(file);
  if (known) return known;
  const run = fetch(urls[`./postac/${file}`], { priority: "low" }).then(async (r) => { if (!r.ok) throw new Error(`${file}: ${r.status}`); ready.set(file, URL.createObjectURL(await r.blob())); });
  asked.set(file, run);
  run.catch(() => asked.delete(file));
  return run;
}
const hairOf = (n: 1 | 2) => [`T_Hair_${n}_BaseColor.webp`, `T_Hair_${n}_Normal.webp`];
/** Tekstury, do których odwołuje się model. */
export function texturesOf(model: string) {
  if (model !== "f" && model !== "m") return hairOf(/long|buns/.test(model) ? 2 : 1);
  const body = model === "f" ? "Female" : "Male";
  return [`T_Superhero_${body}_Normal.webp`, `T_Superhero_${body}_Roughness.webp`, "T_Eye_Brown.webp", "T_Eye_Normal.webp", ...hairOf(model === "f" ? 2 : 1)];
}

const STYLE: Record<FullLook["hairStyle"], string | null> = {
  bald: null, buzz: "hair_buzzed", short: "hair_simpleparted", bob: "hair_long", long: "hair_long", ponytail: "hair_buzzedfemale", bun: "hair_buns", braids: "hair_buzzedfemale", afro: "hair_buzzed", headscarf: null,
};
/** Pliki potrzebne do jednej postaci. „tone” to karnacja ze zdjęcia albo z wyglądu. */
export function parts(look: FullLook, gender: Gender | null, tone: FullLook["skin"] = look.skin) {
  const sex: "f" | "m" = gender === "male" ? "m" : "f", dark = tone === "brown" || tone === "dark";
  return { sex, skin: `skin_${sex}_${dark ? "dark" : "light"}`, hair: STYLE[look.hairStyle], beard: look.facialHair !== "none" };
}

export const loadAvatar = () => import("./Avatar3D.tsx");
/** Pobiera kod i pliki postaci naraz, zamiast jeden po drugim. Drugie wywołanie nic nie kosztuje. */
export function warmFigure(look: Look, gender: Gender | null, tone?: FullLook["skin"]) {
  void loadAvatar().catch(() => {});
  const p = parts(fullLook(look, gender), gender, tone), models = [p.sex, p.hair, p.beard && "hair_beard"].filter((m) => typeof m === "string");
  const files = new Set([`${p.skin}.webp`, ...models.flatMap((m) => [`${m}.bin`, ...texturesOf(m)])]);
  // Najpierw notatki, które strona pobiera w tej samej chwili, a dopiero za nimi postać.
  setTimeout(() => { for (const f of files) grab(f).catch(() => {}); });
}
