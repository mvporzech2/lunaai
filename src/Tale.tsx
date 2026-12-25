// Opowieść na start: Pluska budzi się na dnie laguny i razem z nową osobą płynie na powierzchnię.
import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight } from "lucide-react";
import type { ActId } from "./acts.ts";
import { feel } from "./feel.ts";
import { Pluska } from "./Pluska.tsx";
import { Bubbles, Sea } from "./Scene.tsx";
import "./tale.css";

const WEED = "M20 200C8 150 34 120 18 78C10 52 22 22 30 4C42 40 54 64 40 104C32 134 48 160 42 200Z";
/** Tło całej drogi. up: jak wysoko już jesteśmy, od 0 (dno) do 1 (powierzchnia). */
export function Lagoon({ up, children }: { up: number; children: ReactNode }) {
  return (
    <motion.main className="tale" style={{ "--up": `${Math.round(up * 100)}%`, "--n": up } as React.CSSProperties} exit={{ opacity: 0 }}>
      <div className="tale-back" aria-hidden="true">
        <div className="tale-sun" /><div className="tale-rays"><i /><i /><i /></div>
        <Bubbles count={14} />
        <div className="tale-weeds">{[4, 13, 24, 68, 80, 92].map((x, i) => <svg key={x} viewBox="0 0 60 200" style={{ left: `${x}%`, height: `${17 + ((i * 7) % 12)}vh`, animationDelay: `${-i * 1.1}s` }}><path d={WEED} /></svg>)}</div>
        <Sea className="tale-top" />
      </div>
      {children}
    </motion.main>
  );
}

const SCENES: { act: ActId; text: string; more?: string; go: string }[] = [
  { act: "spi", text: "Na samym dnie laguny ktoś jeszcze smacznie śpi…", go: "Obudź Pluskę" },
  { act: "macha", text: "O, cześć! Jestem Pluska.", more: "Mieszkam w lagunie razem z Luną. Dobrze, że jesteś!", go: "Cześć, Plusko!" },
  { act: "gestykuluje", text: "Luna to sztuczna inteligencja, z którą pogadasz o wszystkim.", more: "Słucha, doradza, pomaga w nauce i pamięta to, co dla Ciebie ważne.", go: "Brzmi dobrze" },
  { act: "balon", text: "Płyniemy do niej na powierzchnię?", more: "Po drodze zadam Ci kilka krótkich pytań. Zajmie to około dwóch minut.", go: "Płyniemy!" },
];
export function Story({ onDone }: { onDone: () => void }) {
  const [at, setAt] = useState(0), s = SCENES[at];
  const next = () => { feel.pop(at); if (at + 1 < SCENES.length) setAt(at + 1); else onDone(); };
  return (
    <Lagoon up={at * 0.05}>
      <section className="tale-story" aria-live="polite">
        <motion.button type="button" className="tale-hero" aria-label={s.go} onClick={next} whileTap={{ scale: 0.94 }} animate={{ y: at ? [0, -34, 0] : 0 }} key={at ? "awake" : "asleep"} transition={{ type: "spring", stiffness: 120, damping: 12 }}><Pluska size={220} act={s.act} /></motion.button>
        <AnimatePresence mode="wait">
          <motion.div key={at} className="tale-words" initial={{ opacity: 0, y: 22, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -14, transition: { duration: 0.16 } }}>
            <h1>{s.text}</h1>{s.more && <p>{s.more}</p>}
          </motion.div>
        </AnimatePresence>
        <motion.button type="button" className="primary big" whileTap={{ scale: 0.96 }} autoFocus onClick={next}>{s.go} <ArrowRight size={18} /></motion.button>
        <div className="tale-dots" aria-hidden="true">{SCENES.map((_, i) => <i key={i} data-on={i === at} />)}</div>
        <button type="button" className="tale-skip" onClick={onDone}>Pomiń opowieść</button>
      </section>
    </Lagoon>
  );
}
export function Finale({ name, onDone }: { name: string; onDone: () => void }) {
  return (
    <Lagoon up={1}>
      <section className="tale-story">
        <motion.div className="tale-hero" initial={{ y: 160, scale: 0.7 }} animate={{ y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 90, damping: 9 }}><Pluska size={230} act="konfetti" /></motion.div>
        <motion.div className="tale-words" initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}><h1>Jesteśmy na powierzchni!</h1><p>{name}, Luna już na Ciebie czeka. Ja też będę w pobliżu.</p></motion.div>
        <motion.button type="button" className="primary big" whileTap={{ scale: 0.96 }} autoFocus onClick={onDone}>Poznaj Lunę <ArrowRight size={18} /></motion.button>
      </section>
    </Lagoon>
  );
}
