// List w butelce: krótka wiadomość pod linkiem, którą otwiera się bez logowania. Wspólne dla serwera i przeglądarki.
import type { Paper } from "./keep.ts";
import type { FullWear } from "./wardrobe.ts";

export const BOTTLE_MAX = 1500, SIGN_MAX = 40, BOTTLE_DAYS = 90, BOTTLES_DAILY = 20;
/** Butelka z punktu widzenia nadawcy. */
export type Bottle = { id: string; text: string; sign: string; paper: Paper; sent: string; opened: string | null; until: string };
/** To, co widać przed wyjęciem korka. Konta nadawcy nie zdradzamy, jest tylko podpis i aksolotl. */
export type Afloat = { sign: string; paper: Paper; wear: FullWear; sent: string };
/** worry: list brzmi smutno, więc obok pokazujemy, gdzie szukać pomocy. */
export type Uncorked = Afloat & { text: string; worry: boolean };

export const bottleId = (hash: string) => /^#butelka=([\w-]{20,30})$/.exec(hash)?.[1] ?? null;
const LINK = /https?:|www\.|\b[\w-]+\.(?:com|pl|net|org|io|me|gg|ru|xyz|info|link|site|online|app|ly|tv)\b/iu;
const CONTACT = /[\w.+-]+\s*@\s*[\w-]+\.\w{2,}|(?:\+?\d[\s-]?){9,}/u;
/** Zwraca powód, dla którego tekst nie może popłynąć, albo pusty napis. */
export function bottleTrouble(text: string, minor: boolean): string {
  if (LINK.test(text)) return "Do butelki mieszczą się same słowa, bez linków.";
  if (minor && CONTACT.test(text)) return "Nie wkładaj do butelki numeru telefonu ani adresu e-mail. Link do listu może trafić dalej, niż planujesz.";
  return "";
}
