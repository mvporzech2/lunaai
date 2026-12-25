import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import type { Me } from "../shared/types.ts";
import type { Today } from "../shared/life.ts";
import type { Block } from "../shared/admin.ts";
import { api, ApiError, message } from "./api.ts";
import { Logo, Orb, ToastProvider } from "./ui.tsx";
import { Login, Onboarding } from "./Welcome.tsx";
import { Chat, forgetDraft, useChat, type Day } from "./Chat.tsx";
import { DiaryPage } from "./Diary.tsx";
import { BlockedScreen, isFreshTab, LockScreen, markOpen, PinReset, useAutoLock } from "./Lock.tsx";
import { forgetNotes } from "./notes.ts";
import { pushOff } from "./push.ts";
import { InfoPage } from "./Info.tsx";
import { HealthPage } from "./Health.tsx";
import { ProfilePage } from "./Profile.tsx";
import { MoreIcon, PersonIcon, TalkIcon } from "./NavIcons.tsx";
import { LearnPage } from "./Learn.tsx";
import { Fresh } from "./Fresh.tsx";
import { AskHost } from "./Ask.tsx";
import { GoalsPage } from "./Goals.tsx";
import { CalmPage } from "./Calm.tsx";
import { MemoriesPage, MorePage, WritePage } from "./More.tsx";
import { FavoritesPage, forgetLetter, LettersPage } from "./Letters.tsx";
import { forgetPlans, PlansPage } from "./Plans.tsx";
import { BreakPage } from "./Break.tsx";
import { BottlePage, forgetBottle, FoundBottle } from "./Bottle.tsx";
import { forgetParty, PartyPage } from "./Party.tsx";
import { bottleId } from "../shared/bottle.ts";
import { WardrobePage } from "./Wardrobe.tsx";
import { YearPage } from "./Year.tsx";
import { forgetInvite, invited, takeInvite } from "./Team.tsx";
import { WearContext } from "./Pluska.tsx";
import { setDayMood } from "./theme.ts";
import { feel } from "./feel.ts";
import { forgetTile } from "./grow.ts";

/** Osobny plik, pobierany dopiero po wejściu do panelu. */
const AdminPage = lazy(() => import("./Admin.tsx"));

const TABS = [
  { id: "rozmowa", label: "Rozmowa", icon: TalkIcon },
  { id: "inne", label: "Inne", icon: MoreIcon },
  { id: "profil", label: "Profil", icon: PersonIcon },
] as const;
/** Miejsca otwierane z kafelków w zakładce „Inne”. */
const INSIDE = ["nauka", "cele", "spokoj", "dziennik", "informacje", "zdrowie", "pisanie", "wspomnienia", "listy", "ulubione", "garderoba", "rok", "plany", "przerwa", "butelka", "impreza", "admin"] as const;
type Tab = (typeof TABS)[number]["id"] | (typeof INSIDE)[number];

/** Link z maila: token zabieramy z adresu od razu, żeby nie został w historii przeglądarki. */
function takeResetToken() {
  const m = /^#nowy-pin=([\w-]+)$/.exec(location.hash);
  if (m) history.replaceState(null, "", location.pathname + location.search);
  return m?.[1] ?? null;
}

export function App() {
  const [resetToken, setResetToken] = useState(() => { takeInvite(); return takeResetToken(); });
  // Link z butelką otwiera się bez logowania i bez PIN-u, a adres zostaje, żeby list dało się przeczytać jeszcze raz.
  const [bottle, setBottle] = useState(() => bottleId(location.hash));
  useEffect(() => {
    // Link może też trafić do karty, w której Luna jest już otwarta.
    const check = () => { setBottle(bottleId(location.hash)); takeInvite(); const t = takeResetToken(); if (t) setResetToken(t); };
    addEventListener("hashchange", check);
    return () => removeEventListener("hashchange", check);
  }, []);
  const [me, setMe] = useState<Me | null | undefined>();
  const [error, setError] = useState("");
  const [locked, setLocked] = useState(false), [blocked, setBlocked] = useState<Block | null>(null);
  const load = useCallback(async () => {
    setError("");
    try {
      // Nowo otwarta karta zawsze zaczyna od blokady, jeśli ktoś ustawił PIN.
      if (isFreshTab()) await api("POST", "/lock");
      setMe(await api<Me>("GET", "/me"));
      markOpen();
      setLocked(false); setBlocked(null);
    }
    catch (e) { if (e instanceof ApiError && e.status === 423) setLocked(true); else if (e instanceof ApiError && e.status === 401) setMe(null); else setError(message(e)); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const lock = useCallback(() => { forgetNotes(); forgetPlans(); setLocked(true); }, []);
  useAutoLock(!!me?.pin && !locked, lock);
  useEffect(() => {
    // Kliknięte powiadomienie przenosi do właściwej zakładki.
    const go = (e: MessageEvent) => { if (typeof e.data?.go === "string") location.hash = e.data.go; };
    const block = (e: Event) => { forgetNotes(); forgetPlans(); setBlocked((e as CustomEvent<Block>).detail); };
    addEventListener("luna-lock", lock); addEventListener("luna-blocked", block);
    navigator.serviceWorker?.addEventListener("message", go);
    return () => { removeEventListener("luna-lock", lock); removeEventListener("luna-blocked", block); navigator.serviceWorker?.removeEventListener("message", go); };
  }, [lock]);
  const logOut = async () => {
    try { await pushOff(); await api("POST", "/auth/logout"); } catch (e) { setError(message(e)); return; }
    forgetDraft(); forgetLetter(); forgetBottle(); forgetParty(); forgetInvite(); forgetNotes(); forgetPlans(); location.hash = ""; setMe(null); setLocked(false); setBlocked(null); setError("");
  };

  if (resetToken) return <ToastProvider><PinReset token={resetToken} onDone={() => { setResetToken(null); void load(); }} /></ToastProvider>;
  if (bottle) return <ToastProvider><AskHost /><FoundBottle id={bottle} onClose={(own) => { location.hash = own ? "butelka" : ""; setBottle(null); }} /></ToastProvider>;
  if (blocked) return <BlockedScreen block={blocked} onRetry={() => void load()} onLogout={() => void logOut()} />;
  if (error) return <div className="center"><Orb size={72} /><p>{error}</p><button className="primary" onClick={load}>Spróbuj ponownie</button></div>;
  if (me === undefined && !locked) return <div className="center"><Orb size={88} active /></div>;
  return (
    <ToastProvider>
      <AnimatePresence mode="wait">
        {locked ? <LockScreen key="lock" onOpen={load} onLogout={() => void logOut()} /> : !me ? <Login key="login" onDone={load} /> : !me.onboarded ? <Onboarding key="start" me={me} onDone={setMe} /> : <Shell key="app" me={me} setMe={setMe} refresh={load} logOut={logOut} />}
      </AnimatePresence>
    </ToastProvider>
  );
}

function Shell({ me, setMe, refresh, logOut }: { me: Me; setMe: (m: Me | null) => void; refresh: () => void; logOut: () => Promise<void> }) {
  const read = useCallback((): Tab => {
    const id = location.hash.slice(1);
    return [...TABS.map((t) => t.id), ...INSIDE.filter((t) => (t !== "zdrowie" || me.hasHealth) && (t !== "admin" || me.admin))].find((t) => t === id) ?? "rozmowa";
  }, [me.hasHealth, me.admin]);
  const [tab, setTab] = useState<Tab>(read);
  useEffect(() => {
    const go = () => setTab(read());
    // Po zalogowaniu wracamy do zaproszenia, z którym ktoś przyszedł.
    if (invited()) location.hash = "nauka";
    go();
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, [read]);
  // Powrót do „Inne” zwija ekran do kafelka tylko prosto z miejsca, które z niego wyrosło.
  useEffect(() => { if (tab === "rozmowa" || tab === "profil") forgetTile(); }, [tab]);
  const here = (INSIDE as readonly string[]).includes(tab) ? "inne" : tab;
  // Stan rozmowy mieszka tutaj, żeby zmiana zakładki nie przerywała odpowiedzi.
  const chat = useChat(refresh);
  const [day, setDay] = useState<Day>({ mood: null, cards: [] });
  useEffect(() => { api<Today>("GET", "/today").then((d) => setDay({ ...d, ready: true }), () => {}); }, [chat.version, tab === "rozmowa"]);
  // Barwy aplikacji idą za nastrojem zapisanym na dziś i wracają do zwykłych po wylogowaniu.
  const score = day.mood?.score ?? null;
  useEffect(() => { setDayMood(score); return () => setDayMood(null); }, [score]);
  const onMood = (mood: Today["mood"]) => setDay((d) => ({ ...d, mood }));
  const ask = (text: string) => { void chat.open(null); chat.setDraft(text); location.hash = "rozmowa"; };

  return (
    <WearContext value={me.wear}><motion.div className="shell" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <Fresh /><AskHost />
      <nav className="nav" aria-label="Główna nawigacja">
        <div className="brand"><Logo size={34} /><span>luna</span></div>
        {TABS.map(({ id, label, icon: Icon }) => (
          <a key={id} href={`#${id}`} aria-current={here === id ? "page" : undefined} onClick={feel.tap}>
            {here === id && <motion.span layoutId="nav-pill" className="nav-pill" />}
            <Icon /><span>{label}</span>
          </a>
        ))}
      </nav>
      <AnimatePresence mode="wait">
        {tab === "rozmowa" && <Chat key="chat" me={me} chat={chat} day={day} setDay={setDay} ask={ask} />}
        {tab === "nauka" && <LearnPage key="learn" me={me} onTask={(photo) => { void chat.open(null); chat.setPhoto(photo); chat.setTask(true); location.hash = "rozmowa"; }} />}
        {tab === "cele" && <GoalsPage key="goals" />}
        {tab === "spokoj" && <CalmPage key="calm" me={me} />}
        {tab === "inne" && <MorePage key="more" me={me} year={day.year ?? null} />}
        {tab === "listy" && <LettersPage key="letters" me={me} />}
        {tab === "ulubione" && <FavoritesPage key="favorites" openTalk={(id) => { void chat.open(id); location.hash = "rozmowa"; }} unlove={chat.unlove} />}
        {tab === "garderoba" && <WardrobePage key="wardrobe" me={me} setMe={setMe} />}
        {tab === "plany" && <PlansPage key="plans" />}
        {tab === "butelka" && <BottlePage key="bottle" me={me} />}
        {tab === "impreza" && <PartyPage key="party" me={me} />}
        {tab === "przerwa" && <BreakPage key="break" />}
        {tab === "rok" && <YearPage key="year" me={me} />}
        {tab === "pisanie" && <WritePage key="write" />}
        {tab === "wspomnienia" && <MemoriesPage key="memories" open={(id) => { void chat.open(id); location.hash = "rozmowa"; }} />}
        {tab === "dziennik" && <DiaryPage key="diary" me={me} version={chat.version} onMood={onMood} />}
        {tab === "informacje" && <InfoPage key="info" me={me} setMe={setMe} version={chat.version} ask={ask} />}
        {tab === "zdrowie" && me.hasHealth && <HealthPage key="health" me={me} version={chat.version} />}
        {tab === "admin" && me.admin && <Suspense key="admin" fallback={<div className="center"><Orb size={72} active /></div>}><AdminPage me={me} /></Suspense>}
        {tab === "profil" && <ProfilePage key="profile" me={me} setMe={setMe} logOut={logOut} />}
      </AnimatePresence>
    </motion.div></WearContext>
  );
}
