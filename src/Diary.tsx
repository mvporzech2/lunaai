import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Sparkles } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { addDays, analyze, calendarDays, diffDays, type Period } from "../shared/cycle.ts";
import { FACTORS, MOODS, moodAverage, moodEffects, type Mood, type Week, type Weekly } from "../shared/life.ts";
import { api, message, today as localToday } from "./api.ts";
import { Face, MoodPicker } from "./Mood.tsx";
import { BackToMore } from "./More.tsx";
import { Gen, Orb, Page, useToast } from "./ui.tsx";

const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pl", { ...o, timeZone: "UTC" }).format(new Date(d));
const comma = (n: number) => n.toFixed(1).replace(".", ",");
const RANGE = 30;

export function DiaryPage({ me, version, onMood }: { me: Me; version: number; onMood: (m: Mood | null) => void }) {
  const toast = useToast(), today = localToday();
  const [moods, setMoods] = useState<Mood[]>();
  const [weekly, setWeekly] = useState<Weekly>();
  const [periods, setPeriods] = useState<Period[]>([]);
  useEffect(() => {
    api<Mood[]>("GET", "/moods").then(setMoods, (e) => toast(message(e)));
    api<Weekly>("GET", "/weekly").then(setWeekly, (e) => toast(message(e)));
    if (me.hasHealth) api<{ periods: Period[] }>("GET", "/health").then((h) => setPeriods(h.periods), () => {});
  }, [version, me.hasHealth, toast]);
  if (!moods) return <Page><h1>Dziennik</h1></Page>;
  const mine = moods.find((m) => m.date === today) ?? null;
  const saved = (all: Mood[]) => { setMoods(all); onMood(all.find((m) => m.date === today) ?? null); };
  return (
    <Page className="diary">
      <BackToMore />
      <h1>Dziennik</h1>
      <div className="diary-grid">
        <div className="diary-col">
          <section className="card"><h2>Jak się dziś czujesz?</h2><MoodPicker mood={mine} onSaved={saved} /></section>
          {weekly && <div className="diary-week diary-col"><Weeks data={weekly} onChange={setWeekly} /></div>}
        </div>
        <div className="diary-col">
          <MoodChart moods={moods} today={today} />
          <Patterns moods={moods} periods={periods} today={today} />
        </div>
      </div>
    </Page>
  );
}

function MoodChart({ moods, today }: { moods: Mood[]; today: string }) {
  const [active, setActive] = useState<string | null>(null);
  const from = addDays(today, 1 - RANGE);
  const shown = moods.filter((m) => m.date >= from && m.date <= today);
  const W = 560, H = 210, left = 70, right = 14, top = 14, bottom = 28;
  const x = (d: string) => left + (diffDays(d, from) / (RANGE - 1)) * (W - left - right);
  const y = (s: number) => top + ((5 - s) / 4) * (H - top - bottom);
  const path = shown.map((m, i) => `${i ? "L" : "M"}${x(m.date).toFixed(1)} ${y(m.score).toFixed(1)}`).join("");
  const at = shown.find((m) => m.date === active);
  const near = (clientX: number, box: DOMRect) => {
    const px = ((clientX - box.x) / box.width) * W;
    return shown.reduce<Mood | null>((a, m) => (!a || Math.abs(x(m.date) - px) < Math.abs(x(a.date) - px) ? m : a), null)?.date ?? null;
  };
  const step = (n: number) => setActive((a) => shown[Math.min(shown.length - 1, Math.max(0, (a ? shown.findIndex((m) => m.date === a) : shown.length - (n > 0 ? 1 : 0)) + n))]?.date ?? null);
  return (
    <section className="card mood-chart">
      <header><h2>Ostatnie {RANGE} dni</h2>{!!shown.length && <p className="muted">Średnio {comma(moodAverage(shown)!)} na 5</p>}</header>
      {shown.length < 2 ? <p className="muted">Zaznacz nastrój przez kilka dni, a zobaczysz tu, jak się zmienia.</p> : (
        <>
          <div className="plot" tabIndex={0} role="group" aria-label="Wykres nastroju. Strzałki w lewo i prawo zmieniają dzień."
            onPointerMove={(e) => setActive(near(e.clientX, e.currentTarget.getBoundingClientRect()))} onPointerLeave={() => setActive(null)} onBlur={() => setActive(null)}
            onKeyDown={(e) => { if (e.key === "ArrowLeft") step(-1); else if (e.key === "ArrowRight") step(1); else return; e.preventDefault(); }}>
            <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
              {[1, 2, 3, 4, 5].map((s) => <g key={s}><line x1={left} x2={W - right} y1={y(s)} y2={y(s)} className="grid" />{s % 2 === 1 && <text x={left - 12} y={y(s) + 4} textAnchor="end">{MOODS[s - 1]}</text>}</g>)}
              {[0, 10, 20, RANGE - 1].map((n) => { const d = addDays(from, n); return <text key={n} x={x(d)} y={H - 6} textAnchor={n === RANGE - 1 ? "end" : n ? "middle" : "start"}>{n === RANGE - 1 ? "dzisiaj" : fmt(d, { day: "numeric", month: "short" })}</text>; })}
              {at && <line x1={x(at.date)} x2={x(at.date)} y1={top} y2={H - bottom} className="cross" />}
              <motion.path d={path} className="line" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: "easeOut" }} />
              {shown.map((m) => <circle key={m.date} cx={x(m.date)} cy={y(m.score)} r={m.date === active ? 7 : 5} className="dot" />)}
            </svg>
            {at && <div className="tip" role="status" style={{ left: `${Math.min(80, Math.max(20, (x(at.date) / W) * 100))}%`, [at.score >= 3 ? "top" : "bottom"]: "56%" }}>
              <b>{MOODS[at.score - 1]}</b><span>{fmt(at.date, { weekday: "long", day: "numeric", month: "long" })}</span>{!!at.factors.length && <span>{at.factors.map((f) => FACTORS[f]).join(", ")}</span>}
            </div>}
          </div>
          <details><summary>Pokaż jako listę</summary>
            <ul className="mood-list">{[...shown].reverse().map((m) => <li key={m.date}><Face score={m.score} size={26} /><b>{fmt(m.date, { day: "numeric", month: "long" })}</b><span>{MOODS[m.score - 1]}{m.note && `. ${m.note}`}</span></li>)}</ul>
          </details>
        </>
      )}
    </section>
  );
}

const PHASES = { before: "Tydzień przed okresem", period: "Podczas okresu", rest: "Pozostałe dni" } as const;
function Patterns({ moods, periods, today }: { moods: Mood[]; periods: Period[]; today: string }) {
  const effects = useMemo(() => moodEffects(moods), [moods]);
  const phases = useMemo(() => {
    if (periods.length < 2) return [];
    const kinds = calendarDays(periods, today, 1), starts = periods.map((p) => p.start), next = analyze(periods, today).current?.nextStart;
    const groups: Record<keyof typeof PHASES, Mood[]> = { before: [], period: [], rest: [] };
    for (const m of moods) {
      const soon = [...starts, ...(next ? [next] : [])].some((s) => { const n = diffDays(s, m.date); return n > 0 && n <= 7; });
      groups[kinds.get(m.date) === "period" ? "period" : soon ? "before" : "rest"].push(m);
    }
    return (Object.keys(groups) as (keyof typeof PHASES)[]).filter((k) => groups[k].length >= 3).map((k) => ({ k, avg: moodAverage(groups[k])!, n: groups[k].length }));
  }, [moods, periods, today]);
  const max = Math.max(1, ...effects.map((e) => Math.abs(e.diff)));
  return (
    <section className="card patterns">
      <h2>Co wpływa na Twój nastrój</h2>
      {!effects.length && phases.length < 2 && <p className="muted">Gdy zaznaczysz więcej dni z powodami, pokażę tu, co najczęściej poprawia Ci humor, a co go psuje.</p>}
      {!!effects.length && <ul className="effects">
        {effects.map((e) => (
          <li key={e.factor}><span>{FACTORS[e.factor]}</span>
            <div><motion.i data-good={e.diff > 0} initial={{ width: 0 }} animate={{ width: `${(Math.abs(e.diff) / max) * 50}%` }} /></div>
            <b>{e.diff > 0 ? "+" : "−"}{comma(Math.abs(e.diff))}</b></li>
        ))}
      </ul>}
      {phases.length > 1 && <><h3>Nastrój a cykl</h3><ul className="phases">{phases.map((p) => <li key={p.k}><Face score={Math.round(p.avg)} size={30} /><span>{PHASES[p.k]}</span><b>{comma(p.avg)}</b></li>)}</ul></>}
      {(!!effects.length || phases.length > 1) && <p className="muted">To porównanie średnich z Twoich wpisów, a nie dowód, że jedno wynika z drugiego.</p>}
    </section>
  );
}

function Weeks({ data, onChange }: { data: Weekly; onChange: (w: Weekly) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const ready = data.weeks.find((w) => w.week === data.current), older = data.weeks.filter((w) => w.week !== data.current);
  const make = async () => {
    setBusy(true);
    try { onChange(await api<Weekly>("POST", "/weekly")); } catch (e) { toast(message(e)); }
    setBusy(false);
  };
  return (
    <section className="weeks">
      <AnimatePresence mode="wait" initial={false}>
        {ready && !busy ? <WeekCard key="card" w={ready} title="Twój tydzień" /> : (
          <motion.div key="make" className="week-card empty-week" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            {busy ? <Gen size={56} /> : <Orb size={56} />}<h2>Twój tydzień</h2>
            <p>{busy ? "Czytam, co się działo…" : data.messages < 3 ? "Napisz do mnie kilka razy w tym tygodniu, a ułożę z tego krótkie podsumowanie." : "Mogę zebrać w jednym miejscu to, co ważne w tym tygodniu."}</p>
          </motion.div>
        )}
      </AnimatePresence>
      {data.messages >= 3 && <button className="secondary" disabled={busy} onClick={() => void make()}><Sparkles size={17} /> {ready ? "Odśwież podsumowanie" : "Przygotuj podsumowanie"}</button>}
      {!!older.length && <div className="older"><h3>Poprzednie tygodnie</h3>{older.map((w) => (
        <div key={w.week}><button aria-expanded={open === w.week} onClick={() => setOpen(open === w.week ? null : w.week)}><b>{span(w.week)}</b><span>{w.headline}</span></button>
          <AnimatePresence initial={false}>{open === w.week && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: "hidden" }}><WeekCard w={w} /></motion.div>}</AnimatePresence></div>
      ))}</div>}
    </section>
  );
}
const span = (week: string) => `${fmt(week, { day: "numeric", month: "short" })} – ${fmt(addDays(week, 6), { day: "numeric", month: "short" })}`;
function WeekCard({ w, title }: { w: Week; title?: string }) {
  const parts: [string, string[]][] = [["Co się działo", w.happened], ["Co się udało", w.wins], ["O czym pamiętać", w.remember]];
  return (
    <motion.article className="week-card" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
      <header><div>{title && <h2>{title}</h2>}<p>{span(w.week)}</p></div>{w.mood != null && <Face score={Math.round(w.mood)} size={46} />}</header>
      <p className="headline">{w.headline}</p>
      {parts.filter(([, l]) => l.length).map(([t, l]) => <div key={t}><h3>{t}</h3><ul>{l.map((x) => <li key={x}>{x}</li>)}</ul></div>)}
    </motion.article>
  );
}
