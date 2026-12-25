// Przerwa: trzy spokojne gry na dwie minuty. Bez punktów karnych, rekordów i pośpiechu.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Anchor, ArrowLeft, Bird, Delete, Fish, RotateCcw, Sailboat, Shell, Snail, Star, Turtle } from "lucide-react";
import { dealPairs, drawWord, known, mark, TRIES } from "../shared/games.ts";
import type { ActId } from "./acts.ts";
import { feel } from "./feel.ts";
import { BackToMore } from "./More.tsx";
import { Pluska } from "./Pluska.tsx";
import { Page } from "./ui.tsx";
import "./break.css";

type Game = "bubbles" | "pairs" | "word";
const GAMES: { id: Game; title: string; text: string; act: ActId }[] = [
  { id: "bubbles", title: "Bąbelki", text: "Pękają z cichym dźwiękiem. Nic więcej nie trzeba.", act: "babelki" },
  { id: "pairs", title: "Morskie pary", text: "Odkryj dwie takie same karty.", act: "muszelki" },
  { id: "word", title: "Słowo", text: "Zgadnij słowo z pięciu liter.", act: "lupa" },
];
const PAUSE = 120;

export function BreakPage() {
  const [game, setGame] = useState<Game | null>(null), [secs, setSecs] = useState(0);
  useEffect(() => { setSecs(0); if (!game) return; const t = setInterval(() => { if (!document.hidden) setSecs((s) => s + 1); }, 1000); return () => clearInterval(t); }, [game]);
  const now = GAMES.find((g) => g.id === game);
  return (
    <Page className="break">
      {!now ? <><BackToMore /><h1>Przerwa</h1><p className="muted">Dwie minuty dla głowy. Bez wyników, nic tu nie da się przegrać.</p>
        <div className="break-list">{GAMES.map((g, i) => (
          <motion.button key={g.id} data-game={g.id} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 180, damping: 18, delay: i * 0.08 }} whileTap={{ scale: 0.97 }} onClick={() => { feel.open(); setGame(g.id); }}><Pluska size={130} act={g.act} /><span><b>{g.title}</b><small>{g.text}</small></span></motion.button>))}</div></>
      : <><header className="break-top"><button type="button" className="icon" aria-label="Wróć do gier" onClick={() => setGame(null)}><ArrowLeft size={22} /></button><h1>{now.title}</h1><i aria-hidden="true"><i style={{ width: `${Math.min(100, (secs / PAUSE) * 100)}%` }} /></i></header>
        {game === "bubbles" ? <Pop /> : game === "pairs" ? <Pairs /> : <Word />}
        <p className="break-note muted" role="status">{secs >= PAUSE ? "Minęły dwie minuty. Możesz grać dalej albo wrócić do swoich spraw." : ""}</p></>}
    </Page>
  );
}

const SOFT = ["spokój", "wdech", "wydech", "lekko", "cisza", "już dobrze", "powoli", "odpuść"];
const makeBubble = (id: number) => ({ id, x: 4 + Math.random() * 78, y: 6 + Math.random() * 66, size: 62 + Math.random() * 52, secs: 9 + Math.random() * 8, hue: id % 4, wait: 0 });
function Pop() {
  const next = useRef(12);
  const [list, setList] = useState(() => Array.from({ length: 11 }, (_, i) => ({ ...makeBubble(i), wait: -Math.random() * 14 }))), [n, setN] = useState(0), [marks, setMarks] = useState<{ id: number; x: number; y: number; text: string }[]>([]);
  const swap = (id: number) => setList((l) => l.map((b) => (b.id === id ? makeBubble(next.current++) : b)));
  const pop = (id: number, el: HTMLElement) => {
    const a = el.getBoundingClientRect(), box = el.parentElement!.getBoundingClientRect(), m = { id, x: a.left - box.left + a.width / 2, y: a.top - box.top + a.height / 2, text: (n + 1) % 5 ? "" : SOFT[((n + 1) / 5 - 1) % SOFT.length] };
    feel.pop(n); setN(n + 1); swap(id);
    setMarks((l) => [...l.slice(-7), m]);
    setTimeout(() => setMarks((l) => l.filter((x) => x !== m)), 1500);
  };
  return (
    <div className="pop-sea">
      {list.map((b) => <button key={b.id} type="button" className="pop" aria-label="Bąbelek" data-hue={b.hue} style={{ left: `${b.x}%`, width: b.size, height: b.size, animationDuration: `${b.secs}s`, animationDelay: `${b.wait}s`, "--y": `${b.y}%` } as React.CSSProperties} onPointerDown={(e) => { e.preventDefault(); pop(b.id, e.currentTarget); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pop(b.id, e.currentTarget); } }} onAnimationEnd={() => swap(b.id)} />)}
      {marks.map((m) => <span key={m.id} className="popped" aria-hidden="true" style={{ left: m.x, top: m.y }}>{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ rotate: `${i * 51}deg` }} />)}{m.text && <b>{m.text}</b>}</span>)}
      <Pluska size={120} act={n && n % 12 < 3 ? "klaszcze" : "babelki"} className="pop-pet" />
    </div>
  );
}

const SEA = [{ icon: Fish, name: "ryba", tone: "#c4453a" }, { icon: Shell, name: "muszla", tone: "#9a5a00" }, { icon: Turtle, name: "żółw", tone: "#17734a" }, { icon: Star, name: "rozgwiazda", tone: "#b0476f" }, { icon: Sailboat, name: "żaglówka", tone: "#12778a" }, { icon: Snail, name: "ślimak", tone: "#6a4fc0" }, { icon: Anchor, name: "kotwica", tone: "#2f5f9e" }, { icon: Bird, name: "mewa", tone: "#54617f" }];
const KINDS = 6;
function Pairs() {
  const [deck, setDeck] = useState(() => dealPairs(KINDS)), [open, setOpen] = useState<number[]>([]), [found, setFound] = useState<number[]>([]);
  const timer = useRef(0), won = found.length === KINDS;
  useEffect(() => () => clearTimeout(timer.current), []);
  const flip = (i: number) => {
    if (open.includes(i) || found.includes(deck[i])) return;
    // Trzecia karta od razu zakrywa poprzednie, więc nie trzeba czekać.
    clearTimeout(timer.current);
    const first = open.length === 1 ? open[0] : null;
    if (first === null) { feel.tick(); setOpen([i]); return; }
    setOpen([first, i]);
    if (deck[first] === deck[i]) { const all = [...found, deck[i]]; if (all.length === KINDS) feel.done(); else feel.pop(all.length + 1); setFound(all); setOpen([]); }
    else { feel.tick(); timer.current = window.setTimeout(() => setOpen([]), 1100); }
  };
  const again = () => { clearTimeout(timer.current); setOpen([]); setFound([]); setTimeout(() => setDeck(dealPairs(KINDS)), 260); };
  return (
    <div className="pairs">
      <div className="pairs-grid">{deck.map((k, i) => { const { icon: Icon, name, tone } = SEA[k], up = open.includes(i) || found.includes(k); return (
        <button key={i} type="button" className="pair" data-up={up} data-found={found.includes(k)} aria-label={up ? `Karta ${i + 1}: ${name}` : `Karta ${i + 1}, zakryta`} onClick={() => flip(i)}><i><span className="pair-back" /><span className="pair-face" style={{ color: tone }}><Icon size={38} strokeWidth={1.9} /></span></i></button>); })}</div>
      <Finish show={won} title="Wszystkie pary odnalezione!" again={again} />
    </div>
  );
}

const KEYS = ["ąćęłńóśźż", "ertyuiop", "asdfghjkl", "zcbnmw"];
let recent: string[] = [];
function Word() {
  const [word, setWord] = useState(() => drawWord(recent)), [tries, setTries] = useState<string[]>([]), [now, setNow] = useState(""), [shake, setShake] = useState(0);
  const won = tries.at(-1) === word, over = won || tries.length >= TRIES, hints = known(tries, word);
  useEffect(() => { recent = [...recent, word].slice(-30); }, [word]);
  const type = (c: string) => { if (!over && [...now].length < 5) { feel.tap(); setNow(now + c); } };
  const back = () => setNow([...now].slice(0, -1).join(""));
  const enter = () => {
    if (over) return;
    if ([...now].length < 5) { setShake(shake + 1); return; }
    const all = [...tries, now];
    setTries(all); setNow("");
    if (now === word) feel.done(); else feel.pop(mark(now, word).filter((m) => m === "ok").length);
  };
  const press = useRef((_: KeyboardEvent) => {});
  press.current = (e) => {
    if (e.ctrlKey && !e.altKey || e.metaKey) return;
    const c = e.key.toLocaleLowerCase("pl");
    if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement && !e.target.closest(".word-keys"))) { e.preventDefault(); enter(); }
    else if (e.key === "Backspace") back();
    else if (/^[a-ząćęłńóśźż]$/.test(c)) type(c);
  };
  useEffect(() => { const on = (e: KeyboardEvent) => press.current(e); addEventListener("keydown", on); return () => removeEventListener("keydown", on); }, []);
  const again = () => { setWord(drawWord(recent)); setTries([]); setNow(""); };
  return (
    <div className="word">
      <div className="word-grid" role="img" aria-label={tries.length ? `Próby: ${tries.map((t) => `${t}: ${mark(t, word).map((m, i) => `${[...t][i]} ${m === "ok" ? "na miejscu" : m === "near" ? "w innym miejscu" : "nie ma"}`).join(", ")}`).join(". ")}` : "Pusta plansza, sześć prób"}>
        {Array.from({ length: TRIES }, (_, r) => { const text = tries[r] ?? (r === tries.length ? now : ""), marks = tries[r] ? mark(tries[r], word) : []; return (
          <motion.div key={r} animate={r === tries.length && shake ? { x: [0, -7, 7, -4, 0] } : { x: 0 }} transition={{ duration: 0.3 }} {...(r === tries.length && { "data-now": true })}>{Array.from({ length: 5 }, (_, i) => <i key={i} data-mark={marks[i]} data-full={!!text[i]} style={{ transitionDelay: marks[i] ? `${i * 90}ms` : "0ms" }}>{text[i]?.toLocaleUpperCase("pl")}</i>)}</motion.div>); })}
      </div>
      {!over ? <><p className="word-legend"><span><i data-mark="ok">A</i> na miejscu</span><span><i data-mark="near">A</i> w innym miejscu</span></p>
        <div className="word-keys">{KEYS.map((row, r) => <div key={row}>{r === 3 && <button type="button" className="wide" onClick={enter}>Sprawdź</button>}{[...row].map((c) => <button key={c} type="button" data-mark={hints[c]} aria-label={`${c}${hints[c] === "miss" ? ", nie ma w słowie" : hints[c] ? ", jest w słowie" : ""}`} onClick={() => type(c)}>{c.toLocaleUpperCase("pl")}</button>)}{r === 3 && <button type="button" className="wide" aria-label="Usuń literę" onClick={back}><Delete size={20} /></button>}</div>)}</div></>
        : <Finish show title={won ? "Tak, to jest to słowo!" : `To było słowo „${word}”`} again={again} happy={won} />}
    </div>
  );
}
const Finish = ({ show, title, again, happy = true }: { show: boolean; title: string; again: () => void; happy?: boolean }) => (
  <AnimatePresence>{show && <motion.div className="break-end" role="status" initial={{ opacity: 0, y: 20, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}><Pluska size={118} act={happy ? "klaszcze" : "macha"} /><div><h2>{title}</h2><div className="set-actions"><button type="button" className="primary" onClick={again}><RotateCcw size={17} /> Jeszcze raz</button><a className="secondary" href="#rozmowa">Wracam do Luny</a></div></div></motion.div>}</AnimatePresence>
);
