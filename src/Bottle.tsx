// List w butelce. BottlePage to pisanie i lista wysłanych, FoundBottle to strona odbiorcy: bez konta i bez logowania.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Copy, Flag, MailOpen, Send, Share2, Trash2, Waves as WavesIcon } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { BOTTLE_DAYS, BOTTLE_MAX, bottleTrouble, SIGN_MAX, type Afloat, type Bottle, type Uncorked } from "../shared/bottle.ts";
import type { Paper } from "../shared/keep.ts";
import { api, message } from "./api.ts";
import { sure } from "./Ask.tsx";
import { Support } from "./Chat.tsx";
import { feel } from "./feel.ts";
import { Hero } from "./Hero.tsx";
import { PaperTiles } from "./Letters.tsx";
import { BackToMore } from "./More.tsx";
import { Pluska } from "./Pluska.tsx";
import { Scenery } from "./Scenery.tsx";
import { Gen, Logo, Modal, Page, useToast, Waiting } from "./ui.tsx";

const day = (d: string) => new Intl.DateTimeFormat("pl", { day: "numeric", month: "long", year: "numeric" }).format(new Date(d));
const linkOf = (id: string) => `${location.origin}/#butelka=${id}`;
/** Szkic wraca po zmianie zakładki, dopóki karta jest otwarta. */
let kept = { text: "", sign: "" };
export const forgetBottle = () => { kept = { text: "", sign: "" }; };

/** Butelka z listem w środku. open: korek wyskoczył, kartka już wyjęta. */
export const BottleArt = ({ paper = "krem", open = false, size = 200 }: { paper?: Paper; open?: boolean; size?: number }) => (
  <svg className="bottle" data-paper={paper} data-open={open} viewBox="0 0 120 200" width={size * 0.6} height={size} aria-hidden="true">
    <g className="bottle-note"><rect x="40" y="82" width="40" height="92" rx="9" fill="var(--sheet)" /><path d="M48 98H72M48 110H72M48 146H72M48 158H64" stroke="var(--sheet-line)" strokeWidth="3.5" strokeLinecap="round" /><rect x="38" y="120" width="44" height="13" rx="4" fill="#e8574a" /><path d="M60 137C48 128 52 117 60 123C68 117 72 128 60 137Z" fill="#fff" /></g>
    <path d="M48 28H72V56C72 66 98 72 98 96V172C98 184 90 192 78 192H42C30 192 22 184 22 172V96C22 72 48 66 48 56Z" fill="#bdf0ea" fillOpacity=".42" stroke="#fff" strokeOpacity=".95" strokeWidth="4" strokeLinejoin="round" />
    <path d="M34 100C34 88 44 84 48 80M34 112V150" stroke="#fff" strokeWidth="6" strokeLinecap="round" opacity=".85" /><rect x="43" y="25" width="34" height="11" rx="5.5" fill="#dff8f4" stroke="#fff" strokeWidth="3" />
    <g className="bottle-cork"><path d="M49 6H71L69 30H51Z" fill="#d79c64" /><path d="M55 12H58M63 17H66M57 23H60" stroke="#a86f3c" strokeWidth="3" strokeLinecap="round" /></g>
  </svg>
);

export function BottlePage({ me }: { me: Me }) {
  const toast = useToast();
  const [list, setList] = useState<Bottle[]>(), [text, setText] = useState(kept.text), [sign, setSign] = useState(kept.sign || me.name), [paper, setPaper] = useState<Paper>("morze"), [busy, setBusy] = useState(false), [done, setDone] = useState<string | null>(null), [help, setHelp] = useState(false), [show, setShow] = useState<Bottle | null>(null);
  useEffect(() => { api<Bottle[]>("GET", "/bottles").then(setList, (e) => toast(message(e))); }, [toast]);
  useEffect(() => { kept = { text, sign }; }, [text, sign]);
  const trouble = bottleTrouble(`${text}\n${sign}`, me.minor);
  const send = async () => {
    setBusy(true); setHelp(false);
    try { const r = await api<{ bottles: Bottle[]; id: string; support: boolean }>("POST", "/bottles", { text, sign, paper }); setList(r.bottles); setHelp(r.support); setText(""); setDone(r.id); feel.done(); }
    catch (e) { toast(message(e)); }
    setBusy(false);
  };
  const sink = async (b: Bottle) => { if (!await sure({ title: "Zatopić tę butelkę?", what: b.text.slice(0, 80), text: "Link przestanie działać od razu, także u osoby, która już go ma.", yes: "Zatop" })) return; try { setList(await api("DELETE", `/bottles/${b.id}`)); } catch (e) { toast(message(e)); } };
  return (
    <Page className="bottles place">
      <BackToMore />
      <Hero pic="butelka" title="List w butelce" text="Napisz do kogoś, zakorkuj i wyślij link. Ta osoba otworzy list od razu, bez zakładania konta." />
      {help && <Support kind="crisis" minor={me.minor} />}
      <div className="desk">
        <form className="sheet" data-paper={paper} onSubmit={(e) => { e.preventDefault(); void send(); }}>
          <label htmlFor="bottle-text">Do Ciebie, z daleka</label>
          <textarea id="bottle-text" rows={8} value={text} maxLength={BOTTLE_MAX} placeholder="Napisz coś miłego, zabawnego albo ważnego." onChange={(e) => setText(e.target.value)} />
          <label className="sheet-sign">Podpis<input value={sign} maxLength={SIGN_MAX} placeholder="Może zostać pusty" onChange={(e) => setSign(e.target.value)} /></label>
          <footer><small role="status">{trouble || `${text.length} z ${BOTTLE_MAX} znaków`}</small><motion.button className="primary big" whileTap={{ scale: 0.96 }} disabled={busy || !text.trim() || !!trouble}>{busy ? <Gen /> : <Send size={18} />} {busy ? "Korkuję…" : "Wrzuć do butelki"}</motion.button></footer>
        </form>
        <aside className="desk-side">
          <section className="bottle-peek"><BottleArt paper={paper} size={210} /><Pluska size={130} act="macha" /></section>
          <section><h2>Papeteria</h2><PaperTiles value={paper} onPick={setPaper} /></section>
          <p className="muted">List przeczyta każdy, kto ma link, więc nie wpisuj haseł ani adresów. Może go też zobaczyć administrator Luny. Przed wysłaniem sprawdzam, czy nikogo nie skrzywdzi. Butelka pływa {BOTTLE_DAYS} dni.</p>
        </aside>
      </div>
      {!list ? <Waiting rows={2} /> : !!list.length && <section><h2>Twoje butelki</h2><ul className="fleet">{list.map((b, i) => (
        <motion.li key={b.id} layout data-opened={!!b.opened} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 200, damping: 20, delay: Math.min(i, 8) * 0.04 }}>
          <button className="fleet-read" onClick={() => setShow(b)}><BottleArt paper={b.paper} open={!!b.opened} size={96} /><span><b>{b.text.slice(0, 70)}{b.text.length > 70 && "…"}</b><small>{b.opened ? <><MailOpen size={14} /> Otwarta {day(b.opened)}</> : <><WavesIcon size={14} /> Płynie od {day(b.sent)}</>}</small></span></button>
          <footer><Share id={b.id} small /><button className="icon" aria-label="Zatop butelkę" title="Zatop butelkę" onClick={() => void sink(b)}><Trash2 size={17} /></button></footer>
        </motion.li>))}</ul></section>}
      {show && <Modal title="Twój list" onClose={() => setShow(null)}><article className="letter-text" data-paper={show.paper}>{show.text}{show.sign && <em>{show.sign}</em>}</article><p className="muted">Link działa do {day(show.until)}.</p></Modal>}
      {done && <Modal title="Butelka gotowa" onClose={() => setDone(null)}><div className="bottle-done">
        <motion.div initial={{ y: -120, rotate: -30, opacity: 0 }} animate={{ y: 0, rotate: 12, opacity: 1 }} transition={{ type: "spring", stiffness: 90, damping: 9 }}><BottleArt paper={list?.find((b) => b.id === done)?.paper} size={190} /></motion.div>
        <p>Wyślij ten link osobie, do której piszesz.</p><input readOnly aria-label="Link do butelki" value={linkOf(done)} onFocus={(e) => e.currentTarget.select()} /><Share id={done} /></div></Modal>}
    </Page>
  );
}
function Share({ id, small = false }: { id: string; small?: boolean }) {
  const toast = useToast(), [copied, setCopied] = useState(false), can = typeof navigator.share === "function";
  const copy = async () => { try { await navigator.clipboard.writeText(linkOf(id)); setCopied(true); feel.tick(); setTimeout(() => setCopied(false), 2200); } catch { toast("Przeglądarka nie pozwala kopiować. Zaznacz link i skopiuj go ręcznie."); } };
  return <div className="share" data-small={small}><button className={small ? "secondary" : "primary big"} onClick={() => void copy()}>{copied ? <><Check size={17} /> Skopiowany</> : <><Copy size={17} /> Kopiuj link</>}</button>
    {can && <button className="secondary" aria-label="Udostępnij" onClick={() => { navigator.share({ title: "List w butelce", text: "Mam dla Ciebie list w butelce.", url: linkOf(id) }).catch(() => {}); }}><Share2 size={17} />{!small && " Wyślij"}</button>}</div>;
}

/** Strona odbiorcy. own: ktoś chce napisać własną butelkę. */
export function FoundBottle({ id, onClose }: { id: string; onClose: (own: boolean) => void }) {
  const toast = useToast(), [seen, setSeen] = useState<Afloat>(), [letter, setLetter] = useState<Uncorked>(), [step, setStep] = useState<"sea" | "pop" | "read">("sea"), [gone, setGone] = useState(""), timer = useRef(0);
  useEffect(() => { setSeen(undefined); setLetter(undefined); setStep("sea"); setGone(""); api<Afloat>("POST", "/bottle/peek", { id }).then(setSeen, (e) => setGone(message(e))); return () => clearTimeout(timer.current); }, [id]);
  const open = async () => {
    if (step !== "sea") return;
    setStep("pop"); feel.open();
    try { const l = await api<Uncorked>("POST", "/bottle/open", { id }); setLetter(l); timer.current = window.setTimeout(() => { setStep("read"); feel.done(); }, 1300); }
    catch (e) { setStep("sea"); toast(message(e)); }
  };
  const report = async () => { if (!await sure({ title: "Zgłosić ten list?", text: "Zniknie od razu, a link przestanie działać. Nadawca nie dowie się, że to Ty.", yes: "Zgłoś", icon: <Flag size={34} /> })) return; try { await api("POST", "/bottle/report", { id }); setGone("Dziękuję. Ten list już nikomu się nie pokaże."); } catch (e) { toast(message(e)); } };
  return (
    <div className="found" data-step={step}>
      <Scenery id="zachod" />
      <a className="found-logo" href="#" onClick={(e) => { e.preventDefault(); onClose(false); }}><Logo size={34} /> luna</a>
      <AnimatePresence mode="wait">
        {gone ? <motion.main key="gone" className="found-gone" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}><Pluska size={190} act="lupa" /><h1>Tu już nic nie pływa</h1><p>{gone}</p><button className="primary big" onClick={() => onClose(true)}>Napisz własny list</button></motion.main>
          : !seen ? <motion.main key="wait" exit={{ opacity: 0 }}><Gen size={96} /></motion.main>
          : step !== "read" ? (
            <motion.main key="sea" exit={{ opacity: 0, scale: 0.94 }}>
              <motion.div className="found-say" initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }}><h1>Ktoś przysyła Ci list w butelce</h1><p>{seen.sign ? `Od: ${seen.sign}` : "Bez podpisu"}, {day(seen.sent)}</p></motion.div>
              <motion.button className="found-bottle" aria-label="Otwórz butelkę" initial={{ y: 220, rotate: -40, opacity: 0 }} animate={{ y: 0, rotate: step === "pop" ? 0 : 14, opacity: 1 }} transition={{ type: "spring", stiffness: 60, damping: 11 }} whileHover={{ scale: 1.04 }} whileTap={{ scale: 0.95 }} onClick={() => void open()}><BottleArt paper={seen.paper} open={step === "pop"} size={310} /></motion.button>
              <button className="primary big" disabled={step === "pop"} onClick={() => void open()}>{step === "pop" ? "Wyjmuję korek…" : "Wyjmij korek"}</button>
              <div className="found-pet"><Pluska size={140} wear={seen.wear} act={step === "pop" ? "zdziwienie" : "macha"} /></div>
            </motion.main>)
          : letter && (
            <motion.main key="read" className="found-read">
              <motion.article className="letter-text" data-paper={letter.paper} initial={{ opacity: 0, y: 160, scaleY: 0.3 }} animate={{ opacity: 1, y: 0, scaleY: 1 }} transition={{ type: "spring", stiffness: 80, damping: 14 }}>{letter.text}{letter.sign && <em>{letter.sign}</em>}</motion.article>
              <div className="found-pet"><Pluska size={130} wear={letter.wear} act="serca" /></div>
              {letter.worry && <p className="found-worry">Ten list brzmi smutno. Jeśli martwisz się o tę osobę, odezwij się do niej jak najszybciej. Gdy ktoś jest w niebezpieczeństwie, dzwoń pod <a href="tel:112">112</a>. Bezpłatne wsparcie: <a href="tel:116111">116 111</a> dla dzieci i młodzieży, <a href="tel:116123">116 123</a> dla dorosłych.</p>}
              <div className="found-go"><button className="primary big" onClick={() => onClose(true)}>Wyślij własną butelkę</button><button className="found-flag" onClick={() => void report()}><Flag size={15} /> Zgłoś ten list</button></div>
            </motion.main>)}
      </AnimatePresence>
    </div>
  );
}
