// Impreza na jednym telefonie: gracze, talie i tury. Prowadzi aksolotl, a imiona zostają na tym urządzeniu.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Check, Drama, Eye, Hand, HelpCircle, MessageCircleQuestion, PartyPopper, Plus, Scale, Sparkles, Theater, Timer, Trophy, UserRoundSearch, X, Zap } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { CHARADES_SECS, deal, DECK_IDS, DECKS, NAME_MAX, PLAYERS, podium, ROUNDS, THEME_MAX, type Card, type DeckId } from "../shared/party.ts";
import { KINDS, NAKED, type Kind } from "../shared/wardrobe.ts";
import type { ActId } from "./acts.ts";
import { api, message } from "./api.ts";
import { sure } from "./Ask.tsx";
import { feel } from "./feel.ts";
import { Hero } from "./Hero.tsx";
import { BackToMore } from "./More.tsx";
import { Pluska } from "./Pluska.tsx";
import { soundPop } from "./sound.ts";
import { Gen, Page, useToast } from "./ui.tsx";

type Player = { id: number; name: string; kind: Kind; score: number };
const ICON: Record<DeckId, typeof Hand> = { who: UserRoundSearch, rather: Scale, talk: MessageCircleQuestion, dare: Zap, charades: Theater, never: Hand, bluff: Drama };
const KEY = "luna-impreza";
const points = (n: number) => `${n} ${n === 1 ? "punkt" : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? "punkty" : "punktów"}`;
const remembered = (): Player[] => { try { const names = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown; if (Array.isArray(names)) return names.filter((n): n is string => typeof n === "string").slice(0, PLAYERS.max).map((name, id) => ({ id, name: name.slice(0, NAME_MAX), kind: KINDS[id % KINDS.length], score: 0 })); } catch { /* pusty zapis */ } return []; };
export const forgetParty = () => localStorage.removeItem(KEY);

export function PartyPage({ me }: { me: Me }) {
  const toast = useToast();
  const [players, setPlayers] = useState<Player[]>(remembered), [name, setName] = useState(""), [decks, setDecks] = useState<DeckId[]>(["who", "talk", "dare", "charades"]), [rounds, setRounds] = useState<number>(20), [theme, setTheme] = useState(""), [own, setOwn] = useState<Card[]>([]), [busy, setBusy] = useState(false);
  const [game, setGame] = useState<Card[] | null>(null), [at, setAt] = useState(0), [over, setOver] = useState(false);
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(players.map((p) => p.name))); }, [players]);
  const add = () => {
    const n = name.trim();
    if (!n) return;
    if (players.some((p) => p.name.toLocaleLowerCase("pl") === n.toLocaleLowerCase("pl"))) { toast("To imię już jest na liście. Dopisz pierwszą literę nazwiska."); return; }
    const used = new Set(players.map((p) => p.kind));
    feel.pop(players.length); setPlayers([...players, { id: Math.max(-1, ...players.map((p) => p.id)) + 1, name: n, kind: KINDS.find((k) => !used.has(k)) ?? "rozowa", score: 0 }]); setName("");
  };
  const flip = (d: DeckId) => { feel.tap(); setDecks((l) => (l.includes(d) ? l.filter((x) => x !== d) : [...l, d])); };
  const make = async () => { setBusy(true); try { const c = await api<Card[]>("POST", "/party/cards", { theme }); setOwn(c); setDecks((l) => [...new Set([...l, ...c.map((x) => x.deck)])]); feel.done(); toast(`Dołożyłam ${c.length} kart na Wasz temat.`); } catch (e) { toast(message(e)); } setBusy(false); };
  const start = () => { feel.done(); setPlayers((l) => l.map((p) => ({ ...p, score: 0 }))); setGame(deal(decks, rounds, me.minor, own)); setAt(0); setOver(false); };
  const next = (won: Record<number, number>) => {
    setPlayers((l) => l.map((p) => ({ ...p, score: p.score + (won[p.id] ?? 0) })));
    if (Object.values(won).some(Boolean)) feel.tick(); else feel.tap();
    if (at + 1 >= game!.length) { setOver(true); feel.done(); } else setAt(at + 1);
  };
  const quit = async () => { if (await sure({ title: "Zakończyć grę?", text: "Pokażę podium z punktami, które już macie.", yes: "Zakończ", no: "Gramy dalej", icon: <Trophy size={34} /> })) { setOver(true); feel.done(); } };

  if (game && over) return <Podium players={players} again={start} back={() => setGame(null)} />;
  if (game) return <Turn key={at} card={game[at]} at={at} all={game.length} players={players} who={players[at % players.length]} next={next} quit={() => void quit()} />;
  const few = players.length < PLAYERS.min;
  return (
    <Page className="party place">
      <BackToMore />
      <Hero pic="impreza" title="Impreza" text="Jeden telefon, cała paczka. Podawajcie go sobie, a ja poprowadzę grę." />
      <section><h2>Kto gra?</h2>
        <ul className="crew"><AnimatePresence initial={false}>{players.map((p) => <motion.li key={p.id} layout initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}><Pluska size={72} wear={{ ...NAKED, color: p.kind }} act="plywa" still /><b>{p.name}</b><button aria-label={`Usuń: ${p.name}`} onClick={() => setPlayers(players.filter((x) => x.id !== p.id))}><X size={14} /></button></motion.li>)}</AnimatePresence></ul>
        {players.length < PLAYERS.max && <form className="crew-add" onSubmit={(e) => { e.preventDefault(); add(); }}><input aria-label="Imię gracza" value={name} maxLength={NAME_MAX} placeholder="Imię albo ksywka" enterKeyHint="done" onChange={(e) => setName(e.target.value)} /><button className="primary" disabled={!name.trim()}><Plus size={19} /> Dodaj</button></form>}
      </section>
      <section><h2>W co gracie?</h2>
        <div className="decks">{DECK_IDS.map((d, i) => { const Icon = ICON[d], on = decks.includes(d); return <motion.button key={d} data-deck={d} aria-pressed={on} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 220, damping: 18, delay: i * 0.04 }} whileTap={{ scale: 0.94 }} whileHover={{ y: -4 }} onClick={() => flip(d)}><Icon size={34} strokeWidth={2.2} /><b>{DECKS[d].label}</b><small>{DECKS[d].text}</small>{on && <em><Check size={16} strokeWidth={3} /></em>}</motion.button>; })}</div>
      </section>
      <section className="own-cards"><Pluska size={110} act={busy ? "mysli" : "rysuje"} /><form onSubmit={(e) => { e.preventDefault(); void make(); }}><h2>Karty na Wasz temat</h2><p>Podaj temat, a Luna dopisze nowe karty.</p><div><input aria-label="Temat kart" value={theme} maxLength={THEME_MAX} placeholder="np. obóz żeglarski" onChange={(e) => setTheme(e.target.value)} /><button className="secondary" disabled={busy || theme.trim().length < 2}>{busy ? <Gen /> : <Sparkles size={18} />} {busy ? "Wymyślam…" : own.length ? "Inne karty" : "Wymyśl"}</button></div></form></section>
      <section><h2>Ile kart?</h2><div className="whens" role="radiogroup" aria-label="Liczba kart">{ROUNDS.map((n, i) => <button key={n} role="radio" aria-checked={rounds === n} onClick={() => { feel.tap(); setRounds(n); }}><b>{n}</b><small>{["Szybka gra", "W sam raz", "Długi wieczór"][i]}</small></button>)}</div></section>
      <div className="party-go"><motion.button className="primary big" whileTap={{ scale: 0.96 }} disabled={few || !decks.length} onClick={start}><PartyPopper size={22} /> Zaczynamy</motion.button>{(few || !decks.length) && <small>{few ? "Dodaj co najmniej dwie osoby." : "Zaznacz choć jedną talię."}</small>}</div>
    </Page>
  );
}

const HOST: Record<DeckId, ActId[]> = { who: ["lupa", "zdziwienie"], rather: ["mysli", "kiwa"], talk: ["slucha", "ucho"], dare: ["podskakuje", "klaszcze"], charades: ["taniec", "gestykuluje"], never: ["macha", "laskotki"], bluff: ["okulary", "mysli"] };
type TurnProps = { card: Card; at: number; all: number; players: Player[]; who: Player; next: (won: Record<number, number>) => void; quit: () => void };
function Turn({ card, at, all, players, who, next, quit }: TurnProps) {
  const [picked, setPicked] = useState<number[]>([]), [show, setShow] = useState(card.deck !== "charades"), [help, setHelp] = useState(false), Icon = ICON[card.deck], d = card.deck;
  const flip = (id: number) => { feel.tap(); setPicked((l) => (l.includes(id) ? l.filter((x) => x !== id) : d === "charades" ? [id] : [...l, id])); };
  const each = (ids: number[], n = 1) => Object.fromEntries(ids.map((id) => [id, n]));
  const pick = d === "who" || d === "never" || (d === "charades" && show);
  return (
    <div className="turn" data-deck={d}>
      <header><button className="icon" aria-label="Zakończ grę" onClick={quit}><X size={24} /></button><span className="turn-bar" role="progressbar" aria-label="Karty" aria-valuemin={0} aria-valuemax={all} aria-valuenow={at + 1}><i style={{ width: `${((at + 1) / all) * 100}%` }} /></span><small>{at + 1} z {all}</small></header>
      <main>
        <motion.div className="turn-who" initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }}><Pluska size={78} wear={{ ...NAKED, color: who.kind }} act={HOST[d][at % 2]} /><span><small>Teraz</small><b>{who.name}</b></span></motion.div>
        <motion.article className="turn-card" initial={{ rotateY: 90, y: 60, opacity: 0 }} animate={{ rotateY: 0, y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 120, damping: 15 }}>
          <span className="turn-deck"><Icon size={22} /> {DECKS[d].label}</span>
          {!show ? <button className="turn-hidden" onClick={() => { feel.open(); setShow(true); }}><Eye size={44} /><b>Pokaż hasło</b><small>Reszta nie podgląda. Czas ruszy od razu.</small></button>
            : card.other ? <div className="turn-two"><p>{card.text}</p><em>albo</em><p>{card.other}</p></div> : <p className="turn-text">{card.text}</p>}
          {d === "charades" && show && <Clock />}
          <button className="turn-how" aria-expanded={help} onClick={() => setHelp(!help)}><HelpCircle size={18} /> Jak grać</button>{help && <p className="turn-help">{DECKS[d].how}</p>}
        </motion.article>
        {pick && <div className="turn-pick"><p>{d === "who" ? "Na kogo padło?" : d === "never" ? "Kto podnosi rękę?" : "Kto odgaduje?"}</p><div>{players.filter((p) => d !== "charades" || p.id !== who.id).map((p) => <motion.button key={p.id} aria-pressed={picked.includes(p.id)} whileTap={{ scale: 0.92 }} onClick={() => flip(p.id)}><Pluska size={52} wear={{ ...NAKED, color: p.kind }} act="plywa" still /><b>{p.name}</b></motion.button>)}</div></div>}
      </main>
      <footer>
        {d === "who" || d === "never" ? <button className="primary big" onClick={() => next(each(picked))}>Dalej <ArrowRight size={20} /></button>
          : d === "charades" ? show && <><button className="secondary" onClick={() => next({})}>Nikt nie wie</button><button className="primary big" disabled={!picked.length} onClick={() => next({ ...each(picked), [who.id]: 1 })}><Check size={20} /> Odgadnięte</button></>
          : <><button className="secondary" onClick={() => next({})}>{d === "rather" ? "Pudło" : d === "bluff" ? "Grupa odgaduje" : "Odpuszczam"}</button><button className="primary big" onClick={() => next(each([who.id], d === "dare" ? 2 : 1))}><Check size={20} /> {d === "rather" ? "Trafione" : d === "bluff" ? "Grupa daje się nabrać" : d === "dare" ? "Zrobione, 2 punkty" : "Jest odpowiedź"}</button></>}
      </footer>
    </div>
  );
}
function Clock() {
  const [left, setLeft] = useState(CHARADES_SECS), end = useRef(Date.now() + CHARADES_SECS * 1000);
  useEffect(() => { const t = setInterval(() => { const n = Math.max(0, Math.ceil((end.current - Date.now()) / 1000)); setLeft((was) => { if (n !== was && n <= 5) (n ? feel.tick : () => soundPop(0))(); return n; }); if (!n) clearInterval(t); }, 200); return () => clearInterval(t); }, []);
  return <div className="clock" data-end={left <= 10} role="timer" style={{ "--p": left / CHARADES_SECS } as React.CSSProperties}><Timer size={18} /><b>{left ? left : "Czas!"}</b></div>;
}
function Podium({ players, again, back }: { players: Player[]; again: () => void; back: () => void }) {
  const all = podium(players), top = all.slice(0, 3), order = [top[1], top[0], top[2]].filter(Boolean);
  return (
    <Page className="party place"><div className="podium">
      <div className="confetti" aria-hidden="true">{Array.from({ length: 36 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${-(i % 12) * 0.4}s`, animationDuration: `${3.4 + (i % 5) * 0.5}s`, background: ["#ff8a78", "#ffc65c", "#52bcc0", "#9a7bd6", "#fff"][i % 5] }} />)}</div>
      <h1>{all.filter((p) => p.place === 1).length > 1 ? "Mamy remis!" : `Wygrywa ${all[0].name}!`}</h1>
      <div className="stairs">{order.map((p) => <motion.div key={p.id} data-place={p.place} initial={{ y: 160, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 110, damping: 13, delay: 0.9 - p.place * 0.25 }}><Pluska size={p.place === 1 ? 150 : 110} wear={{ ...NAKED, color: p.kind, ...(p.place === 1 && { hat: "korona" as const }) }} act={p.place === 1 ? "puchar" : "klaszcze"} /><b>{p.name}</b><span><strong>{p.place}</strong><small>{points(p.score)}</small></span></motion.div>)}</div>
      {all.length > 3 && <ol className="rest">{all.slice(3).map((p) => <li key={p.id}><em>{p.place}</em><b>{p.name}</b><small>{points(p.score)}</small></li>)}</ol>}
      <div className="party-go"><button className="primary big" onClick={again}><PartyPopper size={20} /> Jeszcze raz</button><button className="secondary" onClick={back}>Zmień graczy lub talie</button></div>
    </div></Page>
  );
}
