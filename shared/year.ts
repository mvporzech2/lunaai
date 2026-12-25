// „Rok z Luną”: podsumowanie roku. Pierwszy raz pojawia się 20 grudnia 2027 i zostaje do końca stycznia.
export const YEAR_FROM = "2027-12-20";
/** Rok, którego podsumowanie można dziś obejrzeć, albo null. */
export function yearOpen(today: string): number | null {
  if (today < YEAR_FROM) return null;
  const year = Number(today.slice(0, 4)), day = today.slice(5);
  return day >= "12-20" ? year : day < "02-01" ? year - 1 : null;
}
export type YearStory = {
  year: number; messages: number; days: number; row: number; part: "rano" | "w ciągu dnia" | "wieczorem" | "nocą" | null;
  mood: { count: number; often: number; best: { month: number; average: number } | null; helps: string | null; months: (number | null)[] } | null;
  goals: { days: number; top: string } | null; learn: { lessons: number; drops: number } | null; letters: number; favorites: number;
};
/** Najdłuższy ciąg dni pod rząd. */
export function longestRow(days: string[]): number {
  let best = 0, now = 0, last = NaN;
  for (const d of [...new Set(days)].sort()) { const t = Date.parse(d) / 86_400_000; now = t - last === 1 ? now + 1 : 1; last = t; best = Math.max(best, now); }
  return best;
}
