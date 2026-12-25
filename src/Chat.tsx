import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowUp, AudioLines, Check, CloudRain, Copy, Lightbulb, ListChecks, Scale, Smile, Target, Theater, Heart, ImagePlus, Mail, Sparkles, Waves, CalendarHeart, CalendarCheck, Gift, HeartPulse, History, MessageCircleHeart, Mic, NotebookPen, Palette, Phone, Plus, Square, Trash2, UserRound, X } from "lucide-react";
import type { ChatAction, ChatMeta, Conversation, Me, Message, SupportKind } from "../shared/types.ts";
import type { Card, Today } from "../shared/life.ts";
import { readable } from "../shared/blocks.ts";
import { MODE_IDS, MODES, type Mode } from "../shared/modes.ts";
import { api, ApiError, message, streamChat } from "./api.ts";
import { feel } from "./feel.ts";
import { PlanUnder, tickStep } from "./Plans.tsx";
import { Rich } from "./Rich.tsx";
import { talkReady, unlockTalk, VoiceTalk } from "./Voice.tsx";
import { MoodPicker } from "./Mood.tsx";
import { shrink } from "./picture.ts";
import { useVoice, voiceReady } from "./useVoice.ts";
import { Gen, Logo, Orb, Page, useToast, warmGen } from "./ui.tsx";
import { sure } from "./Ask.tsx";
import { Buddy, SittingBuddy } from "./Buddy.tsx";

type Item = { key: string; /** Numer na serwerze, potrzebny do ulubionych. */ id?: string; role: "user" | "assistant"; content: string; meta: ChatMeta; /** Zdjęcie widoczne od razu po wysłaniu, zanim trafi na serwer. */ photo?: string };

// Blokada PIN-em chowa całą aplikację, więc napisany tekst i otwarta rozmowa czekają tutaj.
let kept: { draft: string; current: string | null; mode?: Mode } = { draft: "", current: null };
export const forgetDraft = () => { kept = { draft: "", current: null }; };

export function useChat(refreshMe: () => void) {
  const toast = useToast();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [current, setCurrent] = useState<string | null>(kept.current);
  const [items, setItems] = useState<Item[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [draft, setDraft] = useState(kept.draft);
  const [photo, setPhoto] = useState<string | null>(null), /** Zdjęcie zadania do wytłumaczenia. */ [task, setTask] = useState(false);
  const [fresh, setFresh] = useState<Mode | undefined>(kept.mode);
  // Nowa rozmowa pojawia się na liście dopiero po odpowiedzi, a do tego czasu tryb pamiętamy tutaj.
  const known = conversations.find((c) => c.id === current), mode = known ? known.mode : fresh;
  const [version, setVersion] = useState(0);
  const [loved, setLoved] = useState<ReadonlySet<string>>(new Set());
  const abort = useRef<AbortController>(null);
  const opening = useRef(0);

  const reload = useCallback(() => api<Conversation[]>("GET", "/conversations").then(setConversations, (e) => toast(message(e))), [toast]);
  useEffect(() => { void reload(); return () => abort.current?.abort(); }, [reload]);

  const typing = !!draft.trim();
  useEffect(() => { if (typing) warmGen(); }, [typing]);
  useEffect(() => { api<string[]>("GET", "/favorites/ids").then((l) => setLoved(new Set(l)), () => {}); }, []);
  const mark = (id: string, on: boolean) => setLoved((s) => { const next = new Set(s); if (on) next.add(id); else next.delete(id); return next; });
  const love = async (id: string) => {
    const on = !loved.has(id);
    mark(id, on);
    try { await api(on ? "PUT" : "DELETE", `/favorites/${id}`); if (on) toast("Zapisane w Ulubionych."); } catch (e) { mark(id, !on); toast(message(e)); }
  };

  useEffect(() => { kept = { draft, current, mode: fresh }; }, [draft, current, fresh]);
  useEffect(() => { if (kept.current) void open(kept.current); }, []);

  const open = async (id: string | null) => {
    if (streaming) { toast("Poczekaj na koniec odpowiedzi albo ją zatrzymaj."); return; }
    const ticket = ++opening.current;
    if (id == null) { setCurrent(null); setItems([]); setFresh(undefined); return; }
    try {
      const list = await api<Message[]>("GET", `/conversations/${id}`);
      if (ticket !== opening.current) return;
      setCurrent(id);
      setItems(list.map((m) => ({ key: `m${m.id}`, id: m.id, role: m.role, content: m.content, meta: m.meta })));
    } catch (e) { toast(message(e)); }
  };
  const remove = async (id: string) => {
    if (streaming && id === current) { toast("Najpierw zatrzymaj odpowiedź."); return; }
    try {
      await api("DELETE", `/conversations/${id}`);
      if (id === current) void open(null);
      void reload();
    } catch (e) { toast(message(e)); }
  };

  const setMode = async (m?: Mode) => {
    setFresh(m);
    if (!current) return;
    setConversations((l) => l.map((c) => (c.id === current ? { ...c, mode: m } : c)));
    try { await api("PUT", `/conversations/${current}/mode`, { mode: m ?? null }); } catch (e) { toast(message(e)); void reload(); }
  };
  /** Zaznaczenia w blokach zostają przy wiadomości, więc po powrocie do rozmowy nic nie ginie. */
  const tick = (id: string, block: number, picked: number[]) => {
    setItems((l) => l.map((i) => (i.id === id ? { ...i, meta: { ...i.meta, ticks: { ...i.meta.ticks, [block]: picked } } } : i)));
    api("PUT", `/messages/${id}/ticks`, { block, picked }).catch((e) => toast(message(e)));
  };
  /** Oddaje opis błędu albo pusty tekst. */
  const send = async (text: string, how: { voice?: boolean } = {}): Promise<string> => {
    const homework = !!photo && task;
    text = text.trim() || (homework ? "Wytłumacz mi to zadanie krok po kroku" : photo ? "Zobacz to zdjęcie" : "");
    const picture = how.voice ? null : photo;
    if (!text || streaming) return "";
    opening.current++;
    const key = `n${Date.now()}`;
    const reply: Item = { key: `${key}a`, role: "assistant", content: "", meta: {} };
    const update = (change: (i: Item) => Item) => setItems((list) => list.map((i) => (i.key === reply.key ? change(i) : i)));
    if (!how.voice) { feel.send(); setDraft(""); setPhoto(null); setTask(false); }
    setStreaming(true);
    setItems((list) => [...list, { key, role: "user", content: text, meta: {}, ...(picture && { photo: picture }) }, reply]);
    const controller = (abort.current = new AbortController());
    let got = false, refused = false, failure = "", changed = false, profile = false;
    try {
      await streamChat(current, text, { ...(picture && { photo: picture }), ...(picture && homework && { task: true }), ...(!current && mode && { mode }), ...(how.voice && { voice: true }) }, controller.signal, (e) => {
        if (e.type === "start") setCurrent(e.data.conversationId);
        else if (e.type === "text") { got = true; update((i) => ({ ...i, content: i.content + e.data })); }
        else if (e.type === "fix") update((i) => ({ ...i, content: e.data }));
        else if (e.type === "action") { got = changed = true; profile ||= e.data.kind === "profile" || e.data.kind === "look"; update((i) => ({ ...i, meta: { ...i.meta, actions: [...(i.meta.actions ?? []), e.data] } })); }
        else if (e.type === "support") { got = true; update((i) => ({ ...i, meta: { ...i.meta, support: e.data } })); }
        else if (e.type === "done" && e.data) { const id = e.data; update((i) => ({ ...i, id })); }
        else if (e.type === "error") failure = e.data;
      });
    } catch (e) { if (!controller.signal.aborted) { failure = message(e); refused = e instanceof ApiError && e.status === 422; } }
    if (failure || !got) {
      // Serwer nie zachowuje wiadomości bez odpowiedzi, więc oddajemy tekst do pola.
      setItems((list) => list.filter((i) => i.key !== key && i.key !== reply.key));
      if (!how.voice) setDraft((d) => d || text);
      // Odrzuconego zdjęcia nie proponujemy drugi raz, bo skończyłoby się tak samo.
      if (picture && !refused) { setPhoto((p) => p ?? picture); setTask(homework); }
      if (current == null) setCurrent(null);
      if (failure && !how.voice) toast(failure);
    } else if (!how.voice) feel.reply();
    setStreaming(false);
    if (changed) setVersion((v) => v + 1);
    if (profile) refreshMe();
    void reload();
    return failure;
  };
  const refresh = () => { setVersion((v) => v + 1); void reload(); };
  return { refresh, loved, love, unlove: (id: string) => mark(id, false), conversations, current, items, streaming, draft, setDraft, photo, setPhoto, task, setTask, mode, setMode, tick, version, open, remove, send, stop: () => abort.current?.abort() };
}
type ChatState = ReturnType<typeof useChat>;

const ICONS: Record<ChatAction["kind"], typeof NotebookPen> = { note: NotebookPen, person: UserRound, health: HeartPulse, profile: UserRound, look: Palette, date: CalendarHeart, plan: CalendarCheck, calm: Waves, todo: ListChecks, goal: Target, mood: Smile };
const PLACES: Partial<Record<ChatAction["kind"], string>> = { health: "#zdrowie", profile: "#profil", calm: "#spokoj", plan: "#rozmowa", todo: "#plany", goal: "#cele", mood: "#dziennik" };
const MODE_PIC: Record<Mode, typeof NotebookPen> = { vent: CloudRain, storm: Lightbulb, decide: Scale, rehearse: Theater };
const END_REHEARSAL = "Zakończmy próbę. Co wychodzi mi dobrze, a co mogę powiedzieć inaczej?";

/** ready: dane przyszły z serwera, więc wiadomo, czy pytać o nastrój. */
export type Day = Today & { ready?: boolean };
/** Karty na dziś: sprawy, do których Luna wraca, plany, ważne daty i okres. */
function Cards({ day, setDay, chat, ask }: { day: Day; setDay: (d: Day) => void; chat: ChatState; ask: (t: string) => void }) {
  const toast = useToast();
  const drop = (c: Card) => setDay({ ...day, cards: day.cards.filter((x) => x !== c) });
  const answer = async (c: Card) => {
    try { const { conversationId } = await api<{ conversationId: string }>("POST", `/follow-ups/${c.id}/open`); drop(c); await chat.open(conversationId); chat.refresh(); } catch (e) { toast(message(e)); }
  };
  const finish = async (c: Extract<Card, { kind: "task" }>) => { feel.done(); drop(c); try { await tickStep(c.id, c.step, true); } catch (e) { toast(message(e)); } };
  const dismiss = async (c: Card) => { drop(c); try { await api("DELETE", `/follow-ups/${c.id}`); } catch (e) { toast(message(e)); } };
  return (
    <ul className="cards">
      <AnimatePresence initial={false}>
        {day.cards.map((c) => (
          <motion.li key={c.id} layout data-kind={c.kind} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}>
            {c.kind === "ask" ? <MessageCircleHeart size={20} /> : c.kind === "plan" ? <CalendarCheck size={20} /> : c.kind === "date" ? <Gift size={20} /> : c.kind === "letter" ? <Mail size={20} /> : c.kind === "year" ? <Sparkles size={20} /> : c.kind === "task" ? <ListChecks size={20} /> : <HeartPulse size={20} />}
            <p>{c.kind === "task" ? <a href="#plany">{c.text}</a> : c.text}</p>
            {c.kind === "task" && <button className="card-tick" aria-label={`Zrobione: ${c.text}`} title="Zrobione" onClick={() => void finish(c)}><Check size={19} /></button>}
            {c.kind === "ask" && <button className="card-go" onClick={() => void answer(c)}>Opowiedz</button>}
            {c.kind === "date" && <button className="card-go" onClick={() => ask(c.draft)}>Pomóż mi</button>}
            {c.kind === "letter" && <a className="card-go" href="#listy">Otwórz</a>}
            {c.kind === "year" && <a className="card-go" href="#rok">Zobacz</a>}
            {c.kind === "period" && <a className="card-go" href="#zdrowie">Kalendarz</a>}
            {(c.kind === "ask" || c.kind === "plan") && <button className="icon" aria-label={`Usuń: ${c.text}`} onClick={() => void dismiss(c)}><X size={17} /></button>}
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}

export function Chat({ me, chat, day, setDay, ask }: { me: Me; chat: ChatState; day: Day; setDay: (d: Day) => void; ask: (t: string) => void }) {
  const toast = useToast();
  const voice = useVoice(chat.setDraft, toast);
  const [moodSaved, setMoodSaved] = useState(false);
  const [drawer, setDrawer] = useState(false), [talking, setTalking] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const pinned = useRef(true), [low, setLow] = useState(true);
  const buddy = me.style.buddy, empty = chat.items.length === 0;

  useEffect(() => {
    const el = input.current!;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [chat.draft]);
  // Trzymamy się dołu, dopóki ktoś sam nie przewinie w górę. Pusty ekran powitania czytamy od góry.
  useEffect(() => {
    const el = scroller.current!;
    const watch = new ResizeObserver(() => { if (pinned.current && !el.querySelector(".empty")) el.scrollTop = el.scrollHeight; });
    watch.observe(el.firstElementChild!);
    return () => watch.disconnect();
  }, []);
  useEffect(() => { pinned.current = true; setLow(true); }, [chat.current]);

  const starters = [
    "Chcę opowiedzieć, jak minął mi dzień",
    ...(me.hasHealth ? ["Dostałam okresu 2 dni temu"] : ["Pomóż mi ustalić cel na ten miesiąc"]),
  ];
  const file = useRef<HTMLInputElement>(null);
  const pickPhoto = (task: boolean) => { chat.setTask(task); file.current?.click(); };
  const attach = async (f?: File | null) => { if (!f) return; try { chat.setPhoto(await shrink(f)); input.current?.focus(); } catch (e) { toast(message(e)); } };
  const submit = () => { voice.cancel(); pinned.current = true; void chat.send(chat.draft); };
  const list = (
    <>
      <button className="new-chat" onClick={() => { void chat.open(null); setDrawer(false); input.current?.focus(); }}><Plus size={18} /> Nowa rozmowa</button>
      <ul>
        <AnimatePresence initial={false}>
          {chat.conversations.map((c) => (
            <motion.li key={c.id} layout="position" initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -14 }} data-active={c.id === chat.current}>
              <button onClick={() => { void chat.open(c.id); setDrawer(false); }}>{c.title}</button>
              <button className="icon" aria-label={`Usuń rozmowę: ${c.title}`} onClick={async () => { if (await sure({ title: "Usunąć tę rozmowę?", what: c.title, text: "Zniknie na zawsze. Notatki w Informacjach i ulubione wiadomości zostaną.", yes: "Usuń" })) void chat.remove(c.id); }}><Trash2 size={16} /></button>
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
    </>
  );

  return (
    <Page className="chat">
      <aside className="history" aria-label="Rozmowy">{list}</aside>
      <AnimatePresence>
        {drawer && (
          <motion.div className="drawer-back" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)}>
            <motion.aside className="history drawer" aria-label="Rozmowy" initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} onClick={(e) => e.stopPropagation()}>
              <button className="icon close" aria-label="Zamknij listę rozmów" onClick={() => setDrawer(false)}><X size={20} /></button>{list}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
      <section className="talk">
        <button className="icon history-open" aria-label="Pokaż rozmowy" onClick={() => setDrawer(true)}><History size={20} /></button>
        <div className="scroller" ref={scroller} onScroll={(e) => { const el = e.currentTarget; pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; setLow(pinned.current); }}>
          <div className="thread" data-buddy={buddy && !empty}>
            {empty ? (
              <motion.div className="empty" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
                {buddy ? <Buddy chat={chat} size={138} /> : <Logo size={104} />}
                <h1>Cześć, {me.name}</h1>
                <p>{me.minor ? "Fajnie, że jesteś. Możesz pisać o wszystkim, spokojnie i po swojemu." : "O czym dziś porozmawiamy?"}</p>
                <Cards day={day} setDay={setDay} chat={chat} ask={ask} />
                {day.ready && (moodSaved ? <p className="mood-saved" role="status">Nastrój zapisany. <a href="#dziennik">Zobacz w Dzienniku</a></p> : !day.mood && <div className="quick-mood"><p className="muted">Jak się dziś czujesz?</p><MoodPicker compact mood={null} onSaved={(all) => { setMoodSaved(true); setDay({ ...day, mood: all.at(-1) ?? null }); }} /></div>)}
                <div className="starters">
                  {starters.map((s, i) => (
                    <motion.button key={s} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 150, damping: 20, delay: 0.12 + i * 0.07 }}
                      whileTap={{ scale: 0.97 }} onClick={() => { chat.setDraft(s); input.current?.focus(); }}>{s}</motion.button>
                  ))}
                  <motion.button initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.26 }} whileTap={{ scale: 0.97 }} onClick={() => pickPhoto(true)}>Wytłumacz mi zadanie ze zdjęcia</motion.button>
                </div>
                <div className="modes"><p className="muted" id="modes">Jak chcesz porozmawiać?</p>
                  <div role="radiogroup" aria-labelledby="modes">{MODE_IDS.map((m) => { const Icon = MODE_PIC[m], on = chat.mode === m; return (
                    <motion.button key={m} role="radio" aria-checked={on} whileTap={{ scale: 0.96 }} onClick={() => { feel.pop(MODE_IDS.indexOf(m)); void chat.setMode(on ? undefined : m); if (!on) input.current?.focus(); }}><Icon size={22} /><b>{MODES[m].label}</b><small>{MODES[m].text}</small></motion.button>); })}</div>
                </div>
              </motion.div>
            ) : chat.items.map((i, n) => <Bubble key={i.key} item={i} minor={me.minor} live={chat.streaming && n === chat.items.length - 1} loved={!!i.id && chat.loved.has(i.id)} love={chat.love} tick={chat.tick} />)}
          </div>
        </div>
        <form className="composer" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <SittingBuddy chat={chat} show={buddy && !empty && low && !chat.photo} />
          {!empty && chat.mode && <div className="mode-now"><span>{MODES[chat.mode].label}<button type="button" className="icon" aria-label={`Wyłącz tryb: ${MODES[chat.mode].label}`} onClick={() => void chat.setMode()}><X size={16} /></button></span>
            {chat.mode === "rehearse" && !chat.streaming && chat.items.length > 3 && <button type="button" onClick={() => { pinned.current = true; void chat.send(END_REHEARSAL); }}>Zakończ próbę</button>}</div>}
          <AnimatePresence>{chat.photo && <motion.div className="photo-next" initial={{ opacity: 0, scale: 0.8, height: 0 }} animate={{ opacity: 1, scale: 1, height: "auto" }} exit={{ opacity: 0, scale: 0.8, height: 0 }}><img src={chat.photo} alt="Zdjęcie do wysłania" /><button type="button" className="icon" aria-label="Usuń zdjęcie" onClick={() => chat.setPhoto(null)}><X size={16} /></button><div><label className="check"><input type="checkbox" checked={chat.task} onChange={(e) => chat.setTask(e.target.checked)} /><span>To zadanie, wytłumacz krok po kroku</span></label><small>Zdjęcie zniknie po 30 dniach. Nie wysyłaj dokumentów ani zdjęć innych osób bez ich zgody.</small></div></motion.div>}</AnimatePresence>
          <div className="composer-box">
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => { void attach(e.target.files?.[0]); e.target.value = ""; }} />
            <motion.button type="button" className="mic" aria-label="Dodaj zdjęcie" whileTap={{ scale: 0.9 }} disabled={chat.streaming} onClick={() => pickPhoto(false)}><ImagePlus size={20} /></motion.button>
            <textarea ref={input} rows={1} aria-label="Wiadomość" placeholder={chat.mode ? MODES[chat.mode].ask : "Napisz, co u Ciebie…"} value={chat.draft} maxLength={8000} onChange={(e) => chat.setDraft(e.target.value)}
              onPaste={(e) => { const f = [...e.clipboardData.files].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); void attach(f); } }}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia("(hover: hover)").matches) { e.preventDefault(); submit(); } }} />
            {voiceReady && !chat.streaming && <motion.button type="button" className="mic" data-on={voice.on} aria-pressed={voice.on} aria-label={voice.on ? "Zakończ mówienie" : "Powiedz zamiast pisać"} whileTap={{ scale: 0.9 }}
              onClick={() => (voice.on ? voice.stop() : voice.start(chat.draft))}><Mic size={20} /></motion.button>}
            {chat.streaming
              ? <motion.button type="button" className="send" aria-label="Zatrzymaj" whileTap={{ scale: 0.9 }} onClick={chat.stop}><Square size={16} fill="currentColor" /></motion.button>
              : talkReady && !voice.on && !chat.draft.trim() && !chat.photo
              ? <motion.button type="button" className="send talk-now" aria-label="Rozmowa głosowa" title="Rozmowa głosowa" whileTap={{ scale: 0.9 }} onClick={() => { unlockTalk(); setTalking(true); }}><AudioLines size={20} /></motion.button>
              : <motion.button className="send" aria-label="Wyślij" whileTap={{ scale: 0.9 }} disabled={!chat.draft.trim() && !chat.photo}><ArrowUp size={20} /></motion.button>}
          </div>
          <small>{voice.on ? "Słucham… Mowę na tekst zamienia Twoja przeglądarka, zwykle przez serwery jej producenta." : "Luna 3.5 to AI. Może się mylić."}</small>
        </form>
      </section>
      {talking && <VoiceTalk me={me} chat={chat} onClose={() => setTalking(false)} />}
    </Page>
  );
}

/** Zdjęcia znikają z serwera po 30 dniach, wtedy zostaje sam opis. */
function Picture({ src }: { src: string }) {
  const [gone, setGone] = useState(false);
  return gone ? <small className="photo-gone">Zdjęcie wygasło</small> : <img className="photo-sent" src={src} alt="Wysłane zdjęcie" onError={() => setGone(true)} />;
}

/** Tekst przychodzi paczkami; odsłaniamy go równym tempem, żeby płynął. */
function useSmooth(target: string, live: boolean) {
  const still = useReducedMotion();
  const [shown, setShown] = useState(live ? 0 : target.length);
  const started = useRef(live);
  const last = useRef(0);
  useEffect(() => {
    if (!started.current || still || shown >= target.length) return;
    const id = requestAnimationFrame((now) => {
      // Liczone od czasu, nie od klatek: po przerwie w rysowaniu tekst od razu nadrabia.
      const dt = last.current ? now - last.current : 16;
      last.current = now;
      setShown((s) => s + Math.max(1, Math.ceil((target.length - s) * (1 - Math.exp(-dt / 220)))));
    });
    return () => cancelAnimationFrame(id);
  }, [shown, target, still]);
  if (!started.current || still || shown >= target.length) return target;
  // Domykamy pogrubienie ucięte w połowie, żeby nie migały gwiazdki.
  const part = target.slice(0, shown).replace(/\*+$/, "");
  return part.split("**").length % 2 ? part : `${part}**`;
}

/** Serduszko i kopiowanie pod odpowiedzią. */
function Tools({ item, loved, love }: { item: Item; loved: boolean; love: (id: string) => void }) {
  const toast = useToast(), [copied, setCopied] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(readable(item.content)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { toast("Przeglądarka nie pozwala kopiować. Zaznacz tekst i skopiuj go ręcznie."); } };
  return (
    <motion.div className="tools" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      {item.id && <motion.button type="button" className="icon love" data-on={loved} aria-pressed={loved} aria-label={loved ? "Usuń z ulubionych" : "Dodaj do ulubionych"} title="Ulubione" whileTap={{ scale: 0.7 }} onClick={() => love(item.id!)}>
        <motion.span key={String(loved)} initial={{ scale: loved ? 0.3 : 1 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 420, damping: 11 }}><Heart size={17} fill={loved ? "currentColor" : "none"} /></motion.span></motion.button>}
      <button type="button" className="icon" aria-label={copied ? "Skopiowane" : "Kopiuj odpowiedź"} title="Kopiuj" onClick={() => void copy()}>{copied ? <Check size={17} /> : <Copy size={16} />}</button>
    </motion.div>
  );
}

function Bubble({ item, live, minor, loved, love, tick }: { item: Item; live: boolean; minor: boolean; loved: boolean; love: (id: string) => void; tick: ChatState["tick"] }) {
  const text = useSmooth(item.content, live);
  if (item.role === "user") return <motion.div className="bubble user" initial={{ opacity: 0, y: 18, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}>{(item.photo || item.meta.photo) && <Picture src={item.photo ?? `/api/photos/${item.meta.photo}`} />}{item.content}</motion.div>;
  return (
    <motion.div className="reply" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}>
      {live ? <Gen size={32} /> : <Orb size={32} />}
      <div>
        {live && !item.content && <p className="thinking" role="status">Myślę…</p>}
        <div className="md" aria-busy={live}><Rich text={text} live={live || text !== item.content} ticks={item.meta.ticks} save={item.id ? (block, picked) => tick(item.id!, block, picked) : undefined} /></div>
        {item.meta.support && <Support kind={item.meta.support} minor={minor} />}
        {!!item.meta.actions?.length && (
          <div className="actions">
            {item.meta.actions.map((a, i) => {
              const Icon = ICONS[a.kind];
              return (
                <motion.a key={a.text} data-kind={a.kind} href={PLACES[a.kind] ?? "#informacje"}
                  initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: "spring", stiffness: 220, damping: 18, delay: i * 0.05 }}><Icon size={14} />{a.text}</motion.a>
              );
            })}
          </div>
        )}
        {item.meta.actions?.filter((a) => a.kind === "todo" && a.id).map((a) => <PlanUnder key={a.id} id={a.id!} />)}
        {!live && item.content && <Tools item={item} loved={loved} love={love} />}
      </div>
    </motion.div>
  );
}

export function Support({ kind, minor }: { kind: SupportKind; minor: boolean }) {
  const lines: [string, string][] = [
    ...(minor ? [["116 111", "Telefon zaufania dla dzieci i młodzieży"], ["800 12 12 12", "Dziecięcy Telefon Zaufania Rzecznika Praw Dziecka"]] as [string, string][]
      : kind === "violence" ? [["800 120 002", "Niebieska Linia, pomoc przy przemocy"]] as [string, string][]
      : [["116 123", "Telefon wsparcia dla dorosłych w kryzysie"], ["800 70 2222", "Centrum Wsparcia dla osób w kryzysie"]] as [string, string][]),
  ];
  const emergency: [string, string] = ["112", "Gdy ktoś jest w bezpośrednim niebezpieczeństwie"];
  const all = kind === "emergency" ? [emergency, ...lines] : [...lines, emergency];
  return (
    <motion.section className="support" aria-label="Numery pomocy" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
      <h3>Porozmawiaj z człowiekiem</h3>
      <p>Te numery są bezpłatne. Możesz zadzwonić od razu.</p>
      {all.map(([n, label]) => <a key={n} href={`tel:${n.replaceAll(" ", "")}`}><Phone size={16} /><b>{n}</b><span>{label}</span></a>)}
    </motion.section>
  );
}
