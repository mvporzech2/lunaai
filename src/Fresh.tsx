// Po wysłaniu nowej wersji otwarta karta działa dalej na starej. Pokazujemy wtedy pasek, a odświeżenie zostawiamy użytkownikowi.
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { RefreshCw } from "lucide-react";

const ENTRY = /\/assets\/index-[\w-]+\.js/;
/** W trybie deweloperskim pliki nie mają takich nazw, więc sprawdzanie się nie włącza. */
const mine = () => ENTRY.exec([...document.scripts].map((s) => s.src).join(" "))?.[0];

export function Fresh() {
  const [stale, setStale] = useState(false);
  useEffect(() => {
    if (stale) return;
    let last = Date.now();
    const look = async () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 60_000) return;
      last = Date.now();
      try {
        const r = await fetch("/", { cache: "no-store" });
        const live = r.ok ? ENTRY.exec(await r.text())?.[0] : undefined, own = mine();
        if (live && own && live !== own) setStale(true);
      } catch { /* bez internetu sprawdzimy później */ }
    };
    const check = () => void look();
    const timer = setInterval(check, 10 * 60_000);
    document.addEventListener("visibilitychange", check);
    addEventListener("hashchange", check);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", check); removeEventListener("hashchange", check); };
  }, [stale]);
  return (
    <AnimatePresence>
      {stale && (
        <motion.div className="fresh" role="status" initial={{ opacity: 0, y: -40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -40 }}>
          <span>Jest nowa wersja Luny</span><button onClick={() => location.reload()}><RefreshCw size={16} /> Odśwież</button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
