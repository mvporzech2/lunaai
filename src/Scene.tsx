// Miękkie tła: woda, bąbelki i płatki. Ruch robi CSS, więc nie obciąża strony i znika przy „ograniczaj ruch”.
import { motion, useReducedMotion } from "motion/react";
import type { Phase } from "../shared/cycle.ts";
import type { Season } from "../shared/wardrobe.ts";

const WAVE = "M0 90C200 20 400 20 600 90S1000 160 1200 90S1600 20 1800 90S2200 160 2400 90V200H0Z";
export const Sea = ({ className = "" }: { className?: string }) => (
  <div className={`tide ${className}`} aria-hidden="true">{[0, 1, 2].map((i) => <svg key={i} viewBox="0 0 2400 200" preserveAspectRatio="none"><path d={WAVE} /></svg>)}</div>
);
export const Bubbles = ({ count = 10 }: { count?: number }) => (
  <div className="bubbles" aria-hidden="true">{Array.from({ length: count }, (_, i) => {
    const size = 8 + ((i * 11) % 22);
    return <i key={i} style={{ left: `${(i * 41 + 7) % 96}%`, width: size, height: size, animationDuration: `${9 + (i % 5) * 2.5}s`, animationDelay: `${-i * 1.9}s` }} />;
  })}</div>
);
export const Petals = ({ count = 9 }: { count?: number }) => (
  <div className="petals" aria-hidden="true">{Array.from({ length: count }, (_, i) => (
    <i key={i} style={{ left: `${(i * 37 + 4) % 100}%`, scale: `${0.6 + ((i * 7) % 6) / 10}`, animationDuration: `${12 + (i % 4) * 3}s`, animationDelay: `${-i * 2.3}s` }} />
  ))}</div>
);

/** Jak szeroko otwarty jest kwiat w danej fazie cyklu. */
const OPEN: Record<Phase | "brak", number> = { okres: 0.62, folikularna: 0.8, płodna: 0.92, owulacja: 1, lutealna: 0.84, spóźnienie: 0.7, brak: 0.72 };
const LAYERS = [{ n: 8, r: 1, turn: 0 }, { n: 8, r: 0.76, turn: 22.5 }, { n: 6, r: 0.5, turn: 10 }];
const PETAL = "M0 0C-24 -18 -27 -58 0 -80C27 -58 24 -18 0 0Z";

/** Kwiat rozkwitający razem z cyklem. */
export function Flower({ phase }: { phase: Phase | "brak" }) {
  const still = useReducedMotion(), open = OPEN[phase];
  return (
    <g className="flower">
      {LAYERS.map((l, n) => (
        <motion.g key={n} initial={{ scale: 0, rotate: -50 + n * 20 }} animate={{ scale: l.r * open, rotate: 0 }} transition={{ type: "spring", stiffness: 38, damping: 11, delay: 0.1 + n * 0.14 }} style={{ transformBox: "view-box", originX: "0px", originY: "0px" }}>
          {Array.from({ length: l.n }, (_, i) => (
            <g key={i} transform={`rotate(${l.turn + (i * 360) / l.n})`}>
              <motion.path className={`petal petal-${n}`} d={PETAL} style={{ transformBox: "view-box", originX: "0px", originY: "0px" }}
                animate={still ? undefined : { scale: [1, 1.055, 1], rotate: [0, 2.5, 0] }} transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: i * 0.16 + n * 0.5 }} />
            </g>
          ))}
        </motion.g>
      ))}
      <motion.g initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 120, damping: 10, delay: 0.7 }}>
        <circle r="15" className="pollen" />
        {Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2; return <circle key={i} cx={9 * Math.cos(a)} cy={9 * Math.sin(a)} r="2.3" className="pollen-dot" />; })}
      </motion.g>
    </g>
  );
}

/** Pora roku w tle: śnieg, płatki, słońce albo liście. */
export function SeasonFx({ season, count = 14 }: { season: Season; count?: number }) {
  return (
    <div className="season-fx" data-season={season} aria-hidden="true">
      {season === "lato" && <b />}
      {Array.from({ length: count }, (_, i) => <i key={i} style={{ left: `${(i * 37 + 4) % 100}%`, "--s": 0.6 + ((i * 7) % 6) / 8, animationDuration: `${9 + (i % 5) * 2.2}s`, animationDelay: `${-i * 1.7}s` } as React.CSSProperties} />)}
    </div>
  );
}
