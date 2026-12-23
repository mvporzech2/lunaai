// Pluska: aksolotl, który uczy razem z Tobą. Rysunek w SVG, żeby każda część mogła się ruszać.
import { motion, useReducedMotion } from "motion/react";

export type PluskaMood = "happy" | "proud" | "sad" | "think" | "sleep";
const MOUTH: Record<PluskaMood, string> = {
  happy: "M84 98Q100 112 116 98", proud: "M80 95Q100 124 120 95Q100 101 80 95Z", sad: "M88 106Q100 96 112 106", think: "M90 102Q100 100 110 103", sleep: "M92 101Q100 106 108 101",
};
/** Skrzela: po trzy piórka z każdej strony głowy. */
const GILLS = [[-28, 0], [2, 0.25], [32, 0.5]] as const;

export function Pluska({ size = 120, mood = "happy", className = "" }: { size?: number; mood?: PluskaMood; className?: string }) {
  const still = useReducedMotion();
  const loop = (duration: number, delay = 0) => ({ duration, delay, repeat: Infinity, ease: "easeInOut" as const });
  const closed = mood === "sleep" || mood === "proud";
  return (
    <motion.svg className={`pluska ${className}`} width={size} height={size} viewBox="0 0 200 200" aria-hidden="true"
      animate={still ? undefined : mood === "proud" ? { y: [0, -12, 0], rotate: [0, -4, 4, 0] } : mood === "sad" ? { rotate: [0, -2, 0] } : { y: [0, -5, 0] }} transition={loop(mood === "proud" ? 0.9 : mood === "sleep" ? 4.5 : 3)}>
      <ellipse cx="100" cy="188" rx="46" ry="6" fill="#1d2a4b" opacity=".12" />
      <motion.path d="M136 158C170 164 184 142 178 120C174 132 160 136 146 132Z" fill="#f7a8b0" style={{ transformBox: "view-box", originX: "140px", originY: "150px" }} animate={still ? undefined : { rotate: [0, 9, 0] }} transition={loop(2)} />
      <path d="M60 140C60 112 140 112 140 140C146 176 124 186 100 186S54 176 60 140Z" fill="#ffb9bd" />
      <ellipse cx="100" cy="160" rx="25" ry="21" fill="#ffe3da" />
      <path d="M106 149a13 13 0 1 0 9 19a10 10 0 0 1-9-19Z" fill="#ffc65c" />
      {[-1, 1].map((s) => (
        <g key={s} transform={s < 0 ? undefined : "matrix(-1 0 0 1 200 0)"}>
          {GILLS.map(([turn, delay]) => (
            <motion.g key={turn} style={{ transformBox: "view-box", originX: "50px", originY: "78px" }} initial={{ rotate: turn }} animate={still ? { rotate: turn } : { rotate: [turn, turn + (mood === "sad" ? -4 : 9), turn] }} transition={loop(mood === "proud" ? 0.8 : 2.4, delay)}>
              <path d="M54 84C36 88 18 82 8 70C24 66 42 68 56 74Z" fill="#e8596a" />
              <path d="M50 79C36 80 24 77 14 71" stroke="#ff96a0" strokeWidth="3.5" strokeLinecap="round" fill="none" />
            </motion.g>
          ))}
        </g>
      ))}
      <path d="M100 34C140 34 160 58 160 84C160 112 134 126 100 126S40 112 40 84C40 58 60 34 100 34Z" fill="#ffc6c8" />
      <path d="M100 40C124 40 142 50 149 66C132 54 68 54 51 66C58 50 76 40 100 40Z" fill="#fff" opacity=".28" />
      <ellipse cx="60" cy="99" rx="11" ry="6.5" fill="#ff8a78" opacity=".5" /><ellipse cx="140" cy="99" rx="11" ry="6.5" fill="#ff8a78" opacity=".5" />
      {[68, 132].map((x) => closed
        ? <path key={x} d={mood === "sleep" ? `M${x - 9} 82Q${x} 90 ${x + 9} 82` : `M${x - 9} 86Q${x} 74 ${x + 9} 86`} stroke="#1d2a4b" strokeWidth="4.5" strokeLinecap="round" fill="none" />
        : <motion.g key={x} style={{ transformBox: "view-box", originX: `${x}px`, originY: "82px" }} animate={still ? undefined : { scaleY: [1, 1, 0.08, 1] }} transition={{ duration: 4.2, times: [0, 0.93, 0.965, 1], repeat: Infinity }}>
            <circle cx={x} cy="82" r="9.5" fill="#1d2a4b" /><circle cx={x + (mood === "think" ? 4 : 3)} cy={mood === "think" ? 76.5 : 78.5} r="3.4" fill="#fff" /><circle cx={x - 3} cy="86" r="1.6" fill="#fff" opacity=".8" />
          </motion.g>)}
      {mood === "sad" && <><path d="M58 68L74 64" stroke="#1d2a4b" strokeWidth="3.5" strokeLinecap="round" /><path d="M142 68L126 64" stroke="#1d2a4b" strokeWidth="3.5" strokeLinecap="round" /></>}
      <motion.path initial={false} d={MOUTH[mood]} stroke="#8c2f3b" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill={mood === "proud" ? "#c9434f" : "none"} />
      <motion.g style={{ transformBox: "view-box", originX: "66px", originY: "142px" }} animate={still ? undefined : mood === "proud" ? { rotate: [-120, -150, -120] } : mood === "think" ? { rotate: -70 } : { rotate: [0, 6, 0] }} transition={mood === "think" ? { duration: 0.4 } : loop(mood === "proud" ? 0.45 : 3)}><path d="M68 136C54 140 48 154 52 164C62 164 72 154 74 144Z" fill="#ffadb2" /></motion.g>
      <motion.g style={{ transformBox: "view-box", originX: "134px", originY: "142px" }} animate={still ? undefined : mood === "proud" ? { rotate: [120, 150, 120] } : { rotate: [0, -6, 0] }} transition={loop(mood === "proud" ? 0.45 : 3)}><path d="M132 136C146 140 152 154 148 164C138 164 128 154 126 144Z" fill="#ffadb2" /></motion.g>
      {mood === "sleep" && [0, 1, 2].map((i) => <motion.text key={i} x={150 + i * 13} y={50 - i * 13} fontSize={16 + i * 4} fontWeight="700" fill="#7f8fbd" animate={still ? undefined : { opacity: [0, 1, 0], y: [4, -4, -10] }} transition={loop(3, i * 0.5)}>z</motion.text>)}
    </motion.svg>
  );
}
/** Pluska z dymkiem. */
export const PluskaSays = ({ children, mood, size = 104 }: { children: React.ReactNode; mood?: PluskaMood; size?: number }) => (
  <div className="says"><Pluska size={size} mood={mood} /><motion.p initial={{ opacity: 0, scale: 0.85, x: -10 }} animate={{ opacity: 1, scale: 1, x: 0 }} transition={{ type: "spring", stiffness: 220, damping: 18, delay: 0.15 }}>{children}</motion.p></div>
);
