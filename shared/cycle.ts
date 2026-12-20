// Obliczenia cyklu. Wspólne dla serwera (kontekst AI) i przeglądarki (kalendarz).
// Daty to zawsze napisy YYYY-MM-DD w lokalnym czasie użytkowniczki.

export type Period = { id: string; start: string; end: string | null };
export type DayKind = "period" | "estimated" | "predicted" | "ovulation" | "fertile";

const DAY = 86_400_000;
export const isDate = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s)) && addDays(s, 0) === s;
export function addDays(date: string, n: number): string {
  return new Date(Date.parse(date) + n * DAY).toISOString().slice(0, 10);
}
/** a - b w dniach */
export const diffDays = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / DAY);
const avg = (xs: number[], fallback: number) =>
  xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : fallback;

export type Phase = "okres" | "folikularna" | "płodna" | "owulacja" | "lutealna" | "spóźnienie";
export type Analysis = {
  cycleLength: number;
  periodLength: number;
  cycleLengths: { start: string; length: number }[];
  regular: boolean | null;
  current: null | {
    start: string; day: number; phase: Phase; inPeriod: boolean;
    nextStart: string; ovulation: string; daysToNext: number; late: number; stale: boolean;
  };
};

export function analyze(periods: Period[], today: string): Analysis {
  const sorted = [...periods].sort((a, b) => a.start.localeCompare(b.start));
  const cycleLengths = sorted.slice(1).map((p, i) => ({
    start: sorted[i].start, length: diffDays(p.start, sorted[i].start),
  }));
  // Przerwy dłuższe niż 60 dni to zwykle niezapisany okres, więc nie psują średniej.
  const recent = cycleLengths.map((c) => c.length).filter((n) => n >= 15 && n <= 60).slice(-6);
  const cycleLength = avg(recent, 28);
  const periodLength = avg(
    sorted.filter((p) => p.end).map((p) => diffDays(p.end!, p.start) + 1).filter((n) => n >= 1 && n <= 14).slice(-6), 5);
  const regular = recent.length >= 3 ? Math.max(...recent) - Math.min(...recent) <= 7 : null;

  const last = sorted.filter((p) => p.start <= today).at(-1);
  if (!last) return { cycleLength, periodLength, cycleLengths, regular, current: null };

  const nextStart = addDays(last.start, cycleLength);
  const ovulation = addDays(nextStart, -14);
  const inPeriod = today <= periodEnd(last, periodLength);
  const late = Math.max(0, diffDays(today, nextStart));
  let phase: Phase;
  if (inPeriod) phase = "okres";
  else if (late > 0) phase = "spóźnienie";
  else if (today === ovulation) phase = "owulacja";
  else if (today >= addDays(ovulation, -5) && today <= addDays(ovulation, 1)) phase = "płodna";
  else phase = today < ovulation ? "folikularna" : "lutealna";

  return {
    cycleLength, periodLength, cycleLengths, regular,
    current: {
      start: last.start, day: diffDays(today, last.start) + 1, phase, inPeriod, nextStart, ovulation,
      daysToNext: diffDays(nextStart, today), late, stale: late > 45,
    },
  };
}

export const periodEnd = (p: Period, periodLength: number) => p.end ?? addDays(p.start, periodLength - 1);

/** Mapa dzień -> rodzaj, obejmująca historię i prognozę na kolejne cykle. */
export function calendarDays(periods: Period[], today: string, cyclesAhead = 6): Map<string, DayKind> {
  const days = new Map<string, DayKind>();
  const a = analyze(periods, today);
  const sorted = [...periods].sort((x, y) => x.start.localeCompare(y.start));
  const fertile = (nextStart: string, after: string) => {
    const ov = addDays(nextStart, -14);
    for (let i = -5; i <= 1; i++) {
      const d = addDays(ov, i);
      if (d > after && !days.has(d)) days.set(d, i === 0 ? "ovulation" : "fertile");
    }
  };

  for (const p of sorted) {
    const end = periodEnd(p, a.periodLength);
    for (let d = p.start; d <= end; d = addDays(d, 1)) days.set(d, p.end || d <= today ? "period" : "estimated");
  }
  sorted.slice(1).forEach((p, i) => {
    const len = diffDays(p.start, sorted[i].start);
    if (len >= 15 && len <= 60) fertile(p.start, periodEnd(sorted[i], a.periodLength));
  });
  if (a.current && !a.current.stale) {
    if (!a.current.late) fertile(a.current.nextStart, periodEnd(sorted.filter((p) => p.start <= today).at(-1)!, a.periodLength));
    // Przy spóźnieniu najbliższy możliwy dzień to dzisiaj.
    let start = a.current.late ? today : a.current.nextStart;
    for (let c = 0; c < cyclesAhead; c++) {
      for (let i = 0; i < a.periodLength; i++) {
        const d = addDays(start, i);
        if (!days.has(d)) days.set(d, "predicted");
      }
      const next = addDays(start, a.cycleLength);
      fertile(next, addDays(start, a.periodLength - 1));
      start = next;
    }
  }
  return days;
}
