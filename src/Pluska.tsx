// Aksolotl, który uczy, słucha i pociesza. Domyślnie to Pluska, ale każdy może wybrać swoją odmianę. Rysunek w SVG, a ruchem steruje acts.ts: jedna pętla ustawia pozę,
// więc React nie rysuje niczego od nowa przy każdej klatce.
import { createContext, memo, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { bodyOf, NAKED, type FullWear } from "../shared/wardrobe.ts";
import { ACTS, deck, REST, type Act, type ActId, type Eyes, type Group, type Pose } from "./acts.ts";
import { BackItem, FaceItem, HandItem, HatItem, HEAD_PROPS, NeckItem, PROPS } from "./props.tsx";
import { BODY, Gill, HEAD, irisOf, Pattern } from "./skin.tsx";
import "./pluska.css";

export type PluskaMood = "happy" | "proud" | "sad" | "think" | "sleep";
const GROUP: Record<PluskaMood, Group> = { happy: "idle", proud: "joy", sad: "sad", think: "think", sleep: "sleep" };
/** Skrzela: po trzy piórka z każdej strony głowy. */
const GILLS = [[-28, 0], [2, 0.8], [32, 1.6]] as const;
/** Strój z Garderoby, wspólny dla wszystkich Plusek w aplikacji. */
export const WearContext = createContext<FullWear>(NAKED);

const mouth = (p: Pose) => { const y = 99 - p.smile * 2.5, dip = p.smile * 13, drop = Math.max(0, p.open) * 24; return `M${100 - p.w} ${y}Q100 ${y + dip} ${100 + p.w} ${y}Q100 ${y + dip + drop * 1.6} ${100 - p.w} ${y}Z`; };
/** Mrugnięcie co kilka sekund. */
const blink = (t: number) => { const k = t % 4.3; return k > 4.12 ? 1 - Math.abs(k - 4.21) / 0.09 : 0; };

function Eye({ x, kind, iris }: { x: number; kind: Eyes; iris: string }) {
  const left = x < 100, line = { stroke: "var(--eye-line, var(--eye))", strokeWidth: 4.5, strokeLinecap: "round" as const, fill: "none" };
  if (kind === "radosne" || (kind === "oczko" && !left)) return <path d={`M${x - 10} 86Q${x} 72 ${x + 10} 86`} {...line} />;
  if (kind === "spiace") return <path d={`M${x - 10} 81Q${x} 91 ${x + 10} 81`} {...line} />;
  if (kind === "serca") return <path className="p-beat" d={`M${x} 95C${x - 21} 80 ${x - 11} 65 ${x} 75C${x + 11} 65 ${x + 21} 80 ${x} 95Z`} fill="#e8405a" />;
  if (kind === "gwiazdy") return <path className="p-beat" d="M0 -9L2.6 -2.9L9 -2.4L4.1 1.8L5.7 8.2L0 4.7L-5.7 8.2L-4.1 1.8L-9 -2.4L-2.6 -2.9Z" transform={`translate(${x} 82) scale(1.45)`} fill="#ffb21f" stroke="#c97f00" strokeWidth="1" />;
  if (kind === "zawrot") return <path className="p-swirl" d={`M${x} 82c1 -3 6 -2 5 2c-1 5 -9 5 -10 -1c-1 -8 11 -11 15 -3`} {...line} strokeWidth={3} />;
  const r = kind === "wielkie" ? 13 : 9.5;
  return <><circle cx={x} cy="82" r={r} fill="var(--eye)" stroke="var(--eye-ring, none)" strokeWidth="2.6" />{iris && <><circle cx={x} cy="82" r={r * 0.84} fill={iris} /><circle cx={x} cy="82" r={r * 0.5} fill="var(--eye)" /></>}<g className="pupil"><circle cx={x + 3} cy={82 - r * 0.37} r={r * 0.36} fill="#fff" /><circle cx={x - 3} cy={82 + r * 0.42} r={r * 0.17} fill="#fff" opacity=".8" /></g></>;
}

/** Prowadzi pozę do animacji. Zmiana animacji nie skacze, bo każda wartość dopływa do celu. */
function useRig(act: Act, holding: boolean, frozen: boolean) {
  const svg = useRef<SVGSVGElement>(null), now = useRef<Pose>({ ...REST }), calm = !!useReducedMotion(), still = calm || frozen;
  useEffect(() => {
    const root = svg.current!, find = (c: string) => root.querySelector<SVGGElement>(`.${c}`)!, all = (c: string) => [...root.querySelectorAll<SVGGElement>(`.${c}`)];
    const body = find("r-body"), head = find("r-head"), armL = find("r-arm-l"), armR = find("r-arm-r"), tail = find("r-tail"), hold = root.querySelector<SVGGElement>(".r-hold"), lips = find("r-mouth"), gills = all("r-gill"), lids = all("r-eye"), pupils = all("pupil");
    const draw = (p: Pose, t: number) => {
      const n = (v: number) => v.toFixed(2);
      body.setAttribute("transform", `translate(${n(p.x)} ${n(p.y)}) rotate(${n(p.r)} 100 122) translate(100 186) scale(${n(p.sx)} ${n(p.sy)}) translate(-100 -186)`);
      head.setAttribute("transform", `translate(${n(p.hx)} ${n(p.hy)}) rotate(${n(p.hr)} 100 124)`);
      // Podniesiona ręka odsuwa się na bok, żeby nie chowała się na tle głowy.
      const out = (a: number) => 25 * Math.max(0, Math.min(1, (a - 35) / 55)), arm = (a: number, x: number, s: number) => `translate(${n(-s * out(a) + x)} ${n(142 - out(a) * 0.35)}) rotate(${n(s * a)}) scale(1.22) translate(${-x} -142)`;
      armL.setAttribute("transform", arm(p.la, 67, 1)); armR.setAttribute("transform", arm(p.ra, 133, -1));
      if (hold) {
        // Rzecz w łapce jedzie za ręką, ale sama stoi prosto.
        const a = (-p.ra * Math.PI) / 180, dx = 15 * 1.22, dy = 17 * 1.22;
        hold.setAttribute("transform", `translate(${n(out(p.ra) + 133 + dx * Math.cos(a) - dy * Math.sin(a))} ${n(142 - out(p.ra) * 0.35 + dx * Math.sin(a) + dy * Math.cos(a))}) rotate(${n(12 + p.ra * 0.08 + 3 * Math.sin(t * 2))})`);
      }
      tail.setAttribute("transform", `rotate(${n(p.tail * 0.5 * (1 + Math.sin(t * 3)))} 140 150)`);
      gills.forEach((g, i) => { const [turn, late] = GILLS[i % 3]; g.setAttribute("transform", `rotate(${n(turn + p.gill * 0.5 * (1 + Math.sin(t * (p.gill > 14 ? 9 : 2.6) - late)))} 50 78)`); });
      const lid = Math.max(p.lid, blink(t));
      lids.forEach((e) => e.setAttribute("transform", `translate(0 82) scale(1 ${n(1 - 0.93 * lid)}) translate(0 -82)`));
      pupils.forEach((e) => e.setAttribute("transform", `translate(${n(p.px)} ${n(p.py)})`));
      lips.setAttribute("d", mouth(p));
    };
    if (still) { now.current = { ...REST, ...(frozen ? {} : act.pose(1.2)) }; draw(now.current, 1); return; }
    let frame = 0, seen = true, last = performance.now();
    const start = last;
    const step = (at: number) => {
      const t = (at - start) / 1000, want: Pose = { ...REST, ...act.pose(t) }, p = now.current, k = 1 - Math.exp(-14 * Math.min(0.1, (at - last) / 1000));
      last = at;
      for (const key in want) {
        const id = key as keyof Pose;
        let gap = want[id] - p[id];
        // Pełny obrót idzie najkrótszą drogą, więc po salcie Pluska nie kręci się z powrotem.
        if (id === "r") gap = ((gap + 180) % 360 + 360) % 360 - 180;
        p[id] += gap * k;
      }
      draw(p, at / 1000);
      frame = requestAnimationFrame(step);
    };
    const go = () => { cancelAnimationFrame(frame); if (seen) { last = performance.now(); frame = requestAnimationFrame(step); } };
    const view = new IntersectionObserver((e) => { seen = e.at(-1)!.isIntersecting; go(); });
    draw(now.current, start / 1000); view.observe(root); go();
    return () => { cancelAnimationFrame(frame); view.disconnect(); };
  }, [act, still, holding]);
  return svg;
}
/** Kolejne animacje z grupy. W spokojnych chwilach Pluska między nimi po prostu się unosi. */
export function useActs(group: Group): ActId {
  const pick = useMemo(() => deck(), []), [now, setNow] = useState<{ group: Group; id: ActId }>(() => ({ group, id: group === "idle" ? "plywa" : pick(group) }));
  const id = now.group === group ? now.id : null;
  useEffect(() => {
    if (!id) { setNow({ group, id: pick(group) }); return; }
    const t = setTimeout(() => setNow({ group, id: group === "idle" && id !== "plywa" ? "plywa" : pick(group) }), ACTS[id].secs * 1000);
    return () => clearTimeout(t);
  }, [id, group, pick, now]);
  return id ?? now.id;
}

/** Rekwizyty, przy których obie łapki są wolne, więc można dalej coś trzymać. */
const FREE = new Set(["", "babelki", "rybka", "nuty", "kichniecie", "hulahop", "kropki", "zarowka", "niebo", "konfetti", "serca", "zzz", "gwiazdki", "wykrzyknik", "sluchawki", "okulary", "calus", "pilka"]);
const Drawing = memo(function Drawing({ id, size, className, wear, gift, still }: { id: ActId; size: number; className: string; wear: FullWear; gift?: string; still: boolean }) {
  const act: Act = ACTS[id], prop = gift ?? act.prop ?? "", holding = wear.hand !== "brak" && (FREE.has(prop) || prop.startsWith("jedzenie")) && id !== "klaszcze";
  const svg = useRig(act, holding, still), key = useId().replace(/\W/g, ""), look = bodyOf(wear), eyes = act.eyes ?? "zwykle", fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.25 } };
  // Czapka i okulary ustępują rekwizytom, które zajmują to samo miejsce.
  const hat = prop !== "szlafmyca" && prop !== "gabka" && !(prop === "sluchawki" && wear.hat === "kosmos"), specs = prop !== "okulary";
  return (
    <svg ref={svg} className={`pluska ${className}`} data-color={wear.color} data-act={id} width={size} height={size} viewBox="0 0 200 200" aria-hidden="true">
      <ellipse cx="100" cy="190" rx="46" ry="6" fill="#1d2a4b" opacity=".12" />
      <g className="r-body">
        <BackItem id={wear.neck} />
        <g className="r-tail"><path d="M136 158C170 164 184 142 178 120C174 132 160 136 146 132Z" fill="var(--tail)" /></g>
        <clipPath id={`${key}b`}><path d={BODY} /></clipPath><clipPath id={`${key}h`}><path d={HEAD} /></clipPath>
        <path d={BODY} fill="var(--body)" />
        {look.pattern !== "pestki" && <g clipPath={`url(#${key}b)`}><Pattern kind={look.pattern} part="body" /></g>}
        <ellipse cx="100" cy="160" rx="25" ry="21" fill="var(--belly)" />
        {look.pattern === "pestki" ? <g clipPath={`url(#${key}b)`}><Pattern kind="pestki" part="body" /></g> : <path d="M106 149a13 13 0 1 0 9 19a10 10 0 0 1-9-19Z" fill="var(--moon)" />}
        <g className="r-head">
          {[-1, 1].map((s) => <g key={s} transform={s < 0 ? undefined : "matrix(-1 0 0 1 200 0)"}>{GILLS.map(([turn], n) => <g key={turn} className="r-gill"><Gill kind={look.gills} n={n} /></g>)}</g>)}
          <path d={HEAD} fill="var(--head)" />
          <g clipPath={`url(#${key}h)`}><Pattern kind={look.pattern} part="head" /></g>
          <path d="M100 40C124 40 142 50 149 66C132 54 68 54 51 66C58 50 76 40 100 40Z" fill="#fff" opacity=".28" />
          <ellipse cx="60" cy="99" rx="11" ry="6.5" fill="var(--cheek)" opacity=".5" /><ellipse cx="140" cy="99" rx="11" ry="6.5" fill="var(--cheek)" opacity=".5" />
          {[68, 132].map((x) => <g key={x} className="r-eye"><Eye x={x} kind={eyes} iris={irisOf(look.eyes, x < 100)} /></g>)}
          {act.group === "sad" && <path d="M58 68L74 64M142 68L126 64" stroke="var(--eye)" strokeWidth="3.5" strokeLinecap="round" />}
          <path className="r-mouth" stroke="var(--lips)" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" fill="#c9434f" />
          {specs && <FaceItem id={wear.face} />}{hat && <HatItem id={wear.hat} />}
          <AnimatePresence>{HEAD_PROPS[prop] && <motion.g key={prop} {...fade}>{HEAD_PROPS[prop]}</motion.g>}</AnimatePresence>
        </g>
        <NeckItem id={wear.neck} />
        <AnimatePresence>{PROPS[prop] && <motion.g key={prop} {...fade}>{PROPS[prop]}</motion.g>}</AnimatePresence>
        <g className="r-arm-l"><path d="M68 136C54 140 48 154 52 164C62 164 72 154 74 144Z" fill="var(--arm)" stroke="var(--tail)" strokeWidth="2" /></g>
        {holding && <g className="r-hold"><HandItem id={wear.hand} /></g>}
        <g className="r-arm-r"><path d="M132 136C146 140 152 154 148 164C138 164 128 154 126 144Z" fill="var(--arm)" stroke="var(--tail)" strokeWidth="2" /></g>
      </g>
    </svg>
  );
});

type Props = { size?: number; mood?: PluskaMood; group?: Group; /** Konkretna animacja zamiast losowanych. */ act?: ActId | null; /** Rekwizyt zamiast tego, który należy do animacji, np. wybrany przysmak. */ prop?: string; wear?: FullWear; /** Nieruchomy rysunek, np. na kafelku. */ still?: boolean; className?: string };
export function Pluska({ size = 120, mood = "happy", group = GROUP[mood], act, prop, wear, still = false, className = "" }: Props) {
  const mine = useContext(WearContext), next = useActs(group);
  return <Drawing id={act ?? next} gift={act ? prop : undefined} still={still} size={size} className={className} wear={wear ?? mine} />;
}
/** Pluska z dymkiem. */
export const PluskaSays = ({ children, mood, size = 104 }: { children: React.ReactNode; mood?: PluskaMood; size?: number }) => (
  <div className="says"><Pluska size={size} mood={mood} /><motion.p initial={{ opacity: 0, scale: 0.85, x: -10 }} animate={{ opacity: 1, scale: 1, x: 0 }} transition={{ type: "spring", stiffness: 220, damping: 18, delay: 0.15 }}>{children}</motion.p></div>
);
