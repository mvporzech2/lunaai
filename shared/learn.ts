// Nauka: kursy językowe wbudowane w aplikację i kursy tworzone przez Luna-1.5 Learn. Wspólne dla serwera i przeglądarki.
import { addDays, diffDays } from "./cycle.ts";

export type Exercise =
  | { type: "choice"; q: string; options: string[]; answer: number; why: string }
  /** Słowa w dobrej kolejności; extra to słowa, które nie pasują. */
  | { type: "order"; q: string; words: string[]; extra: string[]; why: string }
  | { type: "match"; q: string; pairs: [string, string][] }
  | { type: "write"; q: string; answers: string[]; why: string };
export type Lesson = { id: string; title: string; items: Exercise[] };
export type Card = { front: string; back: string };
/** day: dzień, na który przypada dział, gdy kurs przygotowuje do sprawdzianu. */
export type Unit = { title: string; explain: string; cards: Card[]; lessons: Lesson[]; day?: string };
export type CourseInfo = {
  id: string; title: string; topic: string; status: "building" | "ready" | "failed"; stage: string; progress: number; error?: string; /** Nieudany kurs można dokończyć. */ retry?: boolean;
  exam: string | null; expires: string; done: number; total: number;
};
export type Course = CourseInfo & { units: Unit[]; stars: Record<string, number> };
export type LearnStats = { xp: number; days: string[] };
export type LearnHome = { courses: CourseInfo[]; stars: Record<string, Record<string, number>>; stats: LearnStats; exams: { title: string; date: string }[]; ready: boolean };

export const LEVELS = { start: "Od zera", some: "Coś już wiem", good: "Znam podstawy" } as const;
export type Level = keyof typeof LEVELS;
export const KEEP_DAYS = 7;

export const starsFor = (right: number, total: number) => (right >= total ? 3 : right >= total * 0.75 ? 2 : 1);
/** Dni z rzędu. Jeden dzień przerwy niczego nie kasuje, tylko się nie liczy. */
export function gentleStreak(days: string[], today: string): number {
  const all = [...new Set(days)].filter((d) => d <= today).sort().reverse();
  let last = today, n = 0;
  for (const d of all) { if (diffDays(last, d) > 2) break; n++; last = d; }
  return n;
}
/** Rozkłada działy na dni do sprawdzianu. Dzień przed nim zostaje na powtórkę, jeśli się da. */
export function planDays(units: number, today: string, exam: string): string[] {
  const left = diffDays(exam, today), days = Math.max(1, left - (left > 2 ? 1 : 0));
  return Array.from({ length: units }, (_, i) => addDays(today, Math.min(days - 1, Math.floor((i * days) / units))));
}
/** Porównanie wpisanej odpowiedzi: bez wielkości liter, interpunkcji i znaków diakrytycznych. */
export const plain = (s: string) => s.toLocaleLowerCase("pl").replaceAll("ł", "l").replaceAll("ß", "ss").normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}\d]+/gu, " ").trim();
export function shuffle<T>(list: T[], random = Math.random): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
export const lessonCount = (units: Unit[]) => units.reduce((n, u) => n + u.lessons.length, 0);
