// Jedna lekcja na pełnym ekranie. Ćwiczenie z błędem wraca na końcu, więc każdą lekcję da się skończyć.
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Flame, Star, X } from "lucide-react";
import { plain, shuffle, starsFor, type Exercise } from "../shared/learn.ts";
import { Pluska } from "./Pluska.tsx";
import { Bubbles } from "./Scene.tsx";
import { soundRight, soundWrong } from "./sound.ts";
import { sure } from "./Ask.tsx";
import { feel } from "./feel.ts";

const PRAISE = ["Brawo!", "Dokładnie tak!", "Pięknie!", "Tak jest!", "Świetnie!"], COMFORT = ["Prawie!", "Nic się nie stało.", "To podchwytliwe.", "Zaraz to powtórzymy."];

type Answer = { ready: boolean; right: boolean };
type Part<T extends Exercise["type"]> = { e: Extract<Exercise, { type: T }>; done: boolean; onAnswer: (a: Answer) => void };

function Choice({ e, done, onAnswer }: Part<"choice">) {
  const [picked, setPicked] = useState<number | null>(null);
  return (
    <div className="ex-options" role="radiogroup" aria-label={e.q}>
      {e.options.map((o, i) => (
        <motion.button key={o} type="button" role="radio" aria-checked={picked === i} disabled={done} className="ex-tile" data-state={done ? (i === e.answer ? "good" : i === picked ? "bad" : undefined) : undefined}
          initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05, type: "spring", stiffness: 260, damping: 22 }} whileTap={{ y: 3 }}
          onClick={() => { setPicked(i); onAnswer({ ready: true, right: i === e.answer }); }}>{o}</motion.button>
      ))}
    </div>
  );
}
function Order({ e, done, onAnswer }: Part<"order">) {
  const bank = useMemo(() => shuffle([...e.words, ...e.extra]).map((w, id) => ({ id, w })), [e]);
  const [used, setUsed] = useState<number[]>([]);
  const set = (next: number[]) => { setUsed(next); onAnswer({ ready: next.length > 0, right: plain(next.map((i) => bank[i].w).join(" ")) === plain(e.words.join(" ")) }); };
  const chip = (b: { id: number; w: string }, onClick: () => void) => <motion.button layoutId={`w${b.id}`} layout key={b.id} type="button" className="ex-word" disabled={done} onClick={onClick} transition={{ type: "spring", stiffness: 420, damping: 32 }}>{b.w}</motion.button>;
  return (
    <>
      <div className="ex-line" aria-label="Twoje zdanie">{used.map((i) => chip(bank[i], () => set(used.filter((x) => x !== i))))}</div>
      <div className="ex-bank" aria-label="Słowa do wyboru">{bank.map((b) => used.includes(b.id) ? <span key={b.id} className="ex-word ex-gap" aria-hidden="true">{b.w}</span> : chip(b, () => set([...used, b.id])))}</div>
    </>
  );
}
function Match({ e, done, onAnswer }: Part<"match">) {
  const left = useMemo(() => shuffle(e.pairs.map((p) => p[0])), [e]), right = useMemo(() => shuffle(e.pairs.map((p) => p[1])), [e]);
  const [a, setA] = useState<string | null>(null), [b, setB] = useState<string | null>(null), [found, setFound] = useState<string[]>([]), [wrong, setWrong] = useState(false), missed = useRef(0);
  const attempt = (x: string | null, y: string | null) => {
    setA(x); setB(y);
    if (!x || !y) return;
    if (e.pairs.some((p) => p[0] === x && p[1] === y)) {
      const next = [...found, x, y];
      setFound(next); setA(null); setB(null);
      // Jedna pomyłka przy łączeniu nic nie psuje, dopiero dwie oznaczają powtórkę.
      if (next.length === e.pairs.length * 2) onAnswer({ ready: true, right: missed.current < 2 });
    } else { missed.current++; setWrong(true); setTimeout(() => { setWrong(false); setA(null); setB(null); }, 420); }
  };
  const tile = (t: string, on: boolean, click: () => void) => <motion.button type="button" key={t} className="ex-tile" aria-pressed={on} disabled={done || wrong || found.includes(t)} data-state={found.includes(t) ? "good" : on && wrong ? "bad" : undefined} animate={on && wrong ? { x: [0, -6, 6, -4, 0] } : { x: 0 }} whileTap={{ y: 3 }} onClick={click}>{t}</motion.button>;
  return <div className="ex-match"><div>{left.map((t) => tile(t, a === t, () => attempt(a === t ? null : t, b)))}</div><div>{right.map((t) => tile(t, b === t, () => attempt(a, b === t ? null : t)))}</div></div>;
}
function Write({ e, done, onAnswer }: Part<"write">) {
  const [text, setText] = useState("");
  return <input className="ex-input" autoFocus aria-label="Twoja odpowiedź" placeholder="Wpisz odpowiedź" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={80} value={text} readOnly={done}
    onChange={(ev) => { setText(ev.target.value); onAnswer({ ready: !!ev.target.value.trim(), right: e.answers.some((x) => plain(x) === plain(ev.target.value)) }); }} />;
}
const solution = (e: Exercise) => (e.type === "choice" ? e.options[e.answer] : e.type === "order" ? e.words.join(" ") : e.type === "write" ? e.answers[0] : "");

/** exam: próbny sprawdzian. Bez podpowiedzi i powtórek, a wynik i dobre odpowiedzi dopiero na końcu. */
export function LessonPlayer({ title, items, onClose, onDone, exam = false }: { title: string; items: Exercise[]; exam?: boolean; onClose: () => void; onDone: (right: number, total: number) => Promise<{ xp: number } | null> }) {
  const still = useReducedMotion();
  const [queue, setQueue] = useState(() => items.map((e, i) => ({ e, first: true, key: i }))), [at, setAt] = useState(0), [right, setRight] = useState(0);
  const [answer, setAnswer] = useState<Answer>({ ready: false, right: false }), [shown, setShown] = useState(false), [end, setEnd] = useState<{ xp: number | null } | null>(null);
  const [row, setRow] = useState(0), [missed, setMissed] = useState<Exercise[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const now = queue[at], e = now?.e;
  const line = useMemo(() => { const l = answer.right ? PRAISE : COMFORT; return l[Math.floor(Math.random() * l.length)]; }, [shown, at]);

  const check = () => {
    setShown(true);
    if (answer.right) soundRight(); else soundWrong();
    setRow(answer.right ? row + 1 : 0);
    if (answer.right) { if (now.first) setRight((r) => r + 1); } else setQueue((q) => [...q, { e, first: false, key: q.length }]);
  };
  const hand = () => {
    if (answer.right) setRight((r) => r + 1); else setMissed((m) => [...m, e]);
    if (at + 1 < queue.length) { setAt(at + 1); setAnswer({ ready: false, right: false }); feel.tick(); } else { setEnd({ xp: 0 }); feel.done(); }
  };
  const next = () => {
    if (at + 1 < queue.length) { setAt(at + 1); setAnswer({ ready: false, right: false }); setShown(false); return; }
    setEnd({ xp: null });
    void onDone(right, items.length).then((r) => setEnd({ xp: r?.xp ?? 0 }));
  };
  const go = useRef(() => {});
  go.current = () => { if (end) onClose(); else if (shown) next(); else if (answer.ready) { if (exam) hand(); else check(); } };
  const leave = async () => { if (end || at === 0 || await sure({ title: exam ? "Przerwać sprawdzian?" : "Przerwać lekcję?", text: exam ? "Odpowiedzi przepadną." : "Postęp z tej lekcji przepadnie.", yes: "Przerwij", no: "Uczę się dalej", icon: <Pluska size={96} mood="sad" /> })) onClose(); };
  const out = useRef(leave); out.current = leave;
  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") void out.current();
      // Enter na przycisku i tak go naciska.
      if (ev.key === "Enter" && !(ev.target instanceof HTMLButtonElement)) { ev.preventDefault(); go.current(); }
    };
    addEventListener("keydown", key);
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    return () => { removeEventListener("keydown", key); before?.focus?.(); };
  }, []);
  const stars = starsFor(right, items.length);

  return createPortal(
    <motion.div ref={box} tabIndex={-1} className="lesson" role="dialog" aria-modal="true" aria-label={title} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }}>
      {end && exam ? (
        <div className="lesson-end mock-end">
          <Pluska size={150} mood={right * 2 >= items.length ? "proud" : "happy"} />
          <h1>{Math.round((right / items.length) * 100)}%</h1>
          <p>{right} z {items.length} dobrze. {right === items.length ? "Umiesz wszystko!" : right >= items.length * 0.75 ? "Bardzo dobry wynik, zostały drobiazgi." : right * 2 >= items.length ? "Podstawy już masz. Powtórz to, co poniżej." : "Dobrze, że to tylko próba. Zacznij od rzeczy poniżej."}</p>
          {!!missed.length && <section><h2>Do powtórki</h2><ul>{missed.map((m, i) => <li key={i}><b>{m.q}</b><span>{solution(m)}</span>{m.type !== "match" && m.why && <small>{m.why}</small>}</li>)}</ul></section>}
          <button className="primary big" onClick={onClose}>Gotowe</button>
        </div>
      ) : end ? (
        <div className="lesson-end">
          {!still && Array.from({ length: 22 }, (_, i) => <motion.i key={i} className="bubble-fx" style={{ left: `${(i * 37) % 100}%`, width: 10 + ((i * 7) % 22), height: 10 + ((i * 7) % 22) }} initial={{ y: "105vh", opacity: 0.9 }} animate={{ y: "-15vh" }} transition={{ duration: 2.4 + (i % 5) * 0.5, delay: (i % 7) * 0.12, ease: "easeOut" }} />)}
          <Pluska size={190} mood="proud" />
          <h1>{stars === 3 ? "Bezbłędnie!" : "Lekcja skończona!"}</h1>
          <div className="stars" role="img" aria-label={`Gwiazdki: ${stars} z 3`}>{[1, 2, 3].map((n) => <motion.span key={n} data-on={n <= stars} initial={{ scale: 0, rotate: -60 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 240, damping: 12, delay: 0.25 + n * 0.18 }}><Star size={46} fill="currentColor" /></motion.span>)}</div>
          <p className="muted">{right} z {items.length} za pierwszym razem{end.xp ? ` • +${end.xp} kropli` : ""}</p>
          <button className="primary big" onClick={onClose} disabled={end.xp === null}>Dalej</button>
        </div>
      ) : (
        <>
          <Bubbles count={8} />
          <header className="lesson-top"><button className="icon" aria-label="Przerwij lekcję" onClick={() => void leave()}><X size={22} /></button><div className="lesson-bar" role="progressbar" aria-label="Postęp lekcji" aria-valuenow={at} aria-valuemin={0} aria-valuemax={queue.length}><motion.div initial={false} animate={{ width: `${((at + (shown && answer.right ? 1 : 0)) / queue.length) * 100}%` }} transition={{ type: "spring", stiffness: 120, damping: 20 }} /></div></header>
          <AnimatePresence mode="wait">
            <motion.section key={now.key} className="lesson-body" initial={{ opacity: 0, x: 50 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -50, transition: { duration: 0.15 } }}>
              {!now.first ? <p className="again">Jeszcze raz</p> : row > 2 && <motion.p className="combo" initial={{ scale: 0.5, rotate: -6 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 260, damping: 11 }}><Flame size={16} /> {row} dobrze z rzędu</motion.p>}
              {exam && <p className="again">Pytanie {at + 1} z {queue.length}</p>}<h2>{e.q}</h2>
              {e.type === "choice" ? <Choice e={e} done={shown} onAnswer={setAnswer} /> : e.type === "order" ? <Order e={e} done={shown} onAnswer={setAnswer} /> : e.type === "match" ? <Match e={e} done={shown} onAnswer={setAnswer} /> : <Write e={e} done={shown} onAnswer={setAnswer} />}
            </motion.section>
          </AnimatePresence>
          <footer className="lesson-foot" data-state={shown ? (answer.right ? "good" : "bad") : undefined}>
            {shown && answer.right && !still && <div className="splash" aria-hidden="true">{Array.from({ length: 16 }, (_, i) => { const a = Math.PI * (1 + (i + 0.5) / 16), far = 90 + (i % 4) * 45, size = 9 + (i % 4) * 5; return <motion.i key={i} style={{ width: size, height: size, background: ["#ffc65c", "#52bcc0", "#ff8a78", "#bba2f2"][i % 4] }} initial={{ x: 0, y: 0, scale: 0 }} animate={{ x: Math.cos(a) * far * 1.5, y: [0, Math.sin(a) * far, Math.sin(a) * far + 60], scale: [0, 1, 0] }} transition={{ duration: 1.1, ease: "easeOut" }} />; })}</div>}
            <div role="status">
              {shown && <motion.div className="verdict" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
                <Pluska size={74} mood={answer.right ? "proud" : "sad"} />
                <div><b>{answer.right ? <Check size={18} /> : null}{line}</b>{!answer.right && solution(e) && <p>Dobra odpowiedź: <strong>{solution(e)}</strong></p>}{e.type !== "match" && e.why && e.why !== solution(e) && <p>{e.why}</p>}</div>
              </motion.div>}
            </div>
            <button className="primary big" disabled={!shown && !answer.ready} onClick={() => go.current()}>{exam ? (at + 1 < queue.length ? "Następne" : "Oddaj sprawdzian") : shown ? "Dalej" : "Sprawdź"}</button>
          </footer>
        </>
      )}
    </motion.div>, document.body);
}
