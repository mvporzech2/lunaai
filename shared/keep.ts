// Listy do siebie, ulubione wiadomości i charakter Luny. Wspólne dla serwera i przeglądarki.
import { addDays } from "./cycle.ts";

/** text przychodzi dopiero po otwarciu, żeby list był niespodzianką także dla ciekawskich. */
export type Letter = { id: string; written: string; openOn: string; opened: boolean; ready: boolean; text: string | null; paper: Paper };
/** Papeterie listów do siebie i listów w butelce. Kolory są w place.css. */
export const PAPERS = { krem: "Klasyczna", morze: "Morska", lawenda: "Lawendowa", zachod: "Zachód słońca", laka: "Leśna", noc: "Nocne niebo" } as const;
export type Paper = keyof typeof PAPERS;
export const PAPER_IDS = Object.keys(PAPERS) as [Paper, ...Paper[]];
export const LETTER_MAX = 4000;
const pad = (n: number) => String(n).padStart(2, "0");
/** Ta sama data za tyle miesięcy. 31 stycznia + 1 miesiąc to ostatni dzień lutego. */
export function inMonths(date: string, months: number): string {
  const [y, m, d] = date.split("-").map(Number), at = new Date(Date.UTC(y, m - 1 + months, 1));
  const last = new Date(Date.UTC(at.getUTCFullYear(), at.getUTCMonth() + 1, 0)).getUTCDate();
  return `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-${pad(Math.min(d, last))}`;
}
export const letterDays = (today: string) => ({ from: addDays(today, 1), to: inMonths(today, 120) });

/** Listu nikt nie czyta, więc numery pomocy podsuwa proste rozpoznanie słów. Lepiej pokazać je raz za dużo. */
const DARK = /samob[oó]j|zabi(ć|c|ję|je|łbym|łabym)\s+si[eę]|si[eę]\s+zabi(ć|c|ję|je)(?!\p{L})|(nie\s+chc[eę]|nie\s+mam\s+(już\s+)?(siły|po\s+co))\s+(już\s+|dłużej\s+)*[żz]yć|odebra[ćc]\s+sobie\s+[żz]ycie|sko[nń]cz(yć|yc|ę|e)\s+ze\s+sob[aą]|ze\s+sob[aą]\s+sko[nń]cz|(tn[eę]|ci[aą][łl][ae]?m|potn[eę])\s+si[eę](?!\p{L})|gdy\s+(już\s+)?mnie\s+(już\s+)?nie\s+b[eę]dzie/iu;
export const soundsDark = (text: string) => DARK.test(text);

export type Favorite = { id: string; message: string; conversation: string; text: string; at: string };
export const FAVORITES_MAX = 300;

export const TEMPERS = {
  usual: { label: "Jak zwykle", text: "Ciepła i rozmowna" }, calm: { label: "Spokojna", text: "Łagodna, bez pośpiechu" },
  fun: { label: "Zabawna", text: "Z żartem i luzem" }, direct: { label: "Konkretna", text: "Prosto do sedna" },
} as const;
export const LENGTHS = { short: "Krótko", usual: "Normalnie", long: "Długo" } as const;
export type Temper = keyof typeof TEMPERS;
export type Length = keyof typeof LENGTHS;
/** buddy: czy Pluska siedzi przy rozmowie. */
export type Style = { temper: Temper; length: Length; buddy: boolean };
export const STYLE: Style = { temper: "usual", length: "usual", buddy: true };
