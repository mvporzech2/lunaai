// Zakładka „Inne”: kafelki do pozostałych miejsc, pomoc w pisaniu, wyszukiwarka i oś czasu.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, CalendarHeart, Check, ChevronLeft, ChevronRight, Copy, MessageCircle, NotebookPen, Search, ShieldCheck, Smile, Sparkles } from "lucide-react";
import type { Me } from "../shared/types.ts";
import type { Month, SearchHit, Tone, TimelineEvent, Written } from "../shared/goals.ts";
import { MOODS } from "../shared/life.ts";
import { api, message, today } from "./api.ts";
import { GOAL_PIC } from "./Goals.tsx";
import { warmInfo } from "./notes.ts";
import { cover, Gen, Page, useToast } from "./ui.tsx";
import { Pluska } from "./Pluska.tsx";
import type { ActId } from "./acts.ts";
import { feel } from "./feel.ts";
import { cameBack, growFrom, shrinkBack } from "./grow.ts";

type Tile = { id: string; img?: string; /** Kafelek z Pluską zamiast zdjęcia. */ act?: ActId; title: string; text: string; size: string };
const TILES: Tile[] = [
  { id: "rok", act: "konfetti", title: "Rok z Luną", text: "Zobacz, jaki był", size: "full" },
  { id: "nauka", img: "nauka", title: "Nauka", text: "Języki i kursy na dowolny temat", size: "wide" },
  { id: "cele", img: "cele", title: "Cele", text: "Małe kroki, bez presji", size: "" },
  { id: "plany", img: "plany", title: "Plany", text: "Luna pilnuje terminów", size: "" },
  { id: "zdrowie", img: "zdrowie", title: "Zdrowie", text: "Kalendarz cyklu", size: "tall" },
  { id: "spokoj", img: "spokoj", title: "Spokój", text: "Oddech i chwila ciszy", size: "" },
  { id: "dziennik", img: "dziennik", title: "Dziennik", text: "Nastrój i tydzień w pigułce", size: "wide" },
  { id: "wspomnienia", img: "czas", title: "Wspomnienia", text: "Szukaj i cofnij się w czasie", size: "" },
  { id: "pisanie", img: "pisanie", title: "Pomóż mi napisać", text: "Trudna wiadomość w trzech tonach", size: "" },
  { id: "przerwa", img: "przerwa", title: "Przerwa", text: "Trzy spokojne gry", size: "" },
  { id: "garderoba", img: "garderoba", title: "Garderoba", text: "Stroje, tła i odmiany aksolotla", size: "wide" },
  { id: "impreza", img: "impreza", title: "Impreza", text: "Gra dla paczki na jednym telefonie", size: "wide" },
  { id: "butelka", img: "butelka", title: "List w butelce", text: "Napisz i wyślij link", size: "" },
  { id: "listy", img: "listy", title: "Listy do siebie", text: "Do otwarcia później", size: "wide" },
  { id: "ulubione", img: "ulubione", title: "Ulubione", text: "Zapisane słowa Luny", size: "" },
  { id: "informacje", img: "informacje", title: "Informacje", text: "Notatki, bliscy i Twój aksolotl", size: "wide" },
];
export function MorePage({ me, year }: { me: Me; year: number | null }) {
  // Informacje przygotowują się, gdy ktoś ogląda kafelki.
  useEffect(() => { warmInfo(me); }, []);
  // Po powrocie kafelki już są na miejscu, bo ekran kurczy się właśnie do jednego z nich.
  const list = useRef<HTMLElement>(null), [back] = useState(cameBack);
  useLayoutEffect(() => { const page = list.current?.closest<HTMLElement>(".page"); if (page) shrinkBack(page); }, []);
  const tiles = TILES.filter((t) => (t.id !== "zdrowie" || me.hasHealth) && (t.id !== "rok" || year));
  return (
    <Page className="more">
      <h1>Inne</h1>
      <motion.nav ref={list} className="tiles" data-health={me.hasHealth} aria-label="Pozostałe miejsca" initial={back ? "on" : "off"} animate="on" variants={{ on: { transition: { staggerChildren: 0.055 } } }}>
        {tiles.map((t) => (
          <motion.a key={t.id} onClick={(e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; feel.open(); growFrom(e.currentTarget, t.id); }} href={`#${t.id}`} className={`tile ${t.size}`} variants={{ off: { opacity: 0, scale: 0.72, y: 34 }, on: { opacity: 1, scale: 1, y: 0, transition: { type: "spring", stiffness: 340, damping: 22 } } }}>
            {t.act ? <i className="tile-art" aria-hidden="true"><Pluska size={150} act={t.act} /></i> : <img src={cover(t.img!)} alt="" draggable={false} />}<span><b>{t.title}</b><small>{t.text}</small></span>
          </motion.a>
        ))}
      </motion.nav>
      {me.admin && <a className="secondary admin-door" href="#admin"><ShieldCheck size={20} /> Admin panel</a>}
    </Page>
  );
}
export const BackToMore = () => <a className="back-more" href="#inne"><ArrowLeft size={18} /> Inne</a>;

// ---------- pomóż mi to napisać ----------
const TONE: Record<Tone, string> = { warm: "Ciepło", calm: "Spokojnie", firm: "Stanowczo" };
export function WritePage() {
  const toast = useToast();
  const [to, setTo] = useState(""), [what, setWhat] = useState(""), [reply, setReply] = useState(""), [busy, setBusy] = useState(false), [out, setOut] = useState<Written | null>(null), [copied, setCopied] = useState<Tone | null>(null);
  const go = async () => { setBusy(true); try { setOut(await api<Written>("POST", "/write", { to, what, reply })); } catch (e) { toast(message(e)); } setBusy(false); };
  const copy = async (tone: Tone, text: string) => { try { await navigator.clipboard.writeText(text); setCopied(tone); setTimeout(() => setCopied(null), 1800); } catch { toast("Przeglądarka nie pozwala kopiować. Zaznacz tekst i skopiuj go ręcznie."); } };
  return (
    <Page className="writing">
      <BackToMore />
      <h1>Pomóż mi to napisać</h1>
      <div className="write-grid">
        <form className="form card" onSubmit={(e) => { e.preventDefault(); void go(); }}>
          <label>Do kogo?<input value={to} maxLength={80} placeholder="np. do mamy, do wychowawczyni" onChange={(e) => setTo(e.target.value)} /></label>
          <label>Co chcesz powiedzieć?<textarea rows={4} required value={what} maxLength={1500} placeholder="Napisz po swojemu, nawet chaotycznie. Np. nie chcę jechać na te wakacje, ale boję się, że się obrazi" onChange={(e) => setWhat(e.target.value)} /></label>
          <label>Na co odpowiadasz? (nieobowiązkowe)<textarea rows={3} value={reply} maxLength={1500} placeholder="Wklej wiadomość, na którą chcesz odpisać" onChange={(e) => setReply(e.target.value)} /></label>
          <button className="primary big" disabled={busy || what.trim().length < 3}>{busy ? <Gen /> : <Sparkles size={18} />} {busy ? "Piszę…" : out ? "Napisz inaczej" : "Napisz trzy wersje"}</button>
          <small className="muted">Tej wiadomości nie zapisuję. Przeczytaj ją przed wysłaniem.</small>
        </form>
        <div className="variants" aria-live="polite">
          {busy && <div className="center-in"><Gen size={84} /></div>}
          {!busy && !out && <img className="write-pic" src={cover("pisanie")} alt="" />}
          {!busy && out && <>{out.variants.map((v, i) => (
            <motion.article key={v.tone} className="card variant" data-tone={v.tone} initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1, type: "spring", stiffness: 200, damping: 20 }}>
              <header><h2>{TONE[v.tone]}</h2><button className="secondary" onClick={() => void copy(v.tone, v.text)}>{copied === v.tone ? <><Check size={16} /> Skopiowane</> : <><Copy size={16} /> Kopiuj</>}</button></header><p>{v.text}</p>
            </motion.article>))}{out.tip && <p className="muted">{out.tip}</p>}</>}
        </div>
      </div>
    </Page>
  );
}

// ---------- wspomnienia ----------
const monthName = (m: string) => new Intl.DateTimeFormat("pl", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${m}-01`));
const shift = (m: string, by: number) => { const d = new Date(`${m}-01`); d.setUTCMonth(d.getUTCMonth() + by); return d.toISOString().slice(0, 7); };
const dayName = (d: string) => new Intl.DateTimeFormat("pl", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(d));
const messages = (n: number) => `${n} ${n === 1 ? "wiadomość" : "wiadomości"}`;
const EVENT: Record<TimelineEvent["kind"], typeof Smile> = { talk: MessageCircle, event: NotebookPen, date: CalendarHeart, mood: Smile };

export function MemoriesPage({ open }: { open: (conversation: string) => void }) {
  const toast = useToast(), now = today().slice(0, 7);
  const [q, setQ] = useState(""), [hits, setHits] = useState<SearchHit[] | null>(null), [month, setMonth] = useState(now), [data, setData] = useState<Month>();
  useEffect(() => { let on = true; setData(undefined); api<Month>("GET", `/timeline/${month}`).then((d) => on && setData(d), (e) => on && toast(message(e))); return () => { on = false; }; }, [month, toast]);
  useEffect(() => {
    const text = q.trim();
    if (text.length < 2) { setHits(null); return; }
    let on = true;
    const t = setTimeout(() => api<SearchHit[]>("POST", "/search", { q: text }).then((h) => on && setHits(h), (e) => on && toast(message(e))), 300);
    return () => { on = false; clearTimeout(t); };
  }, [q, toast]);
  const days = useMemo(() => Object.entries(Object.groupBy(data?.events ?? [], (e) => e.date)) as [string, TimelineEvent[]][], [data]);
  const count = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate(), score = new Map(data?.moods.map((m) => [Number(m.date.slice(8)), m.score]));
  const empty = data && !data.events.length && !data.moods.length && !data.weeks.length && !data.goals.length;
  return (
    <Page className="memories">
      <BackToMore />
      <h1>Wspomnienia</h1>
      <label className="search"><Search size={20} /><input type="search" value={q} maxLength={80} aria-label="Szukaj w rozmowach" placeholder="Szukaj w rozmowach, np. koncert" onChange={(e) => setQ(e.target.value)} /></label>
      {hits ? (
        <section aria-live="polite"><h2>{hits.length ? `Znalezione: ${hits.length === 40 ? "ostatnie 40" : hits.length}` : "Nic nie znalazłam"}</h2>
          {!hits.length && <p className="muted">Spróbuj krótszego słowa albo samego początku, np. „urodzin”.</p>}
          <ul className="hits">{hits.map((h, i) => <motion.li key={h.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.03 }}><button onClick={() => open(h.conversation)}><small>{h.mine ? "Ty" : "Luna"}, {new Intl.DateTimeFormat("pl", { day: "numeric", month: "long", year: "numeric" }).format(new Date(h.at))} • {h.title}</small><p>{h.before}<mark>{h.found}</mark>{h.after}</p></button></motion.li>)}</ul></section>
      ) : (
        <section>
          <div className="month-nav"><button className="icon" aria-label="Poprzedni miesiąc" disabled={!!data && (!data.first || month <= data.first)} onClick={() => setMonth(shift(month, -1))}><ChevronLeft size={22} /></button><h2>{monthName(month)}</h2><button className="icon" aria-label="Następny miesiąc" disabled={month >= now} onClick={() => setMonth(shift(month, 1))}><ChevronRight size={22} /></button></div>
          {!data ? <div className="center-in"><Gen size={72} /></div> : empty ? <div className="blank"><h2>Cisza w tym miesiącu</h2><p>Gdy porozmawiasz z Luną albo zapiszesz nastrój, znajdziesz to tutaj.</p></div> : (
            <motion.div key={month} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
              <div className="month-sum">
                {!!data.said && <span>{messages(data.said)}</span>}{data.average !== null && <span>Nastrój najczęściej: {MOODS[Math.round(data.average) - 1].toLowerCase()}</span>}
                {data.goals.map((g) => { const Icon = GOAL_PIC[g.icon]; return <span key={g.title}><Icon size={15} /> {g.title}: {g.days}×</span>; })}
              </div>
              {!!data.moods.length && <div className="mood-line" role="img" aria-label={`Nastrój zapisany w ${data.moods.length} dniach tego miesiąca`}>{Array.from({ length: count }, (_, i) => <i key={i} data-score={score.get(i + 1)} style={{ height: `${(score.get(i + 1) ?? 0.4) * 9}px` }} />)}</div>}
              {data.weeks.map((w) => <blockquote key={w.week} className="week-quote"><b>{w.headline}</b>{w.wins.map((x) => <span key={x}>{x}</span>)}</blockquote>)}
              <ol className="timeline">{days.map(([d, list]) => <li key={d}><h3>{dayName(d)}</h3>{list.map((e, i) => { const Icon = EVENT[e.kind]; const body = <><Icon size={17} /><span>{e.text}</span></>; return e.id ? <button key={i} data-kind={e.kind} onClick={() => open(e.id!)}>{body}</button> : <p key={i} data-kind={e.kind}>{body}</p>; })}</li>)}</ol>
            </motion.div>
          )}
        </section>
      )}
    </Page>
  );
}
