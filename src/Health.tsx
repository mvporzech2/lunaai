import { parseFlo, type FloPreview } from "../shared/flo.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  Bone, Brain, CalendarHeart, ChevronDown, ChevronLeft, ChevronRight, Cloud, Cookie, Droplet, Droplets, Dumbbell, FileText, Flame, Flower2, Footprints, Frown, Heart, HeartPulse, Leaf, Moon, MoonStar, Music, Smile, Sparkles,
  Sun, Target, Timer, Upload, Waves, Wind, Zap, type LucideIcon,
} from "lucide-react";
import type { Me } from "../shared/types.ts";
import { addDays, analyze, calendarDays, diffDays, type Analysis, type DayKind, type Period, type Phase } from "../shared/cycle.ts";
import { LOG_GROUPS, tagLabel, type DayLog, type LogGroup } from "../shared/log.ts";
import { api, message, today as localToday } from "./api.ts";
import { Modal, Page, useToast } from "./ui.tsx";
import { ReportModal } from "./Report.tsx";
import { Flower, Petals, Sea } from "./Scene.tsx";
import { BackToMore } from "./More.tsx";
import { FLO_EMPTY, FLO_MAX, FloPicker } from "./FloPicker.tsx";

type Data = { periods: Period[]; logs: DayLog[] };
const fmt = (d: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("pl", { ...o, timeZone: "UTC" }).format(new Date(d));
const dayMonth = (d: string) => fmt(d, { day: "numeric", month: "long" });
const plural = (n: number, one: string, few: string, many: string) =>
  n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many;
const days = (n: number) => `${n} ${n === 1 ? "dzień" : "dni"}`;
const KIND: Record<DayKind, string> = {
  period: "okres", estimated: "okres, przewidywany", predicted: "prognoza okresu", ovulation: "prawdopodobna owulacja", fertile: "dni płodne",
};
const PHASE: Record<Phase | "brak", [name: string, text: string]> = {
  okres: ["Miesiączka", "Odpoczynek i ciepło mogą pomóc, jeśli boli Cię brzuch."],
  folikularna: ["Faza folikularna", "Energia zwykle stopniowo rośnie."],
  płodna: ["Dni płodne", "To prawdopodobne dni płodne, wyliczone z Twoich wpisów."],
  owulacja: ["Owulacja", "To prawdopodobny dzień owulacji."],
  lutealna: ["Faza lutealna", "Pod koniec może pojawić się PMS. Zwolnij, jeśli tego potrzebujesz."],
  spóźnienie: ["Okres się spóźnia", "Wpływa na to stres, choroba, podróż, a czasem ciąża."],
  brak: ["Twój cykl", "Zaznacz pierwszy dzień ostatniego okresu albo napisz o nim w rozmowie, a policzę resztę."],
};

export function HealthPage({ me, version }: { me: Me; version: number }) {
  const toast = useToast();
  const today = localToday();
  const [data, setData] = useState<Data>();
  const [revision, setRevision] = useState(0);
  const [selected, setSelected] = useState(today);
  const [importing, setImporting] = useState(false), [reporting, setReporting] = useState(false);
  // Nowa rewizja odświeża też formularz dnia, np. gdy AI dopisało objawy.
  const replace = (d: Data) => { setData(d); setRevision((r) => r + 1); };
  useEffect(() => { api<Data>("GET", "/health").then(replace, (e) => toast(message(e))); }, [version, toast]);

  const a = useMemo(() => analyze(data?.periods ?? [], today), [data, today]);
  const kinds = useMemo(() => calendarDays(data?.periods ?? [], today), [data, today]);
  const period = async (action: "start" | "end" | "remove", date: string) => {
    try { setData(await api<Data>("POST", "/health/period", { action, date })); } catch (e) { toast(message(e)); }
  };
  if (!data) return <Page className="health"><BackToMore /><h1>Zdrowie</h1><div className="bloom waiting" /></Page>;
  const c = a.current && !a.current.stale ? a.current : null;
  const phase = c?.phase ?? "brak";
  const inPeriod = a.current?.inPeriod;
  const [big, small] = !c ? ["Zacznijmy", "od jednej daty"]
    : c.inPeriod ? [`Dzień ${c.day}`, "okresu"]
    : c.late ? [days(c.late), "spóźnienia"]
    : c.daysToNext === 0 ? ["Dzisiaj", "może zacząć się okres"]
    : [days(c.daysToNext), "do okresu"];

  return (
    <Page className="health">
      <BackToMore />
      <h1>Zdrowie</h1>
      <section className="bloom" data-phase={phase}>
        <Petals /><Sea />
        <Ring a={a} today={today} kinds={kinds} selected={selected} onSelect={setSelected} phase={phase} label={`${big} ${small}`} />
        <div className="bloom-text">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={phase + big} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.14 } }}>
              <span className="phase">{PHASE[phase][0]}</span>
              <p className="big"><b>{big}</b> {small}</p>
              <p>{PHASE[phase][1]}</p>
            </motion.div>
          </AnimatePresence>
          <motion.button className="primary coral" whileTap={{ scale: 0.95 }} whileHover={{ scale: 1.03 }} onClick={() => { setSelected(today); void period(inPeriod ? "end" : "start", today); }}>
            <Droplet size={18} />{inPeriod ? "Okres skończył się dziś" : "Okres zaczął się dziś"}
          </motion.button>
          {c && (
            <dl className="soon">
              <div><dt>Dzień cyklu</dt><dd>{c.day}</dd></div>
              <div><dt>Następny okres</dt><dd>{c.late ? "lada dzień" : dayMonth(c.nextStart)}</dd></div>
              {c.ovulation >= today && <div><dt>Owulacja około</dt><dd>{dayMonth(c.ovulation)}</dd></div>}
            </dl>
          )}
        </div>
      </section>
      <div className="health-grid">
        <div className="health-side">
          <Calendar today={today} kinds={kinds} logs={data.logs} selected={selected} onSelect={setSelected} />
          <Insights a={a} data={data} />
        </div>
        <DayPanel key={`${selected}-${revision}`} date={selected} today={today} minor={me.minor} kind={kinds.get(selected)} period={period}
          log={data.logs.find((l) => l.date === selected)} onSaved={setData} />
      </div>
      <div className="health-more">
        <button onClick={() => setReporting(true)}><i><FileText size={22} /></i><span><b>Raport dla lekarza</b><small>Cykle i objawy gotowe do druku</small></span><ChevronRight size={18} /></button>
        <button onClick={() => setImporting(true)}><i><Upload size={22} /></i><span><b>Importuj z Flo</b><small>Przenieś historię z pliku</small></span><ChevronRight size={18} /></button>
      </div>
      <p className="muted note">Prognozy to szacunki na podstawie Twoich wpisów. Nie służą jako antykoncepcja i nie zastępują porady lekarza.</p>
      {reporting && <ReportModal me={me} data={data} onClose={() => setReporting(false)} />}
      {importing && <ImportModal minor={me.minor} onClose={() => setImporting(false)} onDone={(d) => { replace(d); setImporting(false); }} />}
    </Page>
  );
}

/** Cykl jako pierścień dni wokół kwiatu. Księżyc stoi przy dzisiejszym dniu. */
function Ring({ a, today, kinds, selected, onSelect, phase, label }: {
  a: Analysis; today: string; kinds: Map<string, DayKind>; selected: string; onSelect: (d: string) => void; phase: Phase | "brak"; label: string;
}) {
  const c = a.current && !a.current.stale ? a.current : null;
  const count = c ? Math.max(a.cycleLength, c.day) : 28;
  const R = 132, step = (2 * Math.PI) / count, gap = Math.min(0.075, step * 0.36);
  const at = (angle: number) => `${(R * Math.sin(angle)).toFixed(2)} ${(-R * Math.cos(angle)).toFixed(2)}`;
  const now = c ? ((c.day - 0.5) / count) * 360 : 0;
  return (
    <div className="ring">
      <svg viewBox="-160 -160 320 320" role="img" aria-label={label}>
        <circle className="aura" r="112" />
        <Flower key={phase} phase={phase} />
        {Array.from({ length: count }, (_, i) => {
          const date = c && addDays(c.start, i), d = `M${at(i * step + gap)}A${R} ${R} 0 0 1 ${at((i + 1) * step - gap)}`;
          return (
            <motion.g key={i} className="arc" initial={{ opacity: 0, scale: 0.86 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 120, damping: 14, delay: 0.15 + i * 0.022 }}
              style={{ transformBox: "view-box", originX: "0px", originY: "0px" }} onClick={() => date && onSelect(date)}>
              <path className="arc-hit" d={d} />
              <path className="arc-day" d={d} data-kind={date ? kinds.get(date) : undefined} data-past={!!date && date <= today} data-selected={!!date && date === selected} />
            </motion.g>
          );
        })}
        {c && (
          <motion.g className="moon" initial={{ rotate: 0, opacity: 0 }} animate={{ rotate: now, opacity: 1 }} transition={{ rotate: { type: "spring", stiffness: 22, damping: 9, delay: 0.35 }, opacity: { delay: 0.3 } }}
            style={{ transformBox: "view-box", originX: "0px", originY: "0px" }}>
            <circle className="moon-glow" cy={-R} r="22" /><circle className="moon-disc" cy={-R} r="13" /><circle cx="-4" cy={-R - 3} r="2.6" className="crater" /><circle cx="4" cy={-R + 4} r="1.8" className="crater" />
          </motion.g>
        )}
      </svg>
    </div>
  );
}

const band = (k?: DayKind) => (k === "ovulation" ? "fertile" : k === "estimated" ? "period" : k);
function Calendar({ today, kinds, logs, selected, onSelect }: {
  today: string; kinds: Map<string, DayKind>; logs: DayLog[]; selected: string; onSelect: (d: string) => void;
}) {
  const [month, setMonth] = useState(selected.slice(0, 7));
  const [dir, setDir] = useState(1);
  const logged = useMemo(() => new Set(logs.map((l) => l.date)), [logs]);
  const [y, m] = month.split("-").map(Number);
  const go = (n: number) => { setDir(n); setMonth(new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)); };
  useEffect(() => { setMonth(selected.slice(0, 7)); }, [selected]);
  const first = `${month}-01`;
  const lead = (new Date(first).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return (
    <section className="calendar card" aria-label="Kalendarz">
      <header>
        <button className="icon" aria-label="Poprzedni miesiąc" onClick={() => go(-1)}><ChevronLeft size={20} /></button>
        <h2 aria-live="polite">{fmt(first, { month: "long", year: "numeric" })}</h2>
        <button className="icon" aria-label="Następny miesiąc" onClick={() => go(1)}><ChevronRight size={20} /></button>
      </header>
      <div className="week" aria-hidden="true">{["pn", "wt", "śr", "cz", "pt", "so", "nd"].map((d) => <span key={d}>{d}</span>)}</div>
      <div className="month-window">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.div key={month} className="month" initial={{ opacity: 0, x: 60 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: { duration: 0.15 } }}>
            {Array.from({ length }, (_, i) => {
              const date = addDays(first, i), kind = kinds.get(date), col = (lead + i) % 7;
              const same = (n: number) => !!kind && i + n >= 0 && i + n < length && band(kinds.get(addDays(date, n))) === band(kind);
              return (
                <button key={date} style={{ "--i": i, ...(i === 0 && { gridColumnStart: lead + 1 }) } as React.CSSProperties} data-kind={kind} data-l={col > 0 && same(-1)} data-r={col < 6 && same(1)} data-today={date === today} aria-pressed={date === selected}
                  aria-label={`${dayMonth(date)}${kind ? `, ${KIND[kind]}` : ""}${logged.has(date) ? ", jest wpis" : ""}`} onClick={() => onSelect(date)}>
                  {date === selected && <motion.span className="day-ring" layoutId="day-ring" transition={{ type: "spring", stiffness: 380, damping: 28 }} />}
                  <span className="n">{i + 1}</span>{logged.has(date) && <i />}
                </button>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </div>
      <ul className="legend"><li data-kind="period">Okres</li><li data-kind="predicted">Prognoza</li><li data-kind="fertile">Dni płodne</li><li data-kind="ovulation">Owulacja</li></ul>
    </section>
  );
}

// Zapisy idą po kolei, żeby szybkie kliknięcia nie nadpisały się w złej kolejności.
let queue: Promise<unknown> = Promise.resolve();

const GROUP_ICON: Record<LogGroup, LucideIcon> = { flow: Droplet, mood: Smile, symptoms: HeartPulse, discharge: Droplets, activity: Footprints, sex: Heart };
const TAG_ICON: Record<string, LucideIcon> = {
  calm: Leaf, happy: Sun, energetic: Zap, sad: Frown, anxious: Wind, irritated: Flame, swings: Waves, tired: Moon,
  cramps: Zap, headache: Brain, backache: Bone, breasts: Heart, bloating: Cloud, acne: Sparkles, nausea: Waves, insomnia: MoonStar, cravings: Cookie, ovulation_pain: Target,
  walk: Footprints, run: Timer, gym: Dumbbell, yoga: Flower2, swim: Waves, dance: Music,
};
const FLOW_SIZE: Record<string, number> = { spotting: 9, light: 13, medium: 17, heavy: 21 };
const MAIN: LogGroup[] = ["flow", "mood", "symptoms"];

function DayPanel({ date, today, minor, kind, log, period, onSaved }: {
  date: string; today: string; minor: boolean; kind?: DayKind; log?: DayLog;
  period: (a: "start" | "end" | "remove", d: string) => Promise<void>; onSaved: (d: Data) => void;
}) {
  const toast = useToast();
  const [tags, setTags] = useState(log?.tags ?? {});
  const [note, setNote] = useState(log?.note ?? "");
  const [temperature, setTemperature] = useState(log?.temperature?.toString().replace(".", ",") ?? "");
  const [weight, setWeight] = useState(log?.weight?.toString().replace(".", ",") ?? "");
  const [more, setMore] = useState(() => !!log && (!!log.note || log.temperature != null || log.weight != null || (Object.keys(log.tags) as LogGroup[]).some((g) => !MAIN.includes(g) && log.tags[g]?.length)));
  const dirty = useRef(false);
  const number = (s: string) => (s.trim() ? Number(s.replace(",", ".")) : null);
  const save = (nextTags = tags) => {
    dirty.current = false;
    const body = { tags: nextTags, note, temperature: number(temperature), weight: number(weight) };
    if (Number.isNaN(body.temperature) || Number.isNaN(body.weight)) { toast("Wpisz liczbę, np. 36,6."); return; }
    queue = queue.then(() => api<Data>("PUT", `/health/log/${date}`, body)).then(onSaved, (e) => toast(message(e)));
  };
  // Zmiana dnia odmontowuje panel, więc niezapisany tekst zapisujemy przy wyjściu.
  const latest = useRef(save);
  latest.current = save;
  useEffect(() => () => { if (dirty.current) latest.current(); }, []);
  const text = (set: (v: string) => void) => ({
    onChange: (e: { target: { value: string } }) => { dirty.current = true; set(e.target.value); },
    onBlur: () => { if (dirty.current) save(); },
  });
  const toggle = (g: LogGroup, key: string) => {
    const have = tags[g] ?? [];
    const next = { ...tags, [g]: have.includes(key) ? have.filter((k) => k !== key) : LOG_GROUPS[g].multi ? [...have, key] : [key] };
    setTags(next);
    save(next);
  };
  const inPeriod = kind === "period";
  const groups = (Object.keys(LOG_GROUPS) as LogGroup[]).filter((g) => !minor || !LOG_GROUPS[g].adult);
  const group = (g: LogGroup) => {
    const Icon = GROUP_ICON[g];
    return (
      <fieldset key={g} data-group={g}>
        <legend><i><Icon size={15} /></i>{LOG_GROUPS[g].label}</legend>
        {Object.entries(LOG_GROUPS[g].options).map(([key, label]) => {
          const on = !!tags[g]?.includes(key), Tag = g === "flow" ? Droplet : TAG_ICON[key];
          return (
            <motion.button key={key} type="button" className="chip feel" aria-pressed={on} whileTap={{ scale: 0.88 }} animate={{ scale: on ? [1, 1.09, 1] : 1 }} transition={{ duration: 0.35 }} onClick={() => toggle(g, key)}>
              {Tag && <Tag size={FLOW_SIZE[key] ?? 16} fill={g === "flow" ? "currentColor" : "none"} />}{label}
            </motion.button>
          );
        })}
      </fieldset>
    );
  };
  return (
    <motion.section className="day card" aria-label="Wybrany dzień" initial={{ opacity: 0.3, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <header><h2>{date === today ? "Dzisiaj" : dayMonth(date)}</h2>{kind && <span className="tag" data-kind={kind}>{KIND[kind]}</span>}</header>
      {date > today ? <p className="muted">Ten dzień jeszcze przed Tobą. Objawy dodasz, gdy nadejdzie.</p> : (
        <>
          <div className="period-actions">
            {!inPeriod && <button className="secondary" onClick={() => void period("start", date)}>Okres zaczął się tego dnia</button>}
            {inPeriod && <button className="secondary" onClick={() => void period("end", date)}>To ostatni dzień okresu</button>}
            {inPeriod && <button className="danger-link" onClick={() => void period("remove", date)}>Usuń ten okres</button>}
          </div>
          {groups.filter((g) => MAIN.includes(g)).map(group)}
          <button type="button" className="more-toggle" aria-expanded={more} onClick={() => setMore(!more)}>{more ? "Pokaż mniej" : "Aktywność, pomiary i notatka"}<motion.span animate={{ rotate: more ? 180 : 0 }}><ChevronDown size={18} /></motion.span></button>
          <AnimatePresence initial={false}>
            {more && (
              <motion.div className="more-body" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
                {groups.filter((g) => !MAIN.includes(g)).map(group)}
                <div className="measures">
                  <label>Temperatura (°C)<input inputMode="decimal" value={temperature} maxLength={5} placeholder="36,6" {...text(setTemperature)} /></label>
                  {!minor && <label>Waga (kg)<input inputMode="decimal" value={weight} maxLength={5} {...text(setWeight)} /></label>}
                </div>
                <label className="day-note">Notatka<textarea rows={3} value={note} maxLength={1000} {...text(setNote)} /></label>
              </motion.div>
            )}
          </AnimatePresence>
        </>
      )}
    </motion.section>
  );
}

function Insights({ a, data }: { a: Analysis; data: Data }) {
  const recent = a.cycleLengths.slice(-6);
  const max = Math.max(35, ...recent.map((c) => c.length));
  const common = useMemo(() => {
    const counts = new Map<string, number>();
    for (const l of data.logs) for (const k of l.tags.symptoms ?? []) counts.set(k, (counts.get(k) ?? 0) + 1);
    return [...counts].sort((x, y) => y[1] - x[1]).slice(0, 4);
  }, [data.logs]);
  const unusual = a.cycleLengths.slice(-3).some((c) => c.length < 21 || (c.length > 35 && c.length <= 90));
  return (
    <section className="insights card">
      <h2><CalendarHeart size={20} /> Twoje cykle</h2>
      {data.periods.length < 2 ? <p className="muted">Po dwóch zapisanych okresach zobaczysz tu długość cykli. Do tego czasu liczę od typowych 28 dni.</p> : (
        <>
          <dl>
            <div><dt>Średni cykl</dt><dd>{days(a.cycleLength)}</dd></div>
            <div data-tone="coral"><dt>Średni okres</dt><dd>{days(a.periodLength)}</dd></div>
            <div data-tone="violet"><dt>Rytm</dt><dd>{a.regular == null ? "Za mało danych" : a.regular ? "Regularny" : "Nieregularny"}</dd></div>
          </dl>
          <ul className="stems" aria-label="Długość ostatnich cykli w dniach">
            {recent.map((c, i) => (
              <li key={c.start}>
                <b>{c.length}</b>
                <div><motion.i initial={{ height: 0 }} whileInView={{ height: `${(c.length / max) * 100}%` }} viewport={{ once: true }} transition={{ type: "spring", stiffness: 70, damping: 11, delay: i * 0.09 }} /></div>
                <span>{fmt(c.start, { day: "numeric", month: "short" })}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {!!common.length && <><h3>Najczęstsze objawy</h3><ul className="common">{common.map(([k, n]) => <li key={k}>{tagLabel("symptoms", k)} <b>{n}×</b></li>)}</ul></>}
      {unusual && <p className="hint">Ostatnio zdarzył się cykl krótszy niż 21 lub dłuższy niż 35 dni. Jeśli to się powtarza albo Cię niepokoi, porozmawiaj z ginekologiem.</p>}
    </section>
  );
}

function ImportModal({ minor, onClose, onDone }: { minor: boolean; onClose: () => void; onDone: (d: Data) => void }) {
  const toast = useToast();
  const [preview, setPreview] = useState<FloPreview>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError("");
    try { await fn(); } catch (e) { setError(message(e)); }
    setBusy(false);
  };
  const pick = (file: File) => run(async () => {
    if (file.size > FLO_MAX) throw new Error("Plik jest za duży. Wybierz plik do 12 MB.");
    // Plik zostaje w przeglądarce, na serwer trafiają tylko znalezione daty i objawy.
    const found = parseFlo(await file.text(), localToday(), !minor);
    if (!found.periods.length && !found.logs.length) throw new Error(FLO_EMPTY);
    setPreview(found);
  });
  const save = () => run(async () => {
    const r = await api<Data & { added: { periods: number; logs: number } }>("POST", "/health/import", preview);
    toast(`Dodano: ${r.added.periods} ${plural(r.added.periods, "okres", "okresy", "okresów")} i ${r.added.logs} ${plural(r.added.logs, "wpis", "wpisy", "wpisów")}.`);
    onDone({ periods: r.periods, logs: r.logs });
  });
  return (
    <Modal title="Importuj z Flo" onClose={onClose}>
      {!preview ? (
        <>
          <FloPicker busy={busy} onFile={(f) => void pick(f)} />
        </>
      ) : (
        <>
          <p>W pliku: <b>{preview.periods.length} {plural(preview.periods.length, "okres", "okresy", "okresów")}</b> i <b>{days(preview.logs.length)} z objawami</b>. Sprawdź, czy daty się zgadzają. Twoje obecne wpisy zostaną bez zmian.</p>
          <ul className="preview">
            {[...preview.periods].reverse().map((p) => (
              <li key={p.start}>{fmt(p.start, { day: "numeric", month: "long", year: "numeric" })}<span>{p.end ? days(diffDays(p.end, p.start) + 1) : "bez daty końca"}</span></li>
            ))}
          </ul>
          <div className="modal-actions">
            <button className="secondary" disabled={busy} onClick={() => setPreview(undefined)}>Inny plik</button>
            <button className="primary coral" disabled={busy} onClick={() => void save()}>Dodaj do kalendarza</button>
          </div>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </Modal>
  );
}
