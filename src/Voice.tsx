// Rozmowa głosowa: Luna słucha, myśli i odpowiada na głos. Mowę zamienia na tekst i czyta sama przeglądarka.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion } from "motion/react";
import { Mic, MicOff, X } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { bestVoice, bites, forEars, sentences } from "../shared/speech.ts";
import { Support, type useChat } from "./Chat.tsx";
import { Pluska } from "./Pluska.tsx";
import { Bubbles } from "./Scene.tsx";
import { VOICE_ERRORS, Speech, voiceReady, type Recognition } from "./useVoice.ts";
import { Gen } from "./ui.tsx";
import "./voice.css";

const synth = typeof speechSynthesis === "undefined" ? null : speechSynthesis;
export const talkReady = voiceReady && !!synth;
/** iPhone pozwala mówić tylko stronom, które odezwały się zaraz po dotknięciu. */
export const unlockTalk = () => { try { synth?.speak(new SpeechSynthesisUtterance(" ")); } catch { /* bez głosu zostaje tekst na ekranie */ } };
/** Po tylu milisekundach ciszy uznajemy, że ktoś skończył mówić. */
const HUSH = 1500;
const LABEL = { listen: "Słucham…", think: "Myślę…", speak: "Mówię", rest: "Pauza" } as const;
type Phase = keyof typeof LABEL;

export function VoiceTalk({ me, chat, onClose }: { me: Me; chat: ReturnType<typeof useChat>; onClose: () => void }) {
  const [phase, setPhase] = useState<Phase>("rest"), [heard, setHeard] = useState(""), [note, setNote] = useState(""), [mute, setMute] = useState(false), [round, setRound] = useState(0);
  const now = useRef(chat), live = useRef(true), step = useRef<Phase>("rest"), box = useRef<HTMLDialogElement>(null);
  const mic = useRef<Recognition | null>(null), hush = useRef(0), empty = useRef(0);
  const out = useRef({ on: false, raw: "", from: 0, left: 0, final: false, queue: [] as SpeechSynthesisUtterance[], quiet: 0 });
  now.current = chat;
  const go = (p: Phase) => { step.current = p; setPhase(p); };

  const deaf = () => { clearTimeout(hush.current); const r = mic.current; mic.current = null; if (r) { r.onend = r.onresult = r.onerror = null; r.abort(); } };
  const silence = () => { const o = out.current; o.on = false; for (const u of o.queue) u.onend = u.onerror = null; o.queue = []; o.left = 0; synth?.cancel(); };
  const rest = (why = "") => { deaf(); silence(); setNote(why); go("rest"); };

  const listen = () => {
    if (!live.current || !Speech) return;
    deaf(); silence(); setHeard(""); setNote(""); go("listen");
    const r = (mic.current = new Speech());
    let said = "";
    r.lang = "pl-PL"; r.interimResults = true;
    // Android w trybie ciągłym powtarza te same słowa, a sam kończy po ciszy.
    r.continuous = !/Android/i.test(navigator.userAgent);
    r.onresult = (e) => {
      said = Array.from(e.results, (x) => x[0].transcript.trim()).filter(Boolean).join(" ");
      setHeard(said); empty.current = 0;
      clearTimeout(hush.current);
      hush.current = window.setTimeout(() => { if (said) void answer(said); }, HUSH);
    };
    r.onerror = (e) => { if (VOICE_ERRORS[e.error]) rest(VOICE_ERRORS[e.error]); };
    r.onend = () => {
      if (mic.current !== r) return;
      mic.current = null;
      if (said) void answer(said);
      else if (++empty.current < 3) listen();
      else rest("Nic nie słyszę. Dotknij aksolotla, gdy zechcesz mówić dalej.");
    };
    try { r.start(); } catch { rest("Nie udało się włączyć mikrofonu."); }
  };
  const answer = async (said: string) => {
    if (step.current !== "listen") return;
    deaf(); go("think"); setRound((n) => n + 1);
    // Przerwana odpowiedź potrzebuje chwili, żeby się zamknąć.
    for (let i = 0; i < 30 && now.current.streaming; i++) await new Promise((r) => setTimeout(r, 100));
    if (!live.current || (step.current as Phase) !== "think") return;
    out.current = { on: true, raw: "", from: 0, left: 0, final: false, queue: [], quiet: 0 };
    const mine = out.current, failure = await now.current.send(said.charAt(0).toLocaleUpperCase("pl") + said.slice(1), { voice: true });
    if (!live.current || !mine.on || out.current !== mine) return;
    if (failure) { rest(failure); return; }
    // Ostatnie słowa trafiają na ekran chwilę po końcu odpowiedzi. Bez tego ostatnie zdanie byłoby przecięte w połowie.
    await new Promise((r) => setTimeout(r, 60));
    if (!live.current || !mine.on || out.current !== mine) return;
    const end = now.current.items.at(-1);
    mine.final = true; feed(end?.role === "assistant" ? end.content : "");
  };
  const done = () => {
    const o = out.current;
    if (!o.on || !o.final || o.left) return;
    // Przy numerach pomocy nie włączamy mikrofonu sami, żeby dało się spokojnie zadzwonić.
    if (now.current.items.at(-1)?.meta.support) { rest(); return; }
    if (!voice()) { rest("To urządzenie nie ma polskiego głosu, więc odpowiedź czeka na ekranie. Dotknij aksolotla, żeby mówić dalej."); return; }
    o.on = false; setTimeout(() => { if (live.current && step.current === "speak") listen(); }, 300);
  };
  const voice = () => (synth ? bestVoice(synth.getVoices()) : null);
  /** Dokłada nowe zdania do kolejki, zanim cała odpowiedź będzie gotowa. */
  const feed = (content: string) => {
    const o = out.current;
    if (!o.on) return;
    // Końcowa poprawka pisowni nie może kazać powtórzyć tego, co już powiedziane.
    if (content.startsWith(o.raw)) o.raw = content;
    const { ready, to } = sentences(o.raw, o.from, o.final);
    o.from = to;
    const v = voice();
    if (ready.length && step.current === "think") go("speak");
    if (v) for (const text of ready.flatMap((s) => bites(s))) {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = v; u.lang = v.lang; u.rate = 1.03; u.pitch = 1.04;
      o.left++; o.queue.push(u);
      u.onend = u.onerror = () => { if (out.current === o) { o.left--; o.queue = o.queue.filter((x) => x !== u); done(); } };
      synth!.speak(u);
    }
    if (o.final) done();
  };
  const last = chat.items.at(-1), said = last?.role === "assistant" ? last.content : "";
  useEffect(() => { if (chat.streaming) feed(said); }, [said, chat.streaming]);

  useEffect(() => {
    live.current = true; box.current?.showModal(); synth?.getVoices();
    const t = setTimeout(listen, 350), away = () => { if (document.hidden) rest("Pauza, bo ekran był schowany. Dotknij aksolotla, żeby wrócić."); };
    // Niektóre przeglądarki gubią zdarzenie końca mowy, więc co jakiś czas sprawdzamy ciszę.
    const watch = setInterval(() => { const o = out.current; if (!o.on || !o.left || synth?.speaking || synth?.pending) { o.quiet = 0; return; } if (++o.quiet > 5) { o.left = 0; o.queue = []; done(); } }, 500);
    document.addEventListener("visibilitychange", away);
    return () => { live.current = false; clearTimeout(t); clearInterval(watch); document.removeEventListener("visibilitychange", away); deaf(); silence(); };
  }, []);
  const tap = () => {
    empty.current = 0;
    if (phase === "listen") { if (heard) void answer(heard); else rest(); }
    else { if (chat.streaming) chat.stop(); listen(); }
  };
  const words = phase === "listen" ? heard : phase === "think" ? heard : last?.role === "assistant" ? forEars(last.content) : "";
  return createPortal(
    <dialog ref={box} className="voice" data-phase={phase} aria-label="Rozmowa głosowa" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <Bubbles count={12} />
      <button type="button" className="icon voice-x" aria-label="Zakończ rozmowę głosową" onClick={onClose}><X size={24} /></button>
      <div className="voice-mid">
        <p className="voice-state" role="status">{phase === "think" && <Gen size={26} />}{LABEL[phase]}</p>
        <motion.button type="button" className="voice-pet" whileTap={{ scale: 0.94 }} onClick={tap} aria-label={phase === "listen" ? "Skończ mówić" : phase === "rest" ? "Mów dalej" : "Przerwij i mów"}>
          <i /><i /><i /><Pluska size={240} act={phase === "listen" ? "slucha" : phase === "think" ? "mysli" : phase === "speak" ? (round % 2 ? "mowi" : "gestykuluje") : "macha"} />
        </motion.button>
        {!mute && <div className="voice-words" data-mine={phase === "listen" || phase === "think"}>{words || (phase === "listen" ? "Powiedz, co u Ciebie." : "")}</div>}
        {note && <p className="voice-note" role="alert">{note}</p>}
        {last?.role === "assistant" && last.meta.support && <Support kind={last.meta.support} minor={me.minor} />}
      </div>
      <footer>
        <button type="button" className="secondary" onClick={tap}>{phase === "listen" ? <><MicOff size={18} /> {heard ? "Wyślij" : "Pauza"}</> : <><Mic size={18} /> {phase === "rest" ? "Mów dalej" : "Przerwij"}</>}</button>
        <button type="button" className="secondary" aria-pressed={mute} onClick={() => setMute(!mute)}>{mute ? "Pokaż napisy" : "Ukryj napisy"}</button>
        <small>Mowę na tekst zamienia Twoja przeglądarka, zwykle przez serwery jej producenta. Nagrań nie zapisujemy, a sama rozmowa zostaje w historii jako tekst.</small>
      </footer>
    </dialog>, document.body);
}
