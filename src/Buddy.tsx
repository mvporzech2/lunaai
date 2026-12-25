// Aksolotl przy rozmowie, ten sam co w Informacjach: słucha, gdy piszesz, myśli i opowiada razem z Luną, cieszy się albo pociesza, a gdy jest cicho, zajmuje się sobą. Można go pogłaskać.
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ACTS, deck, toneOf, type ActId, type Group } from "./acts.ts";
import { sendHeart, Sparks, useStroke } from "./Pet.tsx";
import { Pluska } from "./Pluska.tsx";

const LISTEN_MS = 3500, CHEER_MS = 12_000, SLEEP_MS = 120_000;
type Talk = { draft: string; streaming: boolean; items: { role: "user" | "assistant"; content: string; meta: { support?: unknown } }[] };

export function Buddy({ chat, size, className = "" }: { chat: Talk; size: number; className?: string }) {
  const { draft, streaming, items } = chat, last = items.at(-1), said = items.filter((i) => i.role === "user").slice(-3);
  const tone = toneOf(said.at(-1)?.content ?? "");
  // Po trudnych słowach aksolotl zostaje przy tej osobie, a nie wraca od razu do zabawy.
  const hard = items.slice(-6).some((i) => i.meta.support) || said.some((i) => toneOf(i.content) === "comfort");
  const [typing, setTyping] = useState(false), [cheer, setCheer] = useState(false), [asleep, setAsleep] = useState(false), [tapped, setTapped] = useState<ActId | null>(null);
  const first = useRef(true), wasStreaming = useRef(streaming), pick = useMemo(() => deck(), []), stroke = useStroke(() => void sendHeart());

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (!draft) { setTyping(false); return; }
    setTyping(true);
    const t = setTimeout(() => setTyping(false), LISTEN_MS);
    return () => clearTimeout(t);
  }, [draft]);
  useEffect(() => {
    const ended = wasStreaming.current && !streaming;
    wasStreaming.current = streaming;
    if (!ended || tone !== "joy") return;
    setCheer(true);
    const t = setTimeout(() => setCheer(false), CHEER_MS);
    return () => { clearTimeout(t); setCheer(false); };
  }, [streaming]);
  useEffect(() => {
    let t = 0;
    const wake = () => { setAsleep(false); clearTimeout(t); t = window.setTimeout(() => setAsleep(true), SLEEP_MS); }, on = ["pointerdown", "keydown", "wheel"] as const;
    wake(); on.forEach((e) => addEventListener(e, wake, { passive: true }));
    return () => { clearTimeout(t); on.forEach((e) => removeEventListener(e, wake)); };
  }, [streaming]);
  useEffect(() => { if (!tapped) return; const t = setTimeout(() => setTapped(null), ACTS[tapped].secs * 1000); return () => clearTimeout(t); }, [tapped]);

  const group: Group = streaming ? (hard ? "comfort" : last?.content ? "talk" : "think") : typing ? "listen" : hard ? "comfort" : cheer ? "joy" : asleep ? "sleep" : "idle";
  return (
    <motion.button type="button" className={`buddy ${className}`} aria-label="Pogłaszcz aksolotla" whileTap={{ scale: 0.94 }} {...stroke.on} onClick={() => { if (!stroke.wasStroke()) setTapped(hard ? "przytula" : pick("tap")); }}
      initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 46, opacity: 0, transition: { duration: 0.2 } }} transition={{ type: "spring", stiffness: 220, damping: 18 }}>
      <Pluska size={size} group={group} act={stroke.stroking ? "glaskany" : tapped} /><Sparks list={stroke.sparks} />
    </motion.button>
  );
}
/** Siedzi na polu pisania. Gdy ktoś przewija starsze wiadomości, nurkuje, żeby nie zasłaniać tekstu. */
export const SittingBuddy = ({ chat, show }: { chat: Talk; show: boolean }) => <AnimatePresence>{show && <Buddy key="b" chat={chat} size={92} className="sitting" />}</AnimatePresence>;
