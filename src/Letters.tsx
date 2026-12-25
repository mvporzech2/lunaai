// Listy do siebie z kopertą oraz ulubione wiadomości.
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, Heart, Lock, MailOpen, MessageCircle, Send, Trash2 } from "lucide-react";
import Markdown from "react-markdown";
import type { Me } from "../shared/types.ts";
import { inMonths, LETTER_MAX, letterDays, type Favorite, type Letter } from "../shared/keep.ts";
import { api, message, today } from "./api.ts";
import { sure } from "./Ask.tsx";
import { Support } from "./Chat.tsx";
import { BackToMore } from "./More.tsx";
import { Pluska } from "./Pluska.tsx";
import { Modal, Page, useToast, Waiting } from "./ui.tsx";

const long = (d: string) => new Intl.DateTimeFormat("pl", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(d.slice(0, 10)));
const until = (d: string) => { const n = Math.round((Date.parse(d) - Date.parse(today())) / 86_400_000); const m = Math.round(n / 30.44); return n === 1 ? "już jutro" : n < 60 ? `za ${n} dni` : m === 12 ? "za rok" : `za ${m} ${m % 10 > 1 && m % 10 < 5 && (m % 100 < 12 || m % 100 > 14) ? "miesiące" : "miesięcy"}`; };
const WHEN = [[1, "Za miesiąc"], [6, "Za pół roku"], [12, "Za rok"]] as const;
const HINTS = ["Co jest dziś dla Ciebie ważne?", "Za co chcesz sobie podziękować?", "Czego życzysz sobie w dniu otwarcia?"];
/** Tekst wraca po blokadzie PIN-em i po zmianie zakładki, dopóki karta jest otwarta. */
let kept = "";
export const forgetLetter = () => { kept = ""; };

/** Koperta: open odchyla klapkę, a paper pokazuje kartkę wysuniętą ze środka. */
export const Envelope = ({ open = false, glow = false }: { open?: boolean; glow?: boolean }) => (
  <span className="env" data-open={open} data-glow={glow} aria-hidden="true"><i className="env-back" /><i className="env-paper"><s /><s /><s /></i><i className="env-front" /><i className="env-flap" /><i className="env-seal"><Heart size={15} fill="currentColor" /></i></span>
);

export function LettersPage({ me }: { me: Me }) {
  const toast = useToast(), span = letterDays(today());
  const [list, setList] = useState<Letter[]>(), [text, setText] = useState(kept), [when, setWhen] = useState<number | "day">(12), [day, setDay] = useState(""), [busy, setBusy] = useState(false), [sent, setSent] = useState<string | null>(null), [help, setHelp] = useState(false), [reading, setReading] = useState<Letter | null>(null);
  useEffect(() => { api<Letter[]>("GET", "/letters").then(setList, (e) => toast(message(e))); }, [toast]);
  useEffect(() => { kept = text; }, [text]);
  useEffect(() => { if (!sent) return; const t = setTimeout(() => setSent(null), 3400); return () => clearTimeout(t); }, [sent]);
  const openOn = when === "day" ? day : inMonths(today(), when);
  const send = async () => {
    setBusy(true);
    try { const r = await api<{ letters: Letter[]; support: boolean }>("POST", "/letters", { text, openOn }); setList(r.letters); setHelp(r.support); setText(""); if (!r.support) setSent(openOn); }
    catch (e) { toast(message(e)); }
    setBusy(false);
  };
  const remove = async (l: Letter) => { if (!await sure({ title: "Usunąć ten list?", what: `Napisany ${long(l.written)}`, text: l.opened ? "Zniknie na zawsze." : "Zniknie na zawsze, zanim zdążysz go otworzyć.", yes: "Usuń" })) return; try { setList(await api("DELETE", `/letters/${l.id}`)); } catch (e) { toast(message(e)); } };
  const ready = list?.filter((l) => l.ready && !l.opened) ?? [], waiting = list?.filter((l) => !l.ready) ?? [], read = list?.filter((l) => l.opened) ?? [];
  return (
    <Page className="letters">
      <BackToMore />
      <h1>Listy do siebie</h1>
      <p className="muted lead">Napisz dziś, przeczytaj za jakiś czas. Luna nie czyta tych listów, tylko pilnuje daty.</p>
      {help && <Support kind="crisis" minor={me.minor} />}
      <AnimatePresence>{ready.map((l) => (
        <motion.button key={l.id} className="letter-ready" layout initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }} whileTap={{ scale: 0.97 }} onClick={() => setReading(l)}>
          <Envelope glow /><span><b>Masz list od siebie</b><small>Napisany {long(l.written)}</small></span><em>Otwórz</em>
        </motion.button>))}</AnimatePresence>
      <form className="letter-paper" onSubmit={(e) => { e.preventDefault(); void send(); }}>
        <label htmlFor="letter-text">Cześć, {me.name}!</label>
        <textarea id="letter-text" rows={8} value={text} maxLength={LETTER_MAX} placeholder={HINTS.join("\n")} onChange={(e) => setText(e.target.value)} />
        <fieldset><legend>Kiedy chcesz go otworzyć?</legend>
          <div className="themes" role="radiogroup" aria-label="Data otwarcia">
            {WHEN.map(([n, label]) => <button type="button" key={n} role="radio" aria-checked={when === n} onClick={() => setWhen(n)}>{label}</button>)}
            <button type="button" role="radio" aria-checked={when === "day"} onClick={() => setWhen("day")}>Innego dnia</button>
          </div>
          {when === "day" && <input type="date" aria-label="Dzień otwarcia" required min={span.from} max={span.to} value={day} onChange={(e) => setDay(e.target.value)} />}
        </fieldset>
        <footer><small>{openOn ? `Wróci do Ciebie ${long(openOn)}.` : "Wybierz dzień."}</small><motion.button className="primary big" whileTap={{ scale: 0.96 }} disabled={busy || !text.trim() || !openOn}><Send size={18} /> Zaklej i wyślij</motion.button></footer>
      </form>
      {!list && <Waiting rows={2} />}
      {!!waiting.length && <section><h2>W drodze do Ciebie</h2><ul className="letter-list">{waiting.map((l) => (
        <motion.li key={l.id} layout><Envelope /><div><b>{long(l.openOn)}</b><small><Lock size={13} /> Otworzysz {until(l.openOn)}</small></div><button className="icon" aria-label={`Usuń list na ${long(l.openOn)}`} onClick={() => void remove(l)}><Trash2 size={16} /></button></motion.li>))}</ul></section>}
      {!!read.length && <section><h2>Przeczytane</h2><ul className="letter-list">{read.map((l) => (
        <motion.li key={l.id} layout><button className="letter-again" onClick={() => setReading(l)}><Envelope open /><div><b>List z {long(l.written)}</b><small><MailOpen size={13} /> Przeczytaj jeszcze raz</small></div></button><button className="icon" aria-label={`Usuń list z ${long(l.written)}`} onClick={() => void remove(l)}><Trash2 size={16} /></button></motion.li>))}</ul></section>}
      <AnimatePresence>{sent && (
        <motion.div className="letter-fly" role="status" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setSent(null)}>
          <motion.div initial={{ scale: 0.5, y: 60 }} animate={{ scale: [0.5, 1.15, 1.1, 0.5], y: [60, 0, 0, -420], x: [0, 0, 0, 160], rotate: [0, 0, -4, 16] }} transition={{ duration: 3, times: [0, 0.22, 0.6, 1], ease: "easeInOut" }}><Envelope glow /></motion.div>
          <motion.p initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>List wróci {long(sent)}</motion.p>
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
          <motion.article key="text" className="letter-text" initial={letter.opened ? false : { opacity: 0, y: 60, scaleY: 0.7 }} animate={{ opacity: 1, y: 0, scaleY: 1 }} transition={{ type: "spring", stiffness: 120, damping: 17 }}>{text}</motion.article>
        ) : (
          <motion.div key="env" className="letter-open" exit={{ opacity: 0, y: 40, transition: { duration: 0.25 } }}>
            <motion.div initial={{ y: -90, rotate: -12, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 130, damping: 12 }}><Envelope open={open} glow={!open} /></motion.div>
            <p>Napisany {long(letter.written)}</p>
            <button className="primary big" disabled={open} onClick={() => void go()}>Otwórz kopertę</button>
          </motion.div>
        )}
      </AnimatePresence>
    </Modal>
  );
}

// ---------- ulubione ----------
export function FavoritesPage({ openTalk, unlove }: { openTalk: (conversation: string) => void; unlove: (message: string) => void }) {
  const toast = useToast(), [list, setList] = useState<Favorite[]>(), [copied, setCopied] = useState("");
  useEffect(() => { api<Favorite[]>("GET", "/favorites").then(setList, (e) => toast(message(e))); }, [toast]);
  const drop = async (f: Favorite) => { try { await api("DELETE", `/favorites/${f.message}`); setList((l) => l?.filter((x) => x.id !== f.id)); unlove(f.message); } catch (e) { toast(message(e)); } };
  const copy = async (f: Favorite) => { try { await navigator.clipboard.writeText(f.text.replaceAll("**", "")); setCopied(f.id); setTimeout(() => setCopied(""), 1800); } catch { toast("Przeglądarka nie pozwala kopiować. Zaznacz tekst i skopiuj go ręcznie."); } };
  return (
    <Page className="favorites">
      <BackToMore />
      <h1>Ulubione</h1>
      <p className="muted lead">Odpowiedzi Luny, do których chcesz wracać. Zostają tutaj, nawet gdy usuniesz rozmowę.</p>
      {!list ? <Waiting rows={3} /> : !list.length ? <div className="blank"><Pluska size={150} act="serca" /><h2>Jeszcze nic tu nie ma</h2><p>Dotknij serduszka pod odpowiedzią Luny, a zapiszę ją w tym miejscu.</p><a className="primary" href="#rozmowa">Wróć do rozmowy</a></div> : (
        <ul className="fav-wall"><AnimatePresence initial={false}>{list.map((f, i) => (
          <motion.li key={f.id} data-tone={i % 4} exit={{ opacity: 0, scale: 0.85 }} initial={{ opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 170, damping: 20, delay: Math.min(i, 8) * 0.05 }}>
            <div className="md"><Markdown components={{ a: (p) => <a href={p.href} target="_blank" rel="noreferrer">{p.children}</a>, img: () => null }}>{f.text}</Markdown></div>
            <footer><small>{long(f.at)}</small>
              <button className="icon" aria-label="Pokaż rozmowę" title="Pokaż rozmowę" onClick={() => openTalk(f.conversation)}><MessageCircle size={17} /></button>
              <button className="icon" aria-label="Kopiuj" title="Kopiuj" onClick={() => void copy(f)}>{copied === f.id ? <Check size={17} /> : <Copy size={16} />}</button>
              <button className="icon love" data-on="true" aria-label="Usuń z ulubionych" title="Usuń z ulubionych" onClick={() => void drop(f)}><Heart size={17} fill="currentColor" /></button></footer>
          </motion.li>))}</AnimatePresence></ul>)}
    </Page>
  );
}
