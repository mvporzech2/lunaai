// Plany i przypomnienia, które Luna układa z rozmowy. Wspólne dla serwera i przeglądarki.
import { addDays, diffDays } from "./cycle.ts";

export type Step = { id: string; date: string; text: string; done: boolean };
/** simple: jedno przypomnienie bez przygotowań. date: dzień sprawdzianu, wyjazdu albo przypomnienia. */
export type Plan = { id: string; title: string; date: string; simple: boolean; steps: Step[] };
export const PLANS_MAX = 25, STEPS_MAX = 10;

/** Kroki, które da się zrobić: od dziś do dnia wydarzenia, po kolei, bez powtórek. */
export function goodSteps(steps: { date: string; text: string }[], today: string, date: string): { date: string; text: string }[] {
  const seen = new Set<string>();
  return steps.map((s) => ({ date: s.date < today ? today : s.date > date ? date : s.date, text: s.text.trim().slice(0, 140) }))
    .filter((s) => s.text && !seen.has(s.text.toLocaleLowerCase("pl")) && !!seen.add(s.text.toLocaleLowerCase("pl")))
    .sort((a, b) => a.date.localeCompare(b.date)).slice(0, STEPS_MAX);
}
/** Gdy model nie poda kroków, zostaje prosty plan, który pasuje do każdego sprawdzianu. */
export function basicSteps(today: string, date: string): { date: string; text: string }[] {
  const left = diffDays(date, today), last = left > 0 ? addDays(date, -1) : date;
  if (left <= 1) return [{ date: today, text: "Zbierz materiały i powtórz najważniejsze rzeczy" }];
  const list = [{ date: today, text: "Zbierz materiały i sprawdź, co trzeba umieć" }, { date: addDays(today, Math.max(1, Math.floor(left / 3))), text: "Przerób pierwszą połowę" }, { date: addDays(today, Math.max(1, Math.floor((left * 2) / 3))), text: "Przerób drugą połowę i zrób kilka zadań" }, { date: last, text: "Krótka powtórka i wcześniejszy sen" }];
  return left === 2 ? [list[0], list[3]] : list;
}
export type TaskCard = { kind: "task"; id: string; step: string; text: string };
/** Najwyżej jedna karta na plan: najwcześniejszy krok, na który przyszła pora. */
export function planCards(plans: Plan[], today: string): TaskCard[] {
  return plans.flatMap((p): TaskCard[] => {
    const step = p.steps.find((s) => !s.done && s.date <= today);
    if (!step || (p.simple ? diffDays(today, p.date) > 7 : p.date < today)) return [];
    return [{ kind: "task", id: p.id, step: step.id, text: p.simple ? `Przypomnienie: ${step.text}` : `${p.title}: ${step.text}` }];
  }).slice(0, 3);
}
