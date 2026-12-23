// Spokój: oddech prowadzony księżycem i wodą oraz ćwiczenie pięciu zmysłów. Działa bez internetu i niczego nie zapisuje.
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Check, Ear, Eye, Hand, Leaf, Phone, Play, Smile, Vibrate, X } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { BackToMore } from "./More.tsx";
import { Bubbles, Sea } from "./Scene.tsx";
import { Page } from "./ui.tsx";

type Phase = [text: string, seconds: number, level: number];
type Kind = "wave" | "square" | "long";
/** level: jak wysoko stoi woda na końcu fazy (0 = nisko, 1 = wysoko). */
const BREATHS: Record<Kind, { name: string; when: string; phases: Phase[] }> = {
  wave: { name: "Fala", when: "Na co dzień i przed snem", phases: [["Wdech", 4, 1], ["Wydech", 6, 0]] },
  square: { name: "Kwadrat", when: "Przed sprawdzianem lub rozmową", phases: [["Wdech", 4, 1], ["Zatrzymaj", 4, 1], ["Wydech", 4, 0], ["Zatrzymaj", 4, 0]] },
  long: { name: "Długi wydech", when: "Gdy serce bije za szybko", phases: [["Wdech", 3, 1], ["Wydech", 7, 0]] },
};
const KINDS = Object.keys(BREATHS) as Kind[], MINUTES = [1, 3, 5];
const SENSES = [
  { icon: Eye, n: 5, text: "rzeczy, które widzisz", tip: "Rozejrzyj się powoli. Może być okno, kubek, cień na ścianie.", color: "#2f6fc4" },
  { icon: Hand, n: 4, text: "rzeczy, których możesz dotknąć", tip: "Poczuj materiał ubrania, blat, własne dłonie.", color: "#6a4fc0" },
  { icon: Ear, n: 3, text: "dźwięki, które słyszysz", tip: "Zegar, ulica, Twój oddech.", color: "#12778a" },
  { icon: Leaf, n: 2, text: "zapachy, które czujesz", tip: "Jeśli nic nie czujesz, przypomnij sobie dwa ulubione.", color: "#2c7a55" },
  { icon: Smile, n: 1, text: "smak albo jedna dobra myśl", tip: "Łyk wody też się liczy.", color: "#c4453a" },
];
const canBuzz = "vibrate" in navigator;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Niebo ma osobną warstwę na każdy oddech, bo gradientów nie da się płynnie zamienić, a przezroczystość tak. */
function Sky({ kind }: { kind: Kind }) {
  return (
    <div className="sky" aria-hidden="true">
      {KINDS.map((k) => <i key={k} data-kind={k} data-on={k === kind} />)}
      <span className="sky-stars">{Array.from({ length: 34 }, (_, i) => <b key={i} style={{ left: `${(i * 61.803 + 4) % 100}%`, top: `${(i * i * 7.31 + i * 23.7) % 96}%`, scale: `${0.5 + ((i * 7) % 6) / 5}`, animationDelay: `${-(i % 9) * 0.6}s` }} />)}</span>
      <em />
    </div>
  );
}

/** Księżyc: part to część tarczy, która już świeci (0 = cienki sierp, 1 = pełnia). */
const SHADE: Record<Kind, string> = { wave: "#3d4176", square: "#1d4766", long: "#592b5c" };
function Moon({ part, kind }: { part: number; kind: Kind }) {
  const id = useId();
  return (
    <svg className="moon" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <radialGradient id={`${id}g`} cx="38%" cy="34%" r="75%"><stop offset="0" stopColor="#fffaf0" /><stop offset=".6" stopColor="#ffeab8" /><stop offset="1" stopColor="#ffd183" /></radialGradient>
        <mask id={`${id}m`}><rect width="200" height="200" fill="#fff" /><motion.circle cy="92" r="98" fill="#000" initial={false} animate={{ cx: 84 - part * 190 }} transition={{ duration: 1.2, ease: "easeInOut" }} /></mask>
      </defs>
      <circle cx="100" cy="100" r="95" fill={SHADE[kind]} style={{ transition: "fill 1.4s" }} />
      <g mask={`url(#${id}m)`}>
        <circle cx="100" cy="100" r="96" fill={`url(#${id}g)`} />
        <g fill="#eebf74" opacity=".5"><circle cx="138" cy="70" r="13" /><circle cx="118" cy="128" r="19" /><circle cx="70" cy="86" r="9" /><circle cx="156" cy="116" r="8" /><circle cx="76" cy="140" r="11" /></g>
      </g>
    </svg>
  );
}

/** Rysunek oddechu: linia idzie w górę przy wdechu, a kropka pokazuje tempo. */
function Shape({ phases, live }: { phases: Phase[]; live: boolean }) {
  const all = phases.reduce((a, p) => a + p[1], 0), y = (l: number) => 40 - l * 32;
  let x = 4, from = y(phases.at(-1)![2]), d = `M${x} ${from}`;
  for (const [, s, l] of phases) { const to = x + (s / all) * 132, mid = (x + to) / 2; d += `C${mid} ${from} ${mid} ${y(l)} ${to} ${y(l)}`; x = to; from = y(l); }
  return (
    <svg className="shape" viewBox="0 0 140 48" aria-hidden="true">
      <path d={`${d}V48H4Z`} className="shape-fill" /><path d={d} className="shape-line" />
      {live && <circle r="5.5" className="shape-dot" style={{ offsetPath: `path("${d}")`, animationDuration: `${all}s` }} />}
    </svg>
  );
}

export function CalmPage({ me }: { me: Me }) {
  const [kind, setKind] = useState<Kind>("wave"), [minutes, setMinutes] = useState(1), [open, setOpen] = useState(false), [buzz, setBuzz] = useState(false);
  const b = BREATHS[kind];
  return (
    <Page className="calm">
      <BackToMore />
      <section className="calm-hero">
        <Sky kind={kind} />
        <Sea />
        <div className="calm-say"><h1>Spokój</h1><p>Nic nie musisz. Wystarczy minuta.</p></div>
        <div className="calm-moon"><Moon part={0.42} kind={kind} /></div>
        <div className="calm-go">
          <div className="calm-time" role="radiogroup" aria-label="Czas">
            {MINUTES.map((m) => <button key={m} role="radio" aria-checked={minutes === m} onClick={() => setMinutes(m)}>{minutes === m && <motion.i layoutId="calm-time" transition={{ type: "spring", stiffness: 300, damping: 26 }} />}<span>{m} min</span></button>)}
          </div>
          <motion.button className="calm-start" whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} onClick={() => setOpen(true)}><Play size={20} fill="currentColor" /> Oddychaj ze mną</motion.button>
        </div>
      </section>

      <div className="breaths" role="radiogroup" aria-label="Rodzaj oddechu">
        {KINDS.map((k, i) => {
          const v = BREATHS[k];
          return (
            <motion.button key={k} role="radio" aria-checked={kind === k} data-kind={k} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 160, damping: 15, delay: 0.1 + i * 0.08 }} whileHover={{ y: -4 }} whileTap={{ scale: 0.97 }} onClick={() => setKind(k)}>
              <Shape phases={v.phases} live={kind === k} /><b>{v.name}</b><small>{v.when}</small>
              <span>{v.phases.map((p) => `${p[0].toLocaleLowerCase("pl")} ${p[1]} s`).join(", ")}</span>
            </motion.button>
          );
        })}
      </div>
      <div className="calm-set">
        <p className="muted">Gdy zakręci Ci się w głowie, wróć do zwykłego oddechu.</p>
        {canBuzz && <button className="choice" aria-pressed={buzz} onClick={() => setBuzz(!buzz)}><Vibrate size={17} /> Wibracje</button>}
      </div>

      <Senses />

      <section className="calm-help">
        <div><h2>Potrzebujesz człowieka?</h2><p>{me.minor ? "Jeśli to nie mija, zadzwoń. To bezpłatny telefon zaufania dla dzieci i młodzieży." : "Jeśli to nie mija, zadzwoń. To bezpłatny telefon wsparcia dla dorosłych."} Gdy zagrożone jest życie, dzwoń pod 112.</p></div>
        <a href={me.minor ? "tel:116111" : "tel:116123"}><Phone size={18} /> {me.minor ? "116 111" : "116 123"}</a>
        <a href="tel:112" data-kind="sos"><Phone size={18} /> 112</a>
      </section>
      {open && <Breathing kind={kind} b={b} minutes={minutes} buzz={buzz} onClose={() => setOpen(false)} />}
    </Page>
  );
}

/** Ćwiczenie na cały ekran: księżyc rośnie z wdechem, woda się podnosi, a do pełni dochodzi razem z końcem czasu. */
function Breathing({ kind, b, minutes, buzz, onClose }: { kind: Kind; b: (typeof BREATHS)[Kind]; minutes: number; buzz: boolean; onClose: () => void }) {
  const total = minutes * 60, [round, setRound] = useState(0), [phase, setPhase] = useState(-1), [count, setCount] = useState(3), [left, setLeft] = useState(total), [done, setDone] = useState(false);
  const box = useRef<HTMLDivElement>(null), leave = useRef(onClose);
  leave.current = onClose;
  useEffect(() => {
    const back = document.activeElement as HTMLElement | null, esc = (e: KeyboardEvent) => { if (e.key === "Escape") leave.current(); };
    box.current?.focus({ preventScroll: true });
    document.body.style.overflow = "hidden";
    addEventListener("keydown", esc);
    return () => { document.body.style.overflow = ""; removeEventListener("keydown", esc); back?.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    // Jeden zegar od czasu startu, więc fazy nie rozjeżdżają się po uśpieniu karty. Pierwsze trzy sekundy to czas na ułożenie się.
    const start = Date.now() + 3000, cycle = b.phases.reduce((a, p) => a + p[1], 0);
    let last = -1;
    const tick = () => {
      const t = (Date.now() - start) / 1000;
      if (t < 0) { setCount(Math.ceil(-t)); return; }
      if (t >= total) { clearInterval(id); setLeft(0); setDone(true); return; }
      let rest = t % cycle, i = 0;
      while (rest >= b.phases[i][1]) { rest -= b.phases[i][1]; i++; }
      if (i !== last) { last = i; setPhase(i); if (buzz) navigator.vibrate?.(i === 0 ? 60 : 30); }
      setCount(Math.ceil(b.phases[i][1] - rest)); setLeft(Math.ceil(total - t));
    };
    setPhase(-1); setCount(3); setLeft(total); setDone(false);
    const id = setInterval(tick, 100);
    let lock: { release(): Promise<void> } | undefined, gone = false;
    (navigator as unknown as { wakeLock?: { request(k: string): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen").then((l) => { if (gone) void l.release(); else lock = l; }, () => {});
    return () => { gone = true; clearInterval(id); void lock?.release().catch(() => {}); };
  }, [round]);
  const now = phase >= 0 ? b.phases[phase] : null, on = now && !done, level = on ? now[2] : done ? 0.6 : 0;
  const move = { duration: on ? now[1] : 2, ease: "easeInOut" as const }, word = done ? "Dobrze. Zostań tak jeszcze chwilę." : now ? now[0] : "Usiądź wygodnie";
  return createPortal(
    <motion.div ref={box} tabIndex={-1} className="breathing" role="dialog" aria-modal="true" aria-label={`Oddech: ${b.name}`} initial={{ clipPath: "circle(0% at 50% 45%)" }} animate={{ clipPath: "circle(120% at 50% 45%)" }} transition={{ duration: 0.9, ease: [0.4, 0, 0.2, 1] }}>
      <Sky kind={kind} />
      <motion.div className="breath-sea" initial={false} animate={{ y: `${(1 - level) * 42}%` }} transition={move}><Sea /><Bubbles count={9} /></motion.div>
      <button className="breath-x" aria-label="Zakończ ćwiczenie" onClick={onClose}><X size={22} /></button>
      <div className="breath-mid">
        <div className="breath-moon">
          {[2, 1, 0].map((i) => <motion.i key={i} initial={false} animate={{ scale: 1 + level * (0.24 + i * 0.26), opacity: 0.1 + level * (0.26 - i * 0.07) }} transition={{ ...move, delay: i * 0.06 }} />)}
          <motion.div initial={false} animate={{ scale: 0.8 + level * 0.24 }} transition={move}><Moon part={done ? 1 : 0.12 + 0.78 * (1 - left / total)} kind={kind} /></motion.div>
        </div>
        <div className="breath-word">
          <AnimatePresence mode="wait"><motion.b key={done ? "koniec" : phase} role="status" data-long={!on} initial={{ opacity: 0, y: 14, filter: "blur(6px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -10, filter: "blur(6px)", transition: { duration: 0.18 } }} transition={{ duration: 0.4 }}>{word}</motion.b></AnimatePresence>
          {!done && <span aria-hidden="true">{count}</span>}
        </div>
      </div>
      <div className="breath-end">
        {done ? <><motion.button className="calm-start" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} whileTap={{ scale: 0.95 }} onClick={onClose}><Check size={20} /> Gotowe</motion.button><button className="breath-again" onClick={() => setRound(round + 1)}>Jeszcze raz</button></>
          : <p>Jeszcze {clock(left)}</p>}
      </div>
    </motion.div>, document.body);
}

/** Pięć zmysłów: każda znaleziona rzecz to jeden bąbelek do dotknięcia. */
function Senses() {
  const [at, setAt] = useState<number | null>(null), [got, setGot] = useState<number[]>([]), wait = useRef(0);
  useEffect(() => () => clearTimeout(wait.current), []);
  const S = at !== null ? SENSES[at] : undefined;
  const go = (n: number | null) => { clearTimeout(wait.current); setGot([]); setAt(n); };
  const pop = (i: number) => { setGot((g) => (g.includes(i) ? g : [...g, i])); };
  // Chwila na oddech, zanim pojawi się następny zmysł.
  useEffect(() => { if (S && got.length === S.n) wait.current = window.setTimeout(() => go(at! + 1), 900); }, [got]);
  return (
    <section className="senses" style={{ "--sense": S?.color ?? "#43357f" } as React.CSSProperties}>
      <Bubbles count={8} />
      <ol className="senses-way" aria-hidden="true">{SENSES.map((s, i) => <li key={s.n} data-on={at !== null && i <= at} data-now={i === at}>{at !== null && i < at ? <Check size={18} strokeWidth={3} /> : <s.icon size={19} />}</li>)}</ol>
      <AnimatePresence mode="wait">
        {at === null ? (
          <motion.div key="start" className="sense" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -12 }}>
            <h2>Pięć zmysłów</h2><p>Pomaga, gdy myśli pędzą albo wszystko wydaje się nierzeczywiste. Krok po kroku wrócisz do tego, co jest tu i teraz.</p>
            <motion.button className="calm-start" whileTap={{ scale: 0.95 }} onClick={() => go(0)}>Zacznij</motion.button>
          </motion.div>
        ) : !S ? (
          <motion.div key="end" className="sense" role="status" initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}>
            <h2>Jesteś tu i teraz</h2><p>Weź jeszcze jeden spokojny oddech. Możesz tu wrócić, kiedy tylko chcesz.</p>
            <motion.button className="calm-start" whileTap={{ scale: 0.95 }} onClick={() => go(null)}><Check size={20} /> Gotowe</motion.button>
          </motion.div>
        ) : (
          <motion.div key={at} className="sense" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50 }}>
            <h2 role="status">{S.n} {S.text}</h2><p>{S.tip}</p>
            <div className="sense-pops" role="group" aria-label="Dotknij bąbelka za każdą znalezioną rzecz">
              {Array.from({ length: S.n }, (_, i) => (
                <motion.button key={i} aria-pressed={got.includes(i)} aria-label={`Rzecz ${i + 1}`} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 260, damping: 13, delay: 0.1 + i * 0.07 }} whileTap={{ scale: 0.8 }} onClick={() => pop(i)}>
                  <AnimatePresence>{got.includes(i) && <motion.span initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 320, damping: 14 }}><Check size={26} strokeWidth={3} /></motion.span>}</AnimatePresence>
                </motion.button>
              ))}
            </div>
            <div className="sense-foot"><small>Dotknij bąbelka za każdą znalezioną rzecz.</small><button onClick={() => go(at + 1)}>Pomiń</button></div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
