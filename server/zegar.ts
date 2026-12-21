// Zegar Luny: dzień, godzina i najbliższe święta, policzone w kodzie, bo model źle liczy daty.
import { addDays, diffDays } from "../shared/cycle.ts";

const HOME = "Europe/Warsaw";
/** Strefa z przeglądarki; nieznana zamienia się na polską. */
export function safeZone(zone: string | undefined): string {
  if (!zone || zone.length > 60) return HOME;
  try { new Intl.DateTimeFormat("pl", { timeZone: zone }); return zone; } catch { return HOME; }
}
const format = (o: Intl.DateTimeFormatOptions) => (date: string) => new Intl.DateTimeFormat("pl", { timeZone: "UTC", ...o }).format(new Date(date));
const weekday = format({ weekday: "long" }), long = format({ weekday: "long", day: "numeric", month: "long", year: "numeric" }), short = format({ weekday: "long", day: "numeric", month: "long" });

/** Niedziela wielkanocna (algorytm Meeusa). */
export function easter(y: number): string {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return `${y}-${String(Math.floor(n / 31)).padStart(2, "0")}-${String((n % 31) + 1).padStart(2, "0")}`;
}
const FIXED: [string, string][] = [
  ["01-01", "Nowy Rok"], ["01-06", "Trzech Króli"], ["01-21", "Dzień Babci"], ["01-22", "Dzień Dziadka"], ["02-14", "walentynki"], ["03-08", "Dzień Kobiet"], ["05-01", "Święto Pracy"], ["05-03", "Święto Konstytucji 3 Maja"],
  ["05-26", "Dzień Matki"], ["06-01", "Dzień Dziecka"], ["06-23", "Dzień Ojca"], ["08-15", "Wniebowzięcie NMP"], ["10-14", "Dzień Nauczyciela"], ["11-01", "Wszystkich Świętych"], ["11-11", "Święto Niepodległości"], ["11-29", "andrzejki"], ["12-06", "mikołajki"],
  ["12-24", "Wigilia"], ["12-25", "Boże Narodzenie"], ["12-26", "drugi dzień świąt Bożego Narodzenia"], ["12-31", "sylwester"],
];
const holidays = (y: number): [string, string][] => {
  const e = easter(y);
  return [...FIXED.map(([d, n]): [string, string] => [`${y}-${d}`, n]), [addDays(e, -52), "tłusty czwartek"], [e, "Wielkanoc"], [addDays(e, 1), "Poniedziałek Wielkanocny"], [addDays(e, 60), "Boże Ciało"]];
};
/** „dzisiaj”, „jutro”, „został 1 dzień”, „zostały 3 dni”, „zostało 5 dni”. */
export function daysLeft(n: number): string {
  if (n === 0) return "dzisiaj";
  if (n === 1) return "jutro";
  const few = n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14);
  return `${few ? "zostały" : "zostało"} ${n} dni`;
}

/** Czy wiadomość dotyczy czasu: pory, dnia, terminu albo święta. */
export const isAboutTime = (s: string) => /godzin|p[oó][zź]no|w nocy|spa[cć]|zasn|jutr|pojutrze|wczoraj|dzi[sś]|rano|wiecz[oó]r|termin|kiedy|kalendarz|(?<!\p{L})dat[aęy]|dzie[nń]|dni(?!\p{L})|tydzie[nń]|tygodni|miesi[aą]c|weekend|ferie|wakacj|wolne|poniedzia|wtor(ek|k)|[sś]rod[aęy]|czwart|pi[aą]t(ek|k)|sobot|niedziel|ile.{0,12}(zosta|czasu)|[sś]wi[aąeę]t|wigil|sylwest|nowy rok|wielkanoc|walentyn|miko[lł]aj|urodzin|sprawdzian|egzamin/iu.test(s);
export function clock(today: string, zone = HOME, now = new Date()) {
  const time = new Intl.DateTimeFormat("pl", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: zone }).format(now);
  const year = Number(today.slice(0, 4));
  const all = [...holidays(year), ...holidays(year + 1)], named = (d: string) => { const h = all.find(([x]) => x === d); return h ? ` (${h[1]})` : ""; };
  const next = all.filter(([d]) => d >= today).sort(([a], [b]) => (a < b ? -1 : 1)).slice(0, 5);
  return {
    dzisiaj: `${today} (${weekday(today)})${named(today)}`,
    teraz: { data: long(today), godzina: time, wczoraj: short(addDays(today, -1)) },
    najblizsze_dni: Object.fromEntries([1, 2, 3, 4, 5, 6, 7].map((n) => [`${short(addDays(today, n))}${named(addDays(today, n))}`, addDays(today, n)])),
    najblizsze_swieta: next.map(([d, co]) => ({ co, kiedy: short(d), ile: daysLeft(diffDays(d, today)) })),
  };
}
