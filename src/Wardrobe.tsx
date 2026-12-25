// Garderoba: rzeczy dla Pluski i ubrania postaci 3D, odblokowywane nauką, celami i porami roku.
import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Check, Droplets, Lock, Mail, Target, Users } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { LOOK, type Look } from "../shared/look.ts";
import { dropsWord, isOpen, itemsOf, needText, OUTFITS, outfitNeed, seasonOf, SLOTS, WEAR, type FullWear, type Need, type Progress, type Slot } from "../shared/wardrobe.ts";
import type { ActId } from "./acts.ts";
import { api, message, today } from "./api.ts";
import { BackToMore } from "./More.tsx";
import { Pluska } from "./Pluska.tsx";
import { FaceItem, HatItem, NeckItem } from "./props.tsx";
import { SeasonFx } from "./Scene.tsx";
import { Page, useToast } from "./ui.tsx";

const HI: Record<string, string> = { zima: "Zima za oknem. Ciepła czapka czeka w szafie.", wiosna: "Wiosna! Wianek czeka w szafie.", lato: "Lato. Kapelusz od słońca już gotowy.", jesien: "Jesień. Uwiłam koronę z liści." };
const VIEW = { hat: "28 -22 144 104", face: "36 52 128 60", neck: "40 112 120 84" } as const;
/** Ile brakuje do nagrody, od 0 do 1. */
const part = (need: Need, p: Progress) => (need.season ? 0 : need.drops ? p.drops / need.drops : need.goals ? p.goals / need.goals : 0);
/** Miniaturka ubrania z jego wzorem. */
const STAR = "M0.0 -6.2L1.5 -2.1L5.9 -1.9L2.5 0.8L3.6 5.0L0.0 2.6L-3.6 5.0L-2.5 0.8L-5.9 -1.9L-1.5 -2.1Z";
function Cloth({ id }: { id: string }) {
  const long = id !== "stripes", clip = `cloth-${id}`;
  return (
    <svg className="cloth" data-cloth={id} viewBox="0 0 100 92" width="78" height="72" aria-hidden="true">
      <clipPath id={clip}><path d={long ? "M36 10Q50 20 64 10L80 17Q86 20 88 28L95 68Q88 73 80 71L74 42V84Q50 89 26 84V42L20 71Q12 73 5 68L12 28Q14 20 20 17Z" : "M36 10Q50 20 64 10L82 18 95 38 80 47 74 41V84Q50 89 26 84V41L20 47 5 38 18 18Z"} /></clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect width="100" height="92" fill="currentColor" />
        {id === "stripes" && [22, 36, 50, 64, 78].map((y) => <rect key={y} y={y} width="100" height="6.5" fill="#fff" opacity=".88" />)}
        {id === "checks" && [8, 28, 48, 68, 88].map((v) => <g key={v} fill="#fff" opacity=".3"><rect y={v} width="100" height="8" /><rect x={v - 2} width="8" height="92" /></g>)}
        {id === "sweater" && <><path d="M0 38l8 8 8-8 8 8 8-8 8 8 8-8 8 8 8-8 8 8 8-8 8 8 8-8 8 8" fill="none" stroke="#fff" strokeWidth="4" /><path d="M0 56l8 8 8-8 8 8 8-8 8 8 8-8 8 8 8-8 8 8 8-8 8 8 8-8 8 8" fill="none" stroke="#ffd1c4" strokeWidth="4" /><rect y="77" width="100" height="15" fill="#0003" /></>}
        {id === "stars" && [[38, 34], [60, 30], [50, 50], [34, 66], [64, 66], [14, 40], [86, 44]].map(([x, y]) => <path key={x} d={STAR} transform={`translate(${x} ${y})`} fill="#ffe08a" />)}
        {id === "wave" && [34, 50, 66].map((y, i) => <path key={y} d={`M-4 ${y}q9-9 18 0t18 0 18 0 18 0 18 0 18 0V92H-4Z`} fill="#fff" opacity={0.2 + i * 0.07} />)}
        {id === "varsity" && <><path d="M0 0H26V92H0ZM74 0H100V92H74Z" fill="#fff" opacity=".9" /><rect y="78" width="100" height="12" fill="#fff" opacity=".9" /><path d="M50 16V80" stroke="#fff" strokeWidth="2.5" />{[30, 44, 58, 71].map((y) => <circle key={y} cx="50" cy={y} r="2.6" fill="#fff" />)}</>}
        <path d="M34 8Q50 25 66 8" fill="none" stroke="#0003" strokeWidth="5" />
      </g>
    </svg>
  );
}
const CHEER: ActId[] = ["obrot", "klaszcze", "podskakuje", "okulary"];

export function WardrobePage({ me, setMe }: { me: Me; setMe: (m: Me) => void }) {
  const toast = useToast(), season = seasonOf(today());
  const [p, setP] = useState<Progress>(), [tab, setTab] = useState<Slot | "outfit">("hat"), [act, setAct] = useState<ActId | null>(null);
  useEffect(() => { api<Progress>("GET", "/wardrobe").then(setP, (e) => toast(message(e))); }, [toast]);
  useEffect(() => { if (!act) return; const t = setTimeout(() => setAct(null), 2600); return () => clearTimeout(t); }, [act]);
  const put = async (slot: Slot, id: string) => {
    const wear = { ...me.wear, [slot]: id } as FullWear;
    setMe({ ...me, wear }); setAct(CHEER[Math.floor(Math.random() * CHEER.length)]);
    try { setMe(await api<Me>("PUT", "/wear", wear)); } catch (e) { setMe(me); toast(message(e)); }
  };
  const dress = async (outfit: string) => {
    const look = { ...me.look, outfit } as Look;
    setMe({ ...me, look });
    try { await api("PATCH", "/look", { outfit }); toast("Twoja postać ma nowe ubranie."); } catch (e) { setMe(me); toast(message(e)); }
  };
  const Item = ({ id, label, need, on, pick, children }: { id: string; label: string; need?: Need; on: boolean; pick: () => void; children: React.ReactNode }) => {
    const open = !!p && isOpen(need, p, season);
    return (
      <motion.button key={id} className="ward-item" data-open={open} aria-pressed={on} aria-disabled={!open} whileTap={{ scale: 0.94 }} onClick={() => (open ? pick() : p && need && toast(`${label}: ${needText(need, p).toLowerCase()}.`))}>
        {children}<b>{label}</b>
        {on ? <em><Check size={14} strokeWidth={3} /></em> : !open && <em className="shut"><Lock size={13} /></em>}
        {!open && p && need && <><small>{needText(need, p)}</small>{!need.season && !need.letters && !need.team && <span className="mini-bar" aria-hidden="true"><i style={{ width: `${Math.max(4, part(need, p) * 100)}%` }} /></span>}</>}
      </motion.button>
    );
  };
  return (
    <Page className="wardrobe">
      <BackToMore />
      <h1>Garderoba</h1>
      <div className="ward-grid">
        <section className="ward-stage" data-season={season}>
          <SeasonFx season={season} />
          <Pluska size={250} act={act ?? undefined} />
          <p>{HI[season]}</p>
          {p && <ul className="ward-score"><li><Droplets size={16} /> {p.drops} {dropsWord(p.drops)}</li><li><Target size={16} /> {p.goals} {p.goals === 1 ? "dzień" : "dni"} z celem</li>{!!p.letters && <li><Mail size={16} /> Listy: {p.letters}</li>}{!!p.team && <li><Users size={16} /> Drużyna</li>}</ul>}
        </section>
        <section className="ward-shelf">
          <div className="look-tabs" role="tablist" aria-label="Szafa">
            {(["hat", "face", "neck", "color"] as Slot[]).filter((s) => SLOTS.includes(s)).map((s) => <button key={s} role="tab" aria-selected={tab === s} onClick={(e) => { setTab(s); e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }); }}>{WEAR[s].label}</button>)}
            <button role="tab" aria-selected={tab === "outfit"} onClick={(e) => { setTab("outfit"); e.currentTarget.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" }); }}>Twoja postać</button>
          </div>
          <motion.div key={tab} className="ward-items" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            {tab === "outfit" ? Object.keys(OUTFITS).map((id) => (
              <Item key={id} id={id} label={LOOK.outfit.options[id as keyof typeof LOOK.outfit.options].label} need={outfitNeed(id)} on={me.look.outfit === id} pick={() => void dress(id)}><Cloth id={id} /></Item>
            )) : itemsOf(tab).map(([id, it]) => (
              <Item key={id} id={id} label={it.label} need={it.need} on={me.wear[tab] === id} pick={() => void put(tab, id)}>
                {tab === "color" ? <span className="pluska skin-dot" data-color={id} /> : id === "brak" ? <span className="none-dot" /> : (
                  <svg viewBox={id === "kosmos" ? "0 -18 200 174" : VIEW[tab]} width="92" height="66" aria-hidden="true">{tab === "hat" ? <HatItem id={id as FullWear["hat"]} /> : tab === "face" ? <FaceItem id={id as FullWear["face"]} /> : id === "peleryna" ? <path d="M64 124C50 144 48 168 44 188C70 180 130 180 156 188C152 168 150 144 136 124Z" fill="#d8473b" /> : <NeckItem id={id as FullWear["neck"]} />}</svg>)}
              </Item>
            ))}
          </motion.div>
          <p className="muted">{tab === "outfit" ? <>Kolor ubrania i resztę wyglądu zmienisz w <a href="#informacje">Informacjach</a>.</> : <>Krople zbierasz w <a href="#nauka">Nauce</a>, a dni z celem w <a href="#cele">Celach</a>. Zdobyte rzeczy zostają na zawsze, sezonowe wracają co roku.</>}</p>
        </section>
      </div>
    </Page>
  );
}
