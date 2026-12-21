// Spokój: oddech prowadzony falą i ćwiczenie pięciu zmysłów. Działa bez internetu i niczego nie zapisuje.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Ear, Eye, Hand, Leaf, Play, Smile, Square, Vibrate } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { BackToMore } from "./More.tsx";
import { Page } from "./ui.tsx";

type Phase = [text: string, seconds: number, level: number];
/** level: jak wysoko stoi fala na końcu fazy (0 = nisko, 1 = wysoko). */
const BREATHS: Record<string, { name: string; when: string; phases: Phase[] }> = {
  wave: { name: "Fala", when: "Na co dzień i przed snem", phases: [["Wdech", 4, 1], ["Wydech", 6, 0]] },
  square: { name: "Kwadrat", when: "Przed sprawdzianem lub rozmową", phases: [["Wdech", 4, 1], ["Zatrzymaj", 4, 1], ["Wydech", 4, 0], ["Zatrzymaj", 4, 0]] },
  long: { name: "Długi wydech", when: "Gdy serce bije za szybko", phases: [["Wdech", 3, 1], ["Wydech", 7, 0]] },
};
const MINUTES = [1, 3, 5];
const SENSES = [
  { icon: Eye, n: 5, text: "rzeczy, które widzisz", tip: "Rozejrzyj się powoli. Może być okno, kubek, cień na ścianie." },
  { icon: Hand, n: 4, text: "rzeczy, których możesz dotknąć", tip: "Poczuj materiał ubrania, blat, własne dłonie." },
  { icon: Ear, n: 3, text: "dźwięki, które słyszysz", tip: "Zegar, ulica, Twój oddech." },
  { icon: Leaf, n: 2, text: "zapachy, które czujesz", tip: "Jeśli nic nie czujesz, przypomnij sobie dwa ulubione." },
  { icon: Smile, n: 1, text: "smak albo jedna dobra myśl", tip: "Łyk wody też się liczy." },
];

export function CalmPage({ me }: { me: Me }) {
  const [kind, setKind] = useState("wave"), [minutes, setMinutes] = useState(1), [run, setRun] = useState<{ end: number } | null>(null), [phase, setPhase] = useState(0), [count, setCount] = useState(0), [left, setLeft] = useState(0), [done, setDone] = useState(false), [buzz, setBuzz] = useState(false), [sense, setSense] = useState<number | null>(null);
  const b = BREATHS[kind], [text, seconds, level] = b.phases[phase % b.phases.length], hum = useRef(buzz);
  hum.current = buzz;
  useEffect(() => {
    if (!run) return;
    // Jeden zegar od czasu startu, więc fazy nie rozjeżdżają się po uśpieniu karty.
    const start = Date.now(), cycle = b.phases.reduce((a, p) => a + p[1], 0);
    let last = -1;
    const tick = () => {
      const t = (Date.now() - start) / 1000;
      if (Date.now() >= run.end) { setRun(null); setDone(true); return; }
      let rest = t % cycle, i = 0;
      while (rest >= b.phases[i][1]) { rest -= b.phases[i][1]; i++; }
      if (i !== last) { last = i; setPhase(i); if (hum.current) navigator.vibrate?.(i === 0 ? 60 : 30); }
      setCount(Math.ceil(b.phases[i][1] - rest)); setLeft(Math.ceil((run.end - Date.now()) / 1000));
    };
    tick();
    const id = setInterval(tick, 100);
    let lock: { release(): Promise<void> } | undefined, gone = false;
    (navigator as unknown as { wakeLock?: { request(k: string): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen").then((l) => { if (gone) void l.release(); else lock = l; }, () => {});
    return () => { gone = true; clearInterval(id); void lock?.release().catch(() => {}); };
  }, [run]);
  const start = () => { setDone(false); setPhase(0); setRun({ end: Date.now() + minutes * 60_000 }); };
  const high = run ? level : 0.35;
  const S = sense !== null ? SENSES[sense] : null;
  return (
    <Page className="calm">
      <BackToMore />
      <header className="page-top"><div><h1>Spokój</h1><p className="muted">Nic nie musisz. Wystarczy minuta.</p></div></header>
      <section className="sea" aria-label="Ćwiczenie oddechowe">
        <motion.div className="sea-moon" animate={{ y: run ? (level ? -18 : 18) : 0, scale: run ? (level ? 1.12 : 0.94) : 1 }} transition={{ duration: run ? seconds : 1.5, ease: "easeInOut" }} />
        {[0, 1, 2].map((i) => (
          <motion.div key={i} className={`sea-wave sea-${i}`} initial={false} animate={{ y: `${(1 - high) * 46 + i * 9}%` }} transition={{ duration: run ? seconds : 1.5, ease: "easeInOut", delay: i * 0.08 }}>
            <svg viewBox="0 0 2400 600" preserveAspectRatio="none"><path d="M0 60C200 0 400 0 600 60S1000 120 1200 60S1600 0 1800 60S2200 120 2400 60V600H0Z" /></svg>
          </motion.div>
        ))}
        <div className="sea-text">
          {run ? <><span className="sea-count" aria-hidden="true">{count}</span><AnimatePresence mode="wait"><motion.b key={phase} role="status" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>{text}</motion.b></AnimatePresence><small>Jeszcze {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</small></>
            : <motion.b key={String(done)} role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{done ? "Dobrze. Zostań tak jeszcze chwilę." : b.name}</motion.b>}
        </div>
        <button className="sea-go" onClick={() => (run ? setRun(null) : start())}>{run ? <><Square size={16} fill="currentColor" /> Zakończ</> : <><Play size={18} fill="currentColor" /> {done ? "Jeszcze raz" : "Zacznij"}</>}</button>
      </section>
      <div className="breaths" role="radiogroup" aria-label="Rodzaj oddechu">
        {Object.entries(BREATHS).map(([k, v]) => <motion.button key={k} role="radio" aria-checked={kind === k} disabled={!!run} whileTap={{ scale: 0.97 }} onClick={() => { setKind(k); setDone(false); }}><b>{v.name}</b><small>{v.when}</small><span>{v.phases.map((p) => p[1]).join(" · ")}</span></motion.button>)}
      </div>
      <div className="calm-set">
        <div className="choices" role="radiogroup" aria-label="Czas">{MINUTES.map((m) => <button key={m} className="choice" role="radio" aria-checked={minutes === m} disabled={!!run} onClick={() => setMinutes(m)}>{m} min</button>)}</div>
        {"vibrate" in navigator && <button className="choice" aria-pressed={buzz} onClick={() => setBuzz(!buzz)}><Vibrate size={17} /> Wibracje</button>}
      </div>
      <p className="muted small-note">Gdy zakręci Ci się w głowie, wróć do zwykłego oddechu.</p>

      <section className="senses card">
        <h2>Pięć zmysłów</h2>
        <AnimatePresence mode="wait">
          {!S ? <motion.div key="start" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}><p className="muted">Pomaga, gdy myśli pędzą albo wszystko wydaje się nierzeczywiste. Wróć do tego, co jest tu i teraz.</p><button className="secondary" onClick={() => setSense(0)}>Zacznij</button></motion.div>
            : <motion.div key={sense} className="sense" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }}><S.icon size={34} /><p><b>Znajdź {S.n}</b> {S.text}.</p><p className="muted">{S.tip}</p><button className="primary" onClick={() => setSense(sense! + 1 < SENSES.length ? sense! + 1 : null)}>{sense! + 1 < SENSES.length ? "Mam, dalej" : "Gotowe"}</button></motion.div>}
        </AnimatePresence>
      </section>
      <p className="muted small-note">Jeśli to nie mija albo robi się niebezpiecznie, zadzwoń. {me.minor ? <><a href="tel:116111">116 111</a> to bezpłatny telefon zaufania dla dzieci i młodzieży</> : <><a href="tel:116123">116 123</a> to bezpłatny telefon wsparcia dla dorosłych</>}, a <a href="tel:112">112</a> ratuje życie.</p>
    </Page>
  );
}
