// Garderoba aksolotla: scena z lustrem, kafelki z kategoriami i rzeczy odblokowywane nauką, celami, listami, głaskaniem i porami roku.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { Check, Dices, Droplets, Heart, Lock, Mail, Shirt, Target, Users } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { dropsWord, heartsWord, isOpen, itemsOf, NAKED, needText, seasonOf, SLOTS, WEAR, type FullWear, type Need, type Progress, type Slot } from "../shared/wardrobe.ts";
import type { ActId } from "./acts.ts";
import { api, message, today } from "./api.ts";
import { feel } from "./feel.ts";
import { BackToMore } from "./More.tsx";
import { PetStage, useCare } from "./Pet.tsx";
import { Pluska } from "./Pluska.tsx";
import { FaceItem, HandItem, HatItem, NeckItem } from "./props.tsx";
import { SeasonFx } from "./Scene.tsx";
import { Scenery } from "./Scenery.tsx";
import { Page, useToast, Waiting } from "./ui.tsx";
import "./place.css";

/** Kolejność i krótkie nazwy kafelków. */
const SHELF: [Slot, string, string][] = [["hat", "Czapki", "kwiatek"], ["face", "Okulary i miny", "sloneczne"], ["neck", "Na szyję", "szalik"], ["hand", "Do łapki", "lizak"], ["scene", "Tło", "zachod"], ["color", "Odmiany", "lawendowa"], ["pattern", "Wzory", "serduszka"], ["gills", "Skrzela", "puszyste"], ["eyes", "Oczy", "niebieskie"]];
/** Rysunek sam dopasowuje kadr do rzeczy, bo każda leży w innym miejscu aksolotla i ma inny rozmiar. */
function Framed({ children }: { children: ReactNode }) {
  const g = useRef<SVGGElement>(null), [box, setBox] = useState("0 0 200 200");
  useLayoutEffect(() => { const b = g.current!.getBBox(), pad = 5, w = Math.max(b.width, 44), h = Math.max(b.height, 34); setBox(`${b.x - (w - b.width) / 2 - pad} ${b.y - (h - b.height) / 2 - pad} ${w + 2 * pad} ${h + 2 * pad}`); }, []);
  return <svg className="framed" viewBox={box} width="96" height="76" aria-hidden="true"><g ref={g}>{children}</g></svg>;
}
const counted = (n: Need) => (n.drops ? "drops" : n.goals ? "goals" : n.letters ? "letters" : n.team ? "team" : n.bond ? "bond" : null);
/** Ile brakuje do nagrody, od 0 do 1. */
const part = (need: Need, p: Progress) => { const k = counted(need); return k ? Math.min(1, p[k] / Number(need[k])) : 0; };
const CHEER: ActId[] = ["obrot", "klaszcze", "podskakuje", "okulary"];
const SOURCE = { drops: ["Krople z lekcji", "#nauka", "Do Nauki"], goals: ["Dni odhaczone w Celach", "#cele", "Do Celów"], letters: ["Listy do siebie", "#listy", "Napisz list"], team: ["Nauka ze znajomymi", "#nauka", "Do Nauki"], bond: ["Głaskanie aksolotla", "#informacje", "Do aksolotla"] } as const;

export function Thing({ slot, id, wear }: { slot: Slot; id: string; wear: FullWear }) {
  if (slot === "scene") return <span className="thing-scene"><Scenery id={id as FullWear["scene"]} /></span>;
  if (slot === "color" || slot === "pattern" || slot === "gills" || slot === "eyes") return <Pluska size={82} still act="plywa" wear={{ ...NAKED, color: wear.color, pattern: wear.pattern, gills: wear.gills, eyes: wear.eyes, [slot]: id, ...(slot === "color" && { pattern: "wlasny", gills: "wlasne", eyes: "wlasne" }) } as FullWear} />;
  if (id === "brak") return <span className="none-dot" />;
  return <Framed key={id}>
    {slot === "hat" ? <HatItem id={id as FullWear["hat"]} /> : slot === "face" ? <FaceItem id={id as FullWear["face"]} /> : slot === "hand" ? <HandItem id={id as FullWear["hand"]} />
      : id === "peleryna" ? <path d="M64 124C50 144 48 168 44 188C70 180 130 180 156 188C152 168 150 144 136 124Z" fill="#d8473b" /> : id === "skrzydla" ? <g fill="#fff" stroke="#c5d6ef" strokeWidth="3" strokeLinejoin="round"><path d="M98 146C74 104 26 96 12 118C24 122 26 128 22 134C36 134 38 142 36 148C54 146 58 154 58 160C76 162 90 158 98 146Z" /><path d="M102 146C126 104 174 96 188 118C176 122 174 128 178 134C164 134 162 142 164 148C146 146 142 154 142 160C124 162 110 158 102 146Z" /></g> : <NeckItem id={id as FullWear["neck"]} />}</Framed>;
}

export function WardrobePage({ me, setMe }: { me: Me; setMe: (m: Me) => void }) {
  const toast = useToast(), season = seasonOf(today()), care = useCare(() => {});
  const [p, setP] = useState<Progress>(), [tab, setTab] = useState<Slot>("hat");
  useEffect(() => { api<Progress>("GET", "/wardrobe").then(setP, (e) => toast(message(e))); }, [toast]);
  const put = async (change: Partial<FullWear>) => {
    const wear = { ...me.wear, ...change };
    setMe({ ...me, wear }); feel.pop(); care.play(CHEER[Math.floor(Math.random() * CHEER.length)]);
    try { setMe(await api<Me>("PUT", "/wear", wear)); } catch (e) { setMe(me); toast(message(e)); }
  };
  const open = (need?: Need) => !need || (!!p && isOpen(need, p, season));
  const all = useMemo(() => SLOTS.flatMap((slot) => itemsOf(slot).map(([id, it]) => ({ slot, id, ...it }))), []);
  // Najbliższa nagroda: ta, do której brakuje najmniejszej części.
  const next = p && all.filter((i) => i.need && counted(i.need) && !open(i.need)).sort((a, b) => part(b.need!, p) - part(a.need!, p))[0];
  const from = next?.need && SOURCE[counted(next.need)!];
  const lucky = () => {
    const pick = (slot: Slot, none = 0) => { const list = itemsOf(slot).filter(([id, it]) => id !== "brak" && open(it.need)); return Math.random() < none || !list.length ? "brak" : list[Math.floor(Math.random() * list.length)][0]; };
    void put({ hat: pick("hat", 0.1), face: pick("face", 0.45), neck: pick("neck", 0.3), hand: pick("hand", 0.3), scene: pick("scene") } as Partial<FullWear>);
  };
  const total = all.filter((i) => i.id !== "brak"), mine = total.filter((i) => open(i.need));
  return (
    <Page className="wardrobe">
      <BackToMore />
      <div className="ward">
        <section className="ward-left">
          <PetStage wear={me.wear} size={256} doing={care.doing} onTap={() => care.play("laskotki")} className="ward-mirror"><SeasonFx season={season} /></PetStage>
          <div className="ward-btns"><button className="primary" disabled={!p} onClick={lucky}><Dices size={19} /> Wylosuj strój</button><button className="secondary" onClick={() => void put({ hat: "brak", face: "brak", neck: "brak", hand: "brak" })}><Shirt size={18} /> Zdejmij</button></div>
          {p && next && from && (
            <a className="ward-next" href={from[1]}><span className="ward-next-pic"><Thing slot={next.slot} id={next.id} wear={me.wear} /></span>
              <span><small>Najbliższa nagroda</small><b>{next.label}</b><span className="mini-bar"><i style={{ width: `${Math.max(5, part(next.need!, p) * 100)}%` }} /></span><em>{needText(next.need!, p)}. {from[0]}.</em></span></a>)}
        </section>
        <section className="ward-right">
          <header><h1>Garderoba</h1><p className="muted">{p ? `Masz ${mine.length} z ${total.length} rzeczy. Zdobyte zostają na zawsze, a sezonowe wracają co roku.` : "Otwieram szafę…"}</p>
            {p && <ul className="ward-score"><li data-tone="0"><Droplets size={17} /> {p.drops} {dropsWord(p.drops)}</li><li data-tone="1"><Target size={17} /> {p.goals} {p.goals === 1 ? "dzień" : "dni"} z celem</li><li data-tone="2"><Heart size={17} /> {p.bond} {heartsWord(p.bond)}</li>{!!p.letters && <li data-tone="3"><Mail size={17} /> Listy: {p.letters}</li>}{!!p.team && <li data-tone="4"><Users size={17} /> Drużyna</li>}</ul>}</header>
          <div className="shelf" role="tablist" aria-label="Szafa">{SHELF.map(([slot, label, id], i) => { const list = itemsOf(slot).filter(([x]) => x !== "brak"); return (
            <motion.button key={slot} role="tab" aria-selected={tab === slot} data-tone={i % 5} initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 230, damping: 19, delay: i * 0.03 }} whileTap={{ scale: 0.95 }} onClick={() => { feel.tap(); setTab(slot); }}>
              <Thing slot={slot} id={me.wear[slot] !== "brak" && !["scene", "color", "pattern", "gills", "eyes"].includes(slot) ? me.wear[slot] : id} wear={me.wear} /><b>{label}</b><small>{list.filter(([, it]) => open(it.need)).length} z {list.length}</small></motion.button>); })}</div>
          {!p ? <Waiting rows={2} /> : <motion.div key={tab} className="things" data-slot={tab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>{itemsOf(tab).map(([id, it]) => { const has = open(it.need), on = me.wear[tab] === id; return (
            <motion.button key={id} className="thing" data-open={has} aria-pressed={on} aria-disabled={!has} whileTap={{ scale: 0.94 }} whileHover={{ y: -4 }} onClick={() => { if (!has) { toast(`${it.label}: ${needText(it.need!, p).toLowerCase()}.`); return; } feel.pop(1); void put(tab === "color" ? { color: id, pattern: "wlasny", gills: "wlasne", eyes: "wlasne" } as Partial<FullWear> : { [tab]: id }); }}>
              <Thing slot={tab} id={id} wear={me.wear} /><b>{it.label}</b>
              {on ? <em><Check size={15} strokeWidth={3} /></em> : !has && <em className="shut"><Lock size={13} /></em>}
              {!has && it.need && <><small>{needText(it.need, p)}</small>{counted(it.need) && <span className="mini-bar" aria-hidden="true"><i style={{ width: `${Math.max(4, part(it.need, p) * 100)}%` }} /></span>}</>}
            </motion.button>); })}</motion.div>}
        </section>
      </div>
    </Page>
  );
}
