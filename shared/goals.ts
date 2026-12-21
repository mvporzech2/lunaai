// Cele, wyszukiwarka, oś czasu i pomoc w pisaniu. Wspólne dla serwera i przeglądarki.
import type { Mood } from "./life.ts";

export const GOAL_ICONS = { sleep: "Sen", water: "Woda", move: "Ruch", read: "Czytanie", phone: "Mniej telefonu", people: "Bliscy", calm: "Spokój", star: "Coś innego" } as const;
export type GoalIcon = keyof typeof GOAL_ICONS;
/** perWeek: ile dni w tygodniu wystarczy. days: dni, w których się udało. */
export type Goal = { id: string; title: string; icon: GoalIcon; perWeek: number; days: string[] };

/** O ile nastrój w dniach z celem różni się od pozostałych dni. Poniżej 3 dni z każdej strony nic nie mówimy. */
export function goalEffect(goal: Goal, moods: Mood[]): number | null {
  const start = [...goal.days].sort()[0], days = new Set(goal.days), own = moods.filter((m) => start && m.date >= start);
  const mean = (l: Mood[]) => l.reduce((a, m) => a + m.score, 0) / l.length;
  const yes = own.filter((m) => days.has(m.date)), no = own.filter((m) => !days.has(m.date));
  return yes.length < 3 || no.length < 3 ? null : mean(yes) - mean(no);
}

export type Tone = "warm" | "calm" | "firm";
export type Written = { variants: { tone: Tone; text: string }[]; tip: string };
export type SearchHit = { id: string; conversation: string; title: string; at: string; mine: boolean; before: string; found: string; after: string };
export type TimelineEvent = { date: string; kind: "talk" | "event" | "date" | "mood"; text: string; id?: string };
export type Month = {
  month: string; said: number; average: number | null; moods: { date: string; score: number }[]; weeks: { week: string; headline: string; wins: string[] }[];
  goals: { title: string; icon: GoalIcon; days: number }[]; events: TimelineEvent[]; first: string | null;
};
