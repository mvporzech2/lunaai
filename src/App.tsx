import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { HeartPulse, MessageCircle, NotebookText, UserRound } from "lucide-react";
import type { Me } from "../shared/types.ts";
import { api, ApiError, message } from "./api.ts";
import { Orb, ToastProvider } from "./ui.tsx";
import { Login, Onboarding } from "./Welcome.tsx";
import { Chat, useChat } from "./Chat.tsx";
import { InfoPage } from "./Info.tsx";
import { HealthPage } from "./Health.tsx";
import { ProfilePage } from "./Profile.tsx";

const TABS = [
  { id: "rozmowa", label: "Rozmowa", icon: MessageCircle },
  { id: "informacje", label: "Informacje", icon: NotebookText },
  { id: "zdrowie", label: "Zdrowie", icon: HeartPulse },
  { id: "profil", label: "Profil", icon: UserRound },
] as const;
type Tab = (typeof TABS)[number]["id"];

export function App() {
  const [me, setMe] = useState<Me | null | undefined>();
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setError("");
    try { setMe(await api<Me>("GET", "/me")); }
    catch (e) { if (e instanceof ApiError && e.status === 401) setMe(null); else setError(message(e)); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  if (error) return <div className="center"><Orb size={72} /><p>{error}</p><button className="primary" onClick={load}>Spróbuj ponownie</button></div>;
  if (me === undefined) return <div className="center"><Orb size={88} active /></div>;
  return (
    <ToastProvider>
      <AnimatePresence mode="wait">
        {!me ? <Login key="login" onDone={load} /> : !me.onboarded ? <Onboarding key="start" me={me} onDone={setMe} /> : <Shell key="app" me={me} setMe={setMe} refresh={load} />}
      </AnimatePresence>
    </ToastProvider>
  );
}

function Shell({ me, setMe, refresh }: { me: Me; setMe: (m: Me | null) => void; refresh: () => void }) {
  const tabs = TABS.filter((t) => t.id !== "zdrowie" || me.hasHealth);
  const read = useCallback(() => tabs.find((t) => t.id === decodeURIComponent(location.hash.slice(1)))?.id ?? "rozmowa", [me.hasHealth]);
  const [tab, setTab] = useState<Tab>(read);
  useEffect(() => {
    const go = () => setTab(read());
    go();
    addEventListener("hashchange", go);
    return () => removeEventListener("hashchange", go);
  }, [read]);
  // Stan rozmowy mieszka tutaj, żeby zmiana zakładki nie przerywała odpowiedzi.
  const chat = useChat(refresh);

  return (
    <motion.div className="shell" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
      <nav className="nav" aria-label="Główna nawigacja">
        <div className="brand"><Orb size={34} active={chat.streaming} /><span>luna</span></div>
        {tabs.map(({ id, label, icon: Icon }) => (
          <a key={id} href={`#${id}`} aria-current={tab === id ? "page" : undefined}>
            {tab === id && <motion.span layoutId="nav-pill" className="nav-pill" />}
            <Icon size={21} /><span>{label}</span>
          </a>
        ))}
      </nav>
      <AnimatePresence mode="wait">
        {tab === "rozmowa" && <Chat key="chat" me={me} chat={chat} />}
        {tab === "informacje" && <InfoPage key="info" me={me} setMe={setMe} version={chat.version} />}
        {tab === "zdrowie" && me.hasHealth && <HealthPage key="health" me={me} version={chat.version} />}
        {tab === "profil" && <ProfilePage key="profile" me={me} setMe={setMe} />}
      </AnimatePresence>
    </motion.div>
  );
}
