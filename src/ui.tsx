import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { X } from "lucide-react";

// Trzy kształty o tej samej liczbie punktów, żeby przejścia były płynne.
const BLOBS = [
  "M50 8C70 6 90 22 92 46C94 70 76 92 52 92C28 92 8 74 8 50C8 26 28 10 50 8Z",
  "M52 10C74 12 94 30 90 54C86 78 66 90 46 90C24 90 6 70 10 46C14 24 30 8 52 10Z",
  "M48 6C68 8 86 18 92 42C98 66 78 94 54 92C30 90 12 78 8 54C4 30 26 4 48 6Z",
];
/** Luna: żywa kropla wody, która faluje szybciej, gdy myśli. */
/** Logo: dymek rozmowy z księżycem nad wodą. Orb to twarz Luny przy odpowiedziach, a podczas generowania zastępują go bąbelki (Gen). */
export const Logo = ({ size }: { size: number }) => <img className="orb" src="/logo.svg" width={size} height={size} alt="" />;

export function Orb({ size = 40, active = false }: { size?: number; active?: boolean }) {
  const still = useReducedMotion();
  // Osobne id: wspólne psuły rysunek, gdy pierwsza kropla na stronie była ukryta.
  const id = useId();
  const loop = (duration: number) => ({ duration, repeat: Infinity, ease: "easeInOut" as const });
  return (
    <svg className="orb" width={size} height={size} viewBox="0 0 100 100" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}water`} x1="0" y1="0" x2="0.6" y2="1"><stop stopColor="#8fe0dc" /><stop offset="1" stopColor="#1b8ea3" /></linearGradient>
        <linearGradient id={`${id}sun`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#ffd98a" /><stop offset="1" stopColor="#ff8a70" /></linearGradient>
        <clipPath id={`${id}clip`}><motion.path d={BLOBS[0]} animate={still ? undefined : { d: [...BLOBS, BLOBS[0]] }} transition={loop(active ? 2.2 : 8)} /></clipPath>
      </defs>
      <g clipPath={`url(#${id}clip)`}>
        <rect width="100" height="100" fill={`url(#${id}sun)`} />
        <motion.path d="M-60 48C-45 36-30 36-15 48S15 60 30 48S60 36 75 48S105 60 120 48S150 36 165 48V110H-60Z" fill={`url(#${id}water)`}
          animate={still ? undefined : { x: [0, -45, 0], y: active ? [0, -10, 0] : [0, 4, 0] }} transition={loop(active ? 2.4 : 9)} />
        <motion.path d="M-60 62C-45 52-30 52-15 62S15 72 30 62S60 52 75 62S105 72 120 62S150 52 165 62V110H-60Z" fill="#12778a" opacity=".55"
          animate={still ? undefined : { x: [-45, 0, -45] }} transition={loop(active ? 1.9 : 7)} />
      </g>
    </svg>
  );
}

export function Waves() {
  return (
    <div className="waves" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <svg key={i} viewBox="0 0 2400 200" preserveAspectRatio="none">
          <path d="M0 90C200 20 400 20 600 90S1000 160 1200 90S1600 20 1800 90S2200 160 2400 90V200H0Z" />
        </svg>
      ))}
    </div>
  );
}

/** Szare paski w miejscu treści, która zaraz się wczyta. */
/** Adres okładki kafelka. Przeglądarka trzyma obrazki przez dobę, więc po ich wymianie trzeba podnieść numer. */
export const cover = (name: string) => `/okladki/${name}.jpg?v=2`;

/** Bąbelki: AI właśnie coś pisze albo układa. Kolor wybiera gen.css z motywu i nastroju. */
export const Gen = ({ size = 26 }: { size?: number }) => <i className="gen" style={{ width: size, height: size }} aria-hidden="true" />;
/** Pobiera GIF w bieżącym kolorze wcześniej, żeby był gotowy, zanim wiadomość wyjdzie. */
export function warmGen() { const url = getComputedStyle(document.documentElement).getPropertyValue("--gen").match(/url\(["']?([^"')]+)/)?.[1]; if (url) new Image().src = url; }

export const Waiting = ({ rows }: { rows: number }) => <div className="skeleton" role="status" aria-label="Wczytuję">{Array.from({ length: rows }, (_, i) => <span key={i} />)}</div>;

export function Page({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <motion.main className={`page ${className}`} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.16 } }}>
      {children}
    </motion.main>
  );
}

export function Choice<T extends string>({ options, value, onChange, label, off = [] }: { options: [T, string][]; value: T | null; onChange: (v: T) => void; label: string; off?: T[] }) {
  return (
    <div className="choices" role="radiogroup" aria-label={label}>
      {options.map(([key, text]) => (
        <motion.button type="button" key={key} role="radio" aria-checked={value === key} className="choice" disabled={off.includes(key)} whileTap={off.includes(key) ? undefined : { scale: 0.96 }} onClick={() => onChange(key)}>{text}</motion.button>
      ))}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current!; d.showModal(); d.querySelector<HTMLElement>("[autofocus], .modal-body > :not(header) input, .modal-body > :not(header) button")?.focus(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className="modal" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => e.target === ref.current && onClose()}>
      <motion.div className="modal-body" initial={{ opacity: 0, y: 40, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}>
        <header><h2>{title}</h2><button className="icon" onClick={onClose} aria-label="Zamknij"><X size={20} /></button></header>
        {children}
      </motion.div>
    </dialog>
  );
}

const ToastContext = createContext<(text: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null);
  const timer = useRef<number>(undefined);
  const show = useCallback((text: string) => {
    clearTimeout(timer.current);
    setToast({ id: Date.now(), text });
    timer.current = window.setTimeout(() => setToast(null), 5000);
  }, []);
  return (
    <ToastContext value={show}>
      {children}
      <div className="toasts" role="status">
        <AnimatePresence>{toast && (
          <motion.div key={toast.id} className="toast" initial={{ opacity: 0, y: 24, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 12 }}>{toast.text}</motion.div>
        )}</AnimatePresence>
      </div>
    </ToastContext>
  );
}
