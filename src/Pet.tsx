// Aksolotl w Informacjach: scena, głaskanie palcem lub myszką, karmienie, zabawy, więź i wybór odmiany kafelkami.
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Bath, Check, Feather, Hand, HandHeart, Heart, Moon, Music, PartyPopper, Pencil, Shirt, Sparkles, Utensils, Volleyball } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { BODY_SLOTS, bondOf, BOND_DAILY, BREEDS, heartsWord, itemsOf, KINDS, NAKED, PET_NAME_MAX, WEAR, type FullWear, type Kind } from "../shared/wardrobe.ts";
import { ACTS, type ActId } from "./acts.ts";
import { api, message, today } from "./api.ts";
import { feel } from "./feel.ts";
import { Pluska } from "./Pluska.tsx";
import { FOODS } from "./props.tsx";
import { DARK_SCENES, Scenery } from "./Scenery.tsx";
import { HEART, irisOf } from "./skin.tsx";
import { useToast } from "./ui.tsx";
import "./pet.css";

// ---------- głaskanie ----------
type Spark = { id: number; x: number; y: number; turn: number; tone: number };
let sparkId = 0;
/** Co tyle pikseli ruchu wyskakuje serduszko, a co tyle liczy się jedna pieszczota. */
const EVERY = 46, LOVE = 240;
/** Rozpoznaje głaskanie: ruch palca albo myszki po aksolotlu. Zwykłe dotknięcie dalej działa jak kliknięcie. */
export function useStroke(onLove: () => void) {
  const [sparks, setSparks] = useState<Spark[]>([]), [stroking, setStroking] = useState(false);
  const last = useRef<{ x: number; y: number } | null>(null), way = useRef(0), sum = useRef(0), moved = useRef(0), stop = useRef(0), love = useRef(onLove);
  love.current = onLove;
  useEffect(() => () => clearTimeout(stop.current), []);
  const burst = useCallback((x: number, y: number, n = 1) => {
    const fresh = Array.from({ length: n }, () => ({ id: ++sparkId, x: x + (n > 1 ? (Math.random() - 0.5) * 120 : 0), y: y + (n > 1 ? (Math.random() - 0.5) * 60 : 0), turn: Math.random() * 40 - 20, tone: sparkId % 3 }));
    setSparks((s) => [...s.slice(-14), ...fresh]);
    setTimeout(() => setSparks((s) => s.filter((k) => !fresh.includes(k))), 1200);
  }, []);
  const move = (e: PointerEvent<HTMLElement>) => {
    const p = { x: e.clientX, y: e.clientY }, was = last.current;
    last.current = p;
    if (!was) return;
    const step = Math.min(60, Math.hypot(p.x - was.x, p.y - was.y));
    way.current += step; sum.current += step; moved.current += step;
    if (moved.current < 26) return;
    setStroking(true); clearTimeout(stop.current); stop.current = window.setTimeout(() => { setStroking(false); moved.current = 0; }, 650);
    if (way.current > EVERY) { way.current = 0; const box = e.currentTarget.getBoundingClientRect(); burst(p.x - box.left, p.y - box.top); feel.purr(); }
    if (sum.current > LOVE) { sum.current = 0; love.current(); }
  };
  const on = { onPointerDown: () => { moved.current = 0; }, onPointerMove: move, onPointerLeave: () => { last.current = null; } };
  /** Po głaskaniu puszczenie palca nie liczy się jako kliknięcie. */
  const wasStroke = () => moved.current > 26;
  return { sparks, stroking, burst, on, wasStroke };
}
export const Sparks = ({ list }: { list: Spark[] }) => (
  <span className="sparks" aria-hidden="true"><AnimatePresence>{list.map((s) => (
    <motion.svg key={s.id} data-tone={s.tone} viewBox="-14 -18 28 26" style={{ left: s.x, top: s.y }} initial={{ scale: 0, y: 0, rotate: s.turn, opacity: 0 }} animate={{ scale: [0, 1.15, 1], y: -70, opacity: [0, 1, 0] }} transition={{ duration: 1.1, ease: "easeOut" }}><path d={HEART} /></motion.svg>))}</AnimatePresence></span>
);

/** Serduszka dolicza serwer. Gdy dzienny limit jest pełny, przestajemy o nie prosić, a głaskać można dalej. */
let fullOn = "", asking = false;
export async function sendHeart(got?: (bond: number, today: number) => void) {
  const day = today();
  if (asking || fullOn === day) return;
  asking = true;
  try {
    const r = await api<{ bond: number; today: number; gained: boolean }>("POST", "/pet/heart");
    if (r.today >= BOND_DAILY) fullOn = day;
    if (r.gained) got?.(r.bond, r.today);
  } catch { /* serduszko dojdzie następnym razem */ }
  setTimeout(() => { asking = false; }, 900);
}

// ---------- scena ----------
type Doing = { act: ActId; prop?: string; key: number } | null;
type StageProps = { wear: FullWear; size?: number; doing?: Doing; onLove?: () => void; onTap?: () => void; say?: string; className?: string; children?: ReactNode };
export function PetStage({ wear, size = 250, doing, onLove = () => {}, onTap, say, className = "", children }: StageProps) {
  const s = useStroke(onLove);
  useEffect(() => { if (doing && doing.act !== "szlafmyca") s.burst(size / 2, size * 0.35, 4); }, [doing?.key]);
  return (
    <div className={`pet-stage ${className}`} data-dark={DARK_SCENES.includes(wear.scene)}>
      <Scenery id={wear.scene} />
      <AnimatePresence>{say && <motion.p key={say} className="pet-say" role="status" initial={{ opacity: 0, scale: 0.7, y: 14 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.8 }} transition={{ type: "spring", stiffness: 300, damping: 20 }}>{say}</motion.p>}</AnimatePresence>
      <button type="button" className="pet-touch" aria-label="Pogłaszcz aksolotla" {...s.on} onClick={() => { if (!s.wasStroke()) { s.burst(size / 2, size * 0.4, 2); onTap?.(); } }}>
        <Pluska size={size} wear={wear} act={s.stroking ? "glaskany" : doing?.act} prop={s.stroking ? undefined : doing?.prop} />
        <Sparks list={s.sparks} />
      </button>
      {children}
    </div>
  );
}

// ---------- opieka ----------
const LINES: Partial<Record<ActId, string[]>> = {
  glaskany: ["Mrrr… jeszcze za uchem.", "Tak dobrze!", "Nie przestawaj."], laskotki: ["Hihi, przestań!", "Łaskocze!", "Ha, ha, ha!"], tuli: ["Najlepszy uścisk.", "Ciepło mi.", "Dobrze, że jesteś."],
  piatka: ["Piątka!", "Jest moc!", "Drużyna!"], kapiel: ["Bul, bul, bul.", "Pachnę bąbelkami!", "Jeszcze plecy!"], pilka: ["Patrz na to!", "Raz, dwa, trzy!", "Łap!"], taniec: ["To moja piosenka!", "Zatańcz ze mną!", "Hop, hop!"],
  zajada: ["Pycha!", "Mniam, dokładka?", "Kocham jeść."], szlafmyca: ["Dobranoc…", "Śni mi się laguna.", "Chrrr…"], calus: ["Dla Ciebie!", "Cmok!", "To za wszystko."],
};
const CARE: { act: ActId; label: string; icon: typeof Hand; tone: number }[] = [
  { act: "glaskany", label: "Pogłaszcz", icon: Hand, tone: 0 }, { act: "zajada", label: "Nakarm", icon: Utensils, tone: 1 }, { act: "laskotki", label: "Połaskocz", icon: Feather, tone: 2 },
  { act: "tuli", label: "Przytul", icon: HandHeart, tone: 3 }, { act: "piatka", label: "Piątka", icon: PartyPopper, tone: 4 }, { act: "kapiel", label: "Wykąp", icon: Bath, tone: 5 },
  { act: "pilka", label: "Piłka", icon: Volleyball, tone: 1 }, { act: "taniec", label: "Zatańcz", icon: Music, tone: 2 }, { act: "szlafmyca", label: "Uśpij", icon: Moon, tone: 5 },
];
/** Prowadzi zabawę: co aksolotl robi, co mówi i kiedy kończy. */
export function useCare(onLove: () => void) {
  const [doing, setDoing] = useState<Doing>(null), [say, setSay] = useState(""), n = useRef(0);
  useEffect(() => { if (!doing) return; const t = setTimeout(() => { setDoing(null); setSay(""); }, ACTS[doing.act].secs * 1000); return () => clearTimeout(t); }, [doing]);
  const play = (act: ActId, prop?: string) => {
    const lines = LINES[act] ?? [];
    setDoing({ act, prop, key: ++n.current }); setSay(lines[n.current % lines.length] ?? "");
    if (act === "zajada") feel.munch(); else if (act === "laskotki") feel.giggle(); else if (act === "glaskany" || act === "tuli") feel.purr(); else feel.pop(n.current);
    onLove();
  };
  return { doing, say, play };
}
function CareTiles({ play }: { play: (act: ActId, prop?: string) => void }) {
  const [menu, setMenu] = useState(false);
  return (
    <div className="care">
      <div className="care-tiles">{CARE.map((c) => (
        <motion.button key={c.act} data-tone={c.tone} whileTap={{ scale: 0.9 }} whileHover={{ y: -3 }} aria-expanded={c.act === "zajada" ? menu : undefined} onClick={() => (c.act === "zajada" ? (feel.tap(), setMenu(!menu)) : play(c.act))}><c.icon size={24} /><span>{c.label}</span></motion.button>))}</div>
      <AnimatePresence initial={false}>{menu && (
        <motion.div className="menu-wrap" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}>
          <div className="foods" role="group" aria-label="Przysmaki">{Object.entries(FOODS).map(([id, f]) => <motion.button key={id} whileTap={{ scale: 0.86 }} aria-label={f.label} title={f.label} onClick={() => play("zajada", `jedzenie-${id}`)}><svg viewBox="-24 -24 48 48" width="46" height="46" aria-hidden="true">{f.art}</svg></motion.button>)}</div>
        </motion.div>)}</AnimatePresence>
    </div>
  );
}

// ---------- karta w Informacjach ----------
export function PetCard({ me, setMe, styling, onStyle }: { me: Me; setMe: (m: Me) => void; styling: boolean; onStyle: (on: boolean) => void }) {
  const live = useRef(me), [now, setNow] = useState(0);
  live.current = me;
  const love = () => void sendHeart((bond, n) => { setNow(n); setMe({ ...live.current, pet: { ...live.current.pet, bond } }); });
  const { doing, say, play } = useCare(love), b = bondOf(me.pet.bond);
  return (
    <aside className="pet-card">
      <PetStage wear={me.wear} doing={doing} say={say} onLove={love} onTap={() => play("laskotki")}><small className="pet-tip">Przesuń po mnie palcem lub myszką</small></PetStage>
      <PetName me={me} setMe={setMe} />
      <div className="bond" aria-label={`Więź: ${b.title}, ${me.pet.bond} ${heartsWord(me.pet.bond)}`}>
        <Heart size={22} fill="currentColor" /><div><b>{b.title}</b><span className="bond-bar"><motion.i initial={false} animate={{ width: `${Math.max(3, b.part * 100)}%` }} transition={{ type: "spring", stiffness: 120, damping: 18 }} /></span></div><em>{me.pet.bond}</em>
      </div>
      {now >= BOND_DAILY && <p className="muted pet-note">Dzisiejsze serduszka już zebrane. Głaskać możesz dalej.</p>}
      <CareTiles play={play} />
      <div className="pet-go"><button className="primary" aria-pressed={styling} onClick={() => onStyle(!styling)}>{styling ? <><Check size={18} /> Gotowe</> : <><Sparkles size={18} /> Wybierz z {KINDS.length} aksolotli</>}</button><a className="secondary" href="#garderoba"><Shirt size={18} /> Garderoba</a></div>
    </aside>
  );
}
function PetName({ me, setMe }: { me: Me; setMe: (m: Me) => void }) {
  const toast = useToast(), [edit, setEdit] = useState<string | null>(null);
  const save = async () => { try { setMe(await api<Me>("PUT", "/pet", { name: edit })); setEdit(null); feel.done(); } catch (e) { toast(message(e)); } };
  return edit === null ? <h2 className="pet-name">{me.pet.name}<button className="icon" aria-label="Zmień imię" onClick={() => setEdit(me.pet.name)}><Pencil size={16} /></button></h2> : (
    <form className="pet-rename" onSubmit={(e) => { e.preventDefault(); void save(); }}><input autoFocus aria-label="Imię aksolotla" value={edit} maxLength={PET_NAME_MAX} onChange={(e) => setEdit(e.target.value)} onKeyDown={(e) => e.key === "Escape" && setEdit(null)} /><button className="primary small" disabled={!edit.trim()}>Zapisz</button></form>
  );
}

// ---------- wybór odmiany ----------
export function BreedTiles({ value, onPick }: { value: Kind; onPick: (k: Kind) => void }) {
  return (
    <div className="breeds" role="radiogroup" aria-label="Odmiana aksolotla">{KINDS.map((k, i) => (
      <motion.button key={k} type="button" role="radio" aria-checked={value === k} className="breed" data-kind={k} initial={{ opacity: 0, y: 24, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: "spring", stiffness: 220, damping: 18, delay: i * 0.03 }} whileHover={{ y: -4 }} whileTap={{ scale: 0.94 }} onClick={() => { feel.pop(i); onPick(k); }}>
        <Pluska size={104} wear={{ ...NAKED, color: k }} act={value === k ? "macha" : "plywa"} still={value !== k} /><b>{WEAR.color.items[k].label}</b><small>{BREEDS[k].text}</small>{value === k && <em><Check size={15} strokeWidth={3} /></em>}
      </motion.button>))}</div>
  );
}
const BODY_TITLE = { pattern: "Wzór", gills: "Skrzela", eyes: "Oczy" } as const;
export function Studio({ me, setMe }: { me: Me; setMe: (m: Me) => void }) {
  const toast = useToast(), [tab, setTab] = useState<"color" | (typeof BODY_SLOTS)[number]>("color");
  const put = async (change: Partial<FullWear>) => {
    const wear = { ...me.wear, ...change };
    setMe({ ...me, wear });
    try { setMe(await api<Me>("PUT", "/wear", wear)); } catch (e) { setMe(me); toast(message(e)); }
  };
  return (
    <section className="studio">
      <header><h1>Wybierz aksolotla</h1><p className="muted">Każda odmiana ma własne kolory, wzór, skrzela i oczy. Możesz je też dowolnie wymieszać.</p></header>
      <div className="studio-tabs" role="tablist" aria-label="Co zmienić">{(["color", ...BODY_SLOTS] as const).map((t) => <button key={t} role="tab" aria-selected={tab === t} onClick={() => { feel.tap(); setTab(t); }}>{tab === t && <motion.i layoutId="studio-tab" transition={{ type: "spring", stiffness: 320, damping: 28 }} />}<span>{t === "color" ? "Odmiana" : BODY_TITLE[t]}</span></button>)}</div>
      {tab === "color" ? <BreedTiles value={me.wear.color} onPick={(k) => void put({ color: k, pattern: "wlasny", gills: "wlasne", eyes: "wlasne" })} /> : (
        <motion.div key={tab} className="breeds parts" role="radiogroup" aria-label={BODY_TITLE[tab]} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>{itemsOf(tab).map(([id, it], i) => (
          <motion.button key={id} type="button" role="radio" aria-checked={me.wear[tab] === id} className="breed" whileHover={{ y: -4 }} whileTap={{ scale: 0.94 }} onClick={() => { feel.pop(i); void put({ [tab]: id }); }}>
            {tab === "eyes" ? <EyePair id={id as FullWear["eyes"]} kind={me.wear.color} /> : <Pluska size={92} wear={{ ...NAKED, color: me.wear.color, pattern: me.wear.pattern, gills: me.wear.gills, eyes: me.wear.eyes, [tab]: id }} act="plywa" still />}<b>{it.label}</b>{me.wear[tab] === id && <em><Check size={15} strokeWidth={3} /></em>}
          </motion.button>))}</motion.div>
      )}
    </section>
  );
}
function EyePair({ id, kind }: { id: FullWear["eyes"]; kind: Kind }) {
  const eyes = id === "wlasne" ? BREEDS[kind].eyes : id;
  return <svg className="pluska" data-color={kind} viewBox="0 0 120 60" width="100" height="56" aria-hidden="true"><rect width="120" height="60" rx="30" fill="var(--head)" />{[34, 86].map((x, i) => { const iris = irisOf(eyes, i === 0); return <g key={x}><circle cx={x} cy="30" r="17" fill="var(--eye)" stroke="var(--eye-ring, none)" strokeWidth="3" />{iris && <><circle cx={x} cy="30" r="14.3" fill={iris} /><circle cx={x} cy="30" r="8.5" fill="var(--eye)" /></>}<circle cx={x + 5} cy="24" r="5.6" fill="#fff" /><circle cx={x - 5} cy="37" r="2.6" fill="#fff" opacity=".8" /></g>; })}</svg>;
}
