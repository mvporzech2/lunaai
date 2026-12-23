// Własne okienko „na pewno?” zamiast przeglądarkowego. Użycie: if (await sure({ … })) usuń();
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";

type Question = { title: string; /** Czego dotyczy, np. tytuł rozmowy. */ what?: string; text?: string; yes: string; no?: string; icon?: ReactNode };
type Open = Question & { id: number; answer: (ok: boolean) => void };
let show: ((q: Open) => void) | null = null;
let count = 0;
export const sure = (q: Question) => new Promise<boolean>((answer) => { if (show) show({ ...q, id: ++count, answer }); else answer(false); });

/** Kosz: klapka się uchyla, a karteczka wpada do środka. */
const Bin = () => (
  <svg className="bin" width="76" height="76" viewBox="0 0 76 76" aria-hidden="true">
    <rect className="bin-note" x="29" y="8" width="18" height="22" rx="4" />
    <path className="bin-body" d="M19 30H57L53.6 60.5A7 7 0 0 1 46.6 67H29.4A7 7 0 0 1 22.4 60.5Z" />
    <path className="bin-line" d="M32 39V57M44 39V57" />
    <g className="bin-lid"><path d="M15 27H61" /><path d="M31 26V22.5A3.5 3.5 0 0 1 34.5 19H41.5A3.5 3.5 0 0 1 45 22.5V26" /></g>
  </svg>
);

/** Miejsce na okienko. Siedzi w głównym widoku, więc blokada PIN je zamyka i nie zostawia tytułów na ekranie. */
export function AskHost() {
  const [q, setQ] = useState<Open | null>(null), now = useRef<Open | null>(null);
  const finish = (ok: boolean) => { now.current?.answer(ok); now.current = null; setQ(null); };
  useEffect(() => {
    show = (next) => { now.current?.answer(false); now.current = next; setQ(next); };
    return () => { show = null; now.current?.answer(false); now.current = null; };
  }, []);
  return <AnimatePresence>{q && <Box key={q.id} q={q} finish={finish} />}</AnimatePresence>;
}

function Box({ q, finish }: { q: Open; finish: (ok: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null), stay = useRef<HTMLButtonElement>(null);
  useEffect(() => { const d = ref.current!; d.showModal(); stay.current?.focus({ preventScroll: true }); return () => d.close(); }, []);
  return (
    // Klawisze zostają w okienku, żeby Escape nie trafił też do lekcji pod spodem.
    <motion.dialog ref={ref} className="ask" role="alertdialog" aria-labelledby="ask-title" aria-describedby="ask-text" exit={{ opacity: 0, transition: { duration: 0.16 } }}
      onKeyDown={(e) => e.stopPropagation()} onCancel={(e) => { e.preventDefault(); finish(false); }} onClick={(e) => { if (e.target === ref.current) finish(false); }}>
      <motion.div className="ask-box" initial={{ opacity: 0, y: 46, scale: 0.88 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ y: 18, scale: 0.94, transition: { duration: 0.16 } }} transition={{ type: "spring", stiffness: 260, damping: 20 }}>
        <motion.div className="ask-icon" initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 240, damping: 13, delay: 0.08 }}>{q.icon ?? <Bin />}</motion.div>
        <h2 id="ask-title">{q.title}</h2>
        <div id="ask-text">{q.what && <p className="ask-what">{q.what}</p>}{q.text && <p>{q.text}</p>}</div>
        <div className="ask-go">
          <motion.button ref={stay} type="button" className="secondary" whileTap={{ scale: 0.95 }} onClick={() => finish(false)}>{q.no ?? "Zostaw"}</motion.button>
          <motion.button type="button" className="primary coral" whileTap={{ scale: 0.95 }} onClick={() => finish(true)}>{q.yes}</motion.button>
        </div>
      </motion.div>
    </motion.dialog>
  );
}
