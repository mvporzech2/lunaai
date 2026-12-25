// Listy do siebie z kopertą oraz ulubione wiadomości.
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarHeart, Check, Copy, Dices, Footprints, Heart, Lock, MailOpen, MessageCircle, Mountain, Search, Send, Smile, Sparkles, Star, Trash2 } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { inMonths, LETTER_MAX, letterDays, PAPER_IDS, PAPERS, type Favorite, type Letter, type Paper } from "../shared/keep.ts";
import { api, message, today } from "./api.ts";
import { sure } from "./Ask.tsx";
import { readable } from "../shared/blocks.ts";
import { Support } from "./Chat.tsx";
import { feel } from "./feel.ts";
import { Hero } from "./Hero.tsx";
import { Rich } from "./Rich.tsx";
import { BackToMore } from "./More.tsx";
import { Pluska } from "./Pluska.tsx";
import { Modal, Page, useToast, Waiting } from "./ui.tsx";

const long = (d: string) => new Intl.DateTimeFormat("pl", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(d.slice(0, 10)));
const until = (d: string) => { const n = Math.round((Date.parse(d) - Date.parse(today())) / 86_400_000); const m = Math.round(n / 30.44); return n === 1 ? "już jutro" : n < 60 ? `za ${n} dni` : m === 12 ? "za rok" : `za ${m} ${m % 10 > 1 && m % 10 < 5 && (m % 100 < 12 || m % 100 > 14) ? "miesiące" : "miesięcy"}`; };
const WHEN = [[1, "Za miesiąc"], [6, "Za pół roku"], [12, "Za rok"]] as const;
const HINT = "Możesz zacząć od jednego zdania o dzisiejszym dniu.";
/** Podpowiedzi dopisują początek akapitu, resztę pisze już człowiek. */
const STARTS = [["Dziś", Smile, "Dziś czuję się "], ["Marzenie", Star, "Marzę o tym, żeby "], ["Wdzięczność", Heart, "Dziękuję sobie za "], ["Wyzwanie", Mountain, "Teraz najtrudniejsze jest dla mnie "], ["Mały krok", Footprints, "Do dnia otwarcia chcę "], ["Życzenie", Sparkles, "Życzę Ci, żeby "]] as const;
/** Tekst wraca po blokadzie PIN-em i po zmianie zakładki, dopóki karta jest otwarta. */
let kept = "";
export const forgetLetter = () => { kept = ""; };

/** Koperta: open odchyla klapkę, a paper zmienia papeterię. */
export const Envelope = ({ open = false, glow = false, paper = "lawenda" }: { open?: boolean; glow?: boolean; paper?: Paper }) => (
  <span className="env" data-open={open} data-glow={glow} data-paper={paper} aria-hidden="true"><i className="env-back" /><i className="env-paper"><s /><s /><s /></i><i className="env-front" /><i className="env-flap" /><i className="env-seal"><Heart size={15} fill="currentColor" /></i></span>
);
/** Wybór papeterii kafelkami, wspólny z listem w butelce. */
export const PaperTiles = ({ value, onPick }: { value: Paper; onPick: (p: Paper) => void }) => (
  <div className="papers" role="radiogroup" aria-label="Papeteria">{PAPER_IDS.map((p) => <motion.button type="button" key={p} role="radio" aria-checked={value === p} data-paper={p} whileTap={{ scale: 0.92 }} onClick={() => { feel.tap(); onPick(p); }}><i aria-hidden="true"><s /><s /><s /></i><b>{PAPERS[p]}</b></motion.button>)}</div>
);

export function LettersPage({ me }: { me: Me }) {
  const toast = useToast(), span = letterDays(today()), area = useRef<HTMLTextAreaElement>(null);
  const [list, setList] = useState<Letter[]>(), [text, setText] = useState(kept), [paper, setPaper] = useState<Paper>("krem"), [when, setWhen] = useState<number | "day">(12), [day, setDay] = useState(""), [busy, setBusy] = useState(false), [sent, setSent] = useState<{ on: string; paper: Paper } | null>(null), [help, setHelp] = useState(false), [reading, setReading] = useState<Letter | null>(null);
  useEffect(() => { api<Letter[]>("GET", "/letters").then(setList, (e) => toast(message(e))); }, [toast]);
  useEffect(() => { kept = text; }, [text]);
  useEffect(() => { if (!sent) return; const t = setTimeout(() => setSent(null), 3400); return () => clearTimeout(t); }, [sent]);
  const openOn = when === "day" ? day : inMonths(today(), when);
  const start = (line: string) => { feel.tap(); setText((t) => `${t.trimEnd()}${t.trim() ? "\n\n" : ""}${line}`.slice(0, LETTER_MAX)); requestAnimationFrame(() => { const a = area.current; a?.focus(); a?.setSelectionRange(a.value.length, a.value.length); }); };
  const send = async () => {
    setBusy(true);
    try { const r = await api<{ letters: Letter[]; support: boolean }>("POST", "/letters", { text, openOn, paper }); setList(r.letters); setHelp(r.support); setText(""); if (!r.support) { setSent({ on: openOn, paper }); feel.done(); } }
    catch (e) { toast(message(e)); }
    setBusy(false);
  };
  const remove = async (l: Letter) => { if (!await sure({ title: "Usunąć ten list?", what: `Napisany ${long(l.written)}`, text: l.opened ? "Zniknie na zawsze." : "Zniknie na zawsze, zanim zdążysz go otworzyć.", yes: "Usuń" })) return; try { setList(await api("DELETE", `/letters/${l.id}`)); } catch (e) { toast(message(e)); } };
  const ready = list?.filter((l) => l.ready && !l.opened) ?? [], waiting = list?.filter((l) => !l.ready) ?? [], read = list?.filter((l) => l.opened) ?? [];
  /** Jaka część czekania już minęła. */
  const gone = (l: Letter) => { const from = Date.parse(l.written), to = Date.parse(l.openOn); return Math.min(1, Math.max(0.03, (Date.parse(today()) - from) / Math.max(1, to - from))); };
  return (
    <Page className="letters place">
      <BackToMore />
      <Hero pic="listy" title="Listy do siebie" text="Napisz dziś, przeczytaj za jakiś czas. Luna nie czyta tych listów, tylko pilnuje daty.">
        {!!list?.length && <ul className="hero-facts"><li><b>{waiting.length}</b> w drodze</li><li><b>{read.length}</b> przeczytane</li></ul>}
      </Hero>
      {help && <Support kind="crisis" minor={me.minor} />}
      <AnimatePresence>{ready.map((l) => (
        <motion.button key={l.id} className="letter-ready" layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }} whileTap={{ scale: 0.97 }} onClick={() => { feel.open(); setReading(l); }}>
          <Envelope glow paper={l.paper} /><span><b>Masz list od siebie</b><small>Napisany {long(l.written)}</small></span><em>Otwórz</em>
        </motion.button>))}</AnimatePresence>
      <div className="desk">
        <form className="sheet" data-paper={paper} onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <label htmlFor="letter-text">Cześć, {me.name}!</label>
          <textarea ref={area} id="letter-text" rows={9} value={text} maxLength={LETTER_MAX} placeholder={HINT} onChange={(e) => setText(e.target.value)} />
          <footer><small>{openOn ? `Wróci do Ciebie ${long(openOn)}.` : "Wybierz dzień otwarcia."}</small><motion.button className="primary big" whileTap={{ scale: 0.96 }} disabled={busy || !text.trim() || !openOn}><Send size={18} /> Zaklej i wyślij</motion.button></footer>
        </form>
        <aside className="desk-side">
          <section><h2>Nie wiesz, od czego zacząć?</h2><div className="starts">{STARTS.map(([label, Icon, line], i) => <motion.button type="button" key={label} data-tone={i} whileTap={{ scale: 0.92 }} whileHover={{ y: -3 }} onClick={() => start(line)}><Icon size={22} /><span>{label}</span></motion.button>)}</div></section>
          <section><h2>Papeteria</h2><PaperTiles value={paper} onPick={setPaper} /></section>
          <section><h2>Kiedy go otworzysz?</h2>
            <div className="whens" role="radiogroup" aria-label="Data otwarcia">{WHEN.map(([n, label]) => <button type="button" key={n} role="radio" aria-checked={when === n} onClick={() => { feel.tap(); setWhen(n); }}><b>{label}</b><small>{long(inMonths(today(), n))}</small></button>)}
              <button type="button" role="radio" aria-checked={when === "day"} onClick={() => { feel.tap(); setWhen("day"); }}><b>Inny dzień</b><small>Najpóźniej za 10 lat</small></button></div>
            {when === "day" && <input type="date" aria-label="Dzień otwarcia" min={span.from} max={span.to} value={day} onChange={(e) => setDay(e.target.value)} />}</section>
        </aside>
      </div>
      {!list && <Waiting rows={2} />}
      {!!waiting.length && <section><h2>W drodze do Ciebie</h2><ul className="mail">{waiting.map((l, i) => (
        <motion.li key={l.id} layout initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 200, damping: 20, delay: Math.min(i, 8) * 0.04 }}><Envelope paper={l.paper} /><div><b>{long(l.openOn)}</b><small><Lock size={13} /> Otworzysz {until(l.openOn)}</small><span className="mail-way" aria-hidden="true"><i style={{ width: `${gone(l) * 100}%` }} /></span></div><button className="icon" aria-label={`Usuń list na ${long(l.openOn)}`} onClick={() => void remove(l)}><Trash2 size={16} /></button></motion.li>))}</ul></section>}
      {!!read.length && <section><h2>Przeczytane</h2><ul className="mail">{read.map((l) => (
        <motion.li key={l.id} layout><button className="letter-again" onClick={() => setReading(l)}><Envelope open paper={l.paper} /><div><b>List z {long(l.written)}</b><small><MailOpen size={13} /> Przeczytaj jeszcze raz</small></div></button><button className="icon" aria-label={`Usuń list z ${long(l.written)}`} onClick={() => void remove(l)}><Trash2 size={16} /></button></motion.li>))}</ul></section>}
      {list && !list.length && <p className="place-note"><CalendarHeart size={20} /> Pierwszy list odblokuje też nowe tło w Garderobie.</p>}
      <AnimatePresence>{sent && (
        <motion.div className="letter-fly" role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSent(null)}>
          <motion.div initial={{ scale: 0.5, y: 60 }} animate={{ scale: [0.5, 1.15, 1.1, 0.5], y: [60, 0, 0, -420], x: [0, 0, 0, 160], rotate: [0, 0, -4, 16] }} transition={{ duration: 3, times: [0, 0.22, 0.6, 1], ease: "easeInOut" }}><Envelope glow paper={sent.paper} /></motion.div>
          <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>List wróci {long(sent.on)}</motion.p>
        </motion.div>)}</AnimatePresence>
      {reading && <Reader letter={reading} onOpened={setList} onClose={() => setReading(null)} />}
    </Page>
  );
}

function Reader({ letter, onOpened, onClose }: { letter: Letter; onOpened: (l: Letter[]) => void; onClose: () => void }) {
  const toast = useToast(), [text, setText] = useState(letter.text), [open, setOpen] = useState(false), [out, setOut] = useState(letter.opened);
  const go = async () => {
    try {
      const all = await api<Letter[]>("POST", `/letters/${letter.id}/open`);
      setText(all.find((l) => l.id === letter.id)?.text ?? ""); setOpen(true); onOpened(all); setTimeout(() => setOut(true), 1500);
    } catch (e) { toast(message(e)); }
  };
  return (
    <Modal title={out ? `List z ${long(letter.written)}` : "List od Ciebie"} onClose={onClose}>
      <AnimatePresence mode="wait">
        {out ? (
          <motion.article key="text" className="letter-text" data-paper={letter.paper} initial={letter.opened ? false : { opacity: 0, y: 60, scaleY: 0.7 }} animate={{ opacity: 1, y: 0, scaleY: 1 }} transition={{ type: "spring", stiffness: 120, damping: 17 }}>{text}</motion.article>
        ) : (
          <motion.div key="env" className="letter-open" exit={{ opacity: 0, y: 40, transition: { duration: 0.25 } }}>
            <motion.div initial={{ y: -90, rotate: -12, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 130, damping: 12 }}><Envelope open={open} glow={!open} paper={letter.paper} /></motion.div>
            <p>Napisany {long(letter.written)}</p>
            <button className="primary big" disabled={open} onClick={() => void go()}>Otwórz kopertę</button>
          </motion.div>
        )}
      </AnimatePresence>
    </Modal>
  );
}

// ---------- ulubione ----------
const plain = (t: string) => t.toLocaleLowerCase("pl").normalize("NFD").replace(/\p{M}/gu, "").replaceAll("ł", "l");
export function FavoritesPage({ openTalk, unlove }: { openTalk: (conversation: string) => void; unlove: (message: string) => void }) {
  const toast = useToast(), [list, setList] = useState<Favorite[]>(), [copied, setCopied] = useState(""), [q, setQ] = useState(""), [card, setCard] = useState<Favorite | null>(null);
  useEffect(() => { api<Favorite[]>("GET", "/favorites").then(setList, (e) => toast(message(e))); }, [toast]);
  const drop = async (f: Favorite) => { try { await api("DELETE", `/favorites/${f.message}`); setCard(null); setList((l) => l?.filter((x) => x.id !== f.id)); unlove(f.message); } catch (e) { toast(message(e)); } };
  const copy = async (f: Favorite) => { try { await navigator.clipboard.writeText(readable(f.text)); setCopied(f.id); setTimeout(() => setCopied(""), 1800); } catch { toast("Przeglądarka nie pozwala kopiować. Zaznacz tekst i skopiuj go ręcznie."); } };
  const found = useMemo(() => { const w = plain(q.trim()); return w ? list?.filter((f) => plain(f.text).includes(w)) : list; }, [list, q]);
  const lucky = () => { if (!list?.length) return; const rest = list.length > 1 ? list.filter((f) => f.id !== card?.id) : list; feel.open(); setCard(rest[Math.floor(Math.random() * rest.length)]); };
  const Tools = ({ f }: { f: Favorite }) => <footer><small>{long(f.at)}</small>
    <button className="icon" aria-label="Pokaż rozmowę" title="Pokaż rozmowę" onClick={() => openTalk(f.conversation)}><MessageCircle size={17} /></button>
    <button className="icon" aria-label="Kopiuj" title="Kopiuj" onClick={() => void copy(f)}>{copied === f.id ? <Check size={17} /> : <Copy size={16} />}</button>
    <button className="icon love" data-on="true" aria-label="Usuń z ulubionych" title="Usuń z ulubionych" onClick={() => void drop(f)}><Heart size={17} fill="currentColor" /></button></footer>;
  return (
    <Page className="favorites place">
      <BackToMore />
      <Hero pic="ulubione" title="Ulubione" text="Odpowiedzi Luny, do których chcesz wracać. Zostają tutaj, nawet gdy usuniesz rozmowę.">
        {!!list?.length && <motion.button className="hero-go" whileTap={{ scale: 0.95 }} onClick={lucky}><Dices size={20} /> Wylosuj jedną</motion.button>}
      </Hero>
      {!list ? <Waiting rows={3} /> : !list.length ? <div className="blank"><Pluska size={170} act="serca" /><h2>Jeszcze nic tu nie ma</h2><p>Dotknij serduszka pod odpowiedzią Luny, a zapiszę ją w tym miejscu.</p><a className="primary" href="#rozmowa">Wróć do rozmowy</a></div> : <>
        {list.length > 3 && <label className="search"><Search size={20} /><input type="search" value={q} maxLength={60} aria-label="Szukaj w ulubionych" placeholder="Szukaj w ulubionych" onChange={(e) => setQ(e.target.value)} /></label>}
        {found && !found.length && <div className="blank"><Pluska size={130} act="lupa" /><h2>Nic nie znalazłam</h2><p>Spróbuj krótszego słowa.</p></div>}
        <ul className="pearls"><AnimatePresence initial={false}>{found?.map((f, i) => (
          <motion.li key={f.id} data-tone={i % 5} exit={{ opacity: 0, scale: 0.85 }} initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 170, damping: 20, delay: Math.min(i, 8) * 0.05 }}>
            <Heart className="pearl-mark" size={26} fill="currentColor" aria-hidden="true" /><div className="md"><Rich text={f.text} /></div><Tools f={f} />
          </motion.li>))}</AnimatePresence></ul></>}
      {card && <Modal title="Na dziś dla Ciebie" onClose={() => setCard(null)}><AnimatePresence mode="wait"><motion.article key={card.id} className="pearl-card" initial={{ opacity: 0, rotateY: 80, scale: 0.9 }} animate={{ opacity: 1, rotateY: 0, scale: 1 }} exit={{ opacity: 0, rotateY: -70 }} transition={{ type: "spring", stiffness: 160, damping: 18 }}><div className="md"><Rich text={card.text} /></div><Tools f={card} /></motion.article></AnimatePresence>
        {list!.length > 1 && <button className="primary big" onClick={lucky}><Dices size={19} /> Losuj dalej</button>}</Modal>}
    </Page>
  );
}
