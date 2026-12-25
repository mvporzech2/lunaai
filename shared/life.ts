// Nastrój, ważne daty, plany i podsumowania tygodnia. Wspólne dla serwera i przeglądarki.
import { addDays, diffDays } from "./cycle.ts";
import { planCards, type Plan, type TaskCard } from "./plans.ts";

export const MOODS = ["Fatalnie", "Słabo", "Tak sobie", "Dobrze", "Świetnie"] as const;
export const FACTORS = {
  sleep: "Sen", school: "Szkoła lub praca", friends: "Przyjaciele", family: "Rodzina", love: "Związek",
  sport: "Ruch", rest: "Odpoczynek", health: "Zdrowie", screen: "Telefon i internet", hobby: "Pasje",
} as const;
export type Factor = keyof typeof FACTORS;
/** score: 1 (fatalnie) do 5 (świetnie) */
export type Mood = { date: string; score: number; factors: Factor[]; note: string };

export const DATE_KINDS = { birthday: "Urodziny", nameday: "Imieniny", anniversary: "Rocznica", other: "Ważny dzień" } as const;
export type DateKind = keyof typeof DATE_KINDS;
/** year to rok urodzenia albo początku związku, jeśli jest znany. */
export type ImportantDate = { id: string; kind: DateKind; who: string; month: number; day: number; year: number | null };

/** plan: wydarzenie w danym dniu, pytamy o nie dzień później. topic: sprawa, do której Luna wraca w danym dniu. */
export type FollowUp = { id: string; kind: "plan" | "topic"; title: string; question: string; date: string };
export type Card =
  | { kind: "ask"; id: string; title: string; text: string }
  | { kind: "plan"; id: string; text: string }
  | { kind: "date"; id: string; text: string; draft: string }
  | { kind: "period"; id: string; text: string }
  /** day: kiedy karta pojawia się pierwszy raz. Powiadomienie wysyłamy tylko tego dnia. */
  | { kind: "letter"; id: string; text: string; day: string }
  | { kind: "year"; id: string; text: string; day: string }
  | TaskCard;
/** year: rok, którego podsumowanie można dziś obejrzeć. */
export type Today = { mood: Mood | null; cards: Card[]; year?: number | null };

export type Week = { week: string; headline: string; happened: string[]; wins: string[]; remember: string[]; mood: number | null };
export type Weekly = { weeks: Week[]; current: string; messages: number };

const pad = (n: number) => String(n).padStart(2, "0");
const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export const daysIn = (month: number) => [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 0;
/** Najbliższe wystąpienie daty, licząc dzisiaj. 29 lutego w zwykłym roku wypada 28. */
export function nextDate(d: Pick<ImportantDate, "month" | "day">, today: string): string {
  const on = (y: number) => `${y}-${pad(d.month)}-${pad(d.month === 2 && d.day === 29 && !leap(y) ? 28 : d.day)}`;
  const y = Number(today.slice(0, 4));
  return on(y) >= today ? on(y) : on(y + 1);
}
export const weekStart = (date: string) => addDays(date, -((new Date(date).getUTCDay() + 6) % 7));
export const inDays = (n: number) => (n === 0 ? "dzisiaj" : n === 1 ? "jutro" : `za ${n} dni`);
export const dateTitle = (d: Pick<ImportantDate, "kind" | "who">) => (d.who ? `${DATE_KINDS[d.kind]}: ${d.who}` : DATE_KINDS[d.kind]);

export type FactorEffect = { factor: Factor; diff: number; count: number };
/** O ile nastrój w dniach z daną etykietą różni się od pozostałych dni. Poniżej 3 dni z każdej strony nic nie mówimy. */
export function moodEffects(moods: Mood[]): FactorEffect[] {
  const mean = (xs: Mood[]) => xs.reduce((a, m) => a + m.score, 0) / xs.length;
  return (Object.keys(FACTORS) as Factor[]).flatMap((factor) => {
    const w = moods.filter((m) => m.factors.includes(factor)), without = moods.filter((m) => !m.factors.includes(factor));
    return w.length < 3 || without.length < 3 ? [] : [{ factor, diff: mean(w) - mean(without), count: w.length }];
  }).filter((e) => Math.abs(e.diff) >= 0.3).sort((a, b) => b.diff - a.diff);
}
export const moodAverage = (moods: Mood[]) => (moods.length ? moods.reduce((a, m) => a + m.score, 0) / moods.length : null);

/** Co Luna ma dziś do powiedzenia. Z tej samej listy powstają karty w rozmowie i powiadomienia. */
export function todayCards(p: { today: string; followUps: FollowUp[]; dates: ImportantDate[]; periodIn: number | null; letters?: { id: string; written: string; openOn: string }[]; year?: number | null; plans?: Plan[] }): Card[] {
  const { today } = p, cards: Card[] = [];
  if (p.year && today.slice(5) >= "12-20" && today.slice(5) <= "12-26") cards.push({ kind: "year", id: "year", text: `Twój rok ${p.year} z Luną jest gotowy`, day: `${today.slice(0, 4)}-12-20` });
  for (const l of p.letters ?? []) cards.push({ kind: "letter", id: l.id, text: `Czeka na Ciebie list z ${new Intl.DateTimeFormat("pl", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(l.written))}`, day: l.openOn });
  cards.push(...planCards(p.plans ?? [], today));
  for (const f of p.followUps) {
    const since = diffDays(today, f.date);
    if (f.kind === "plan" && (since === 0 || since === -1)) cards.push({ kind: "plan", id: f.id, text: `${since ? "Jutro" : "Dzisiaj"}: ${f.title}. Trzymam kciuki!` });
    else if (since >= (f.kind === "plan" ? 1 : 0) && since <= 7) cards.push({ kind: "ask", id: f.id, title: f.title, text: f.question });
  }
  for (const d of p.dates) {
    const n = diffDays(nextDate(d, today), today);
    if (n > 7) continue;
    cards.push({ kind: "date", id: d.id, text: `${dateTitle(d)}, ${inDays(n)}`,
      draft: n === 0 ? `Dzisiaj ważny dzień (${dateTitle(d)}). Pomóż mi napisać życzenia.` : `Zbliża się ważny dzień (${dateTitle(d)}, ${inDays(n)}). Podsuń mi kilka pomysłów na prezent na podstawie tego, co już wiesz.` });
  }
  if (p.periodIn != null && p.periodIn >= 0 && p.periodIn <= 2) cards.push({ kind: "period", id: "period", text: p.periodIn === 0 ? "Okres może zacząć się dzisiaj" : p.periodIn === 1 ? "Okres może zacząć się jutro" : "Okres za około 2 dni" });
  return cards;
}
