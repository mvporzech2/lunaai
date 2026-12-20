import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Camera, Images } from "lucide-react";
import type { Look } from "../shared/look.ts";
import type { Me } from "../shared/types.ts";
import { Avatar } from "./Avatar.tsx";
import { saveFace, type FaceModel } from "./faceStore.ts";
import { Modal, Orb } from "./ui.tsx";

const STEPS = ["Szukam twarzy", "Mierzę rysy", "Przenoszę je na model"];

/** Zdjęcie jest przetwarzane w przeglądarce i znika po zamknięciu okna. Zostaje tylko gotowy model. */
export function PhotoModel({ me, onDone, onClose }: { me: Me; onDone: (face: FaceModel, look: Look) => void; onClose: () => void }) {
  const [busy, setBusy] = useState(false), [step, setStep] = useState(0), [error, setError] = useState("");
  const [made, setMade] = useState<{ face: FaceModel; look: Look }>();
  useEffect(() => {
    if (!busy) return;
    setStep(0);
    const t = setInterval(() => setStep((s) => Math.min(STEPS.length - 1, s + 1)), 1600);
    return () => clearInterval(t);
  }, [busy]);
  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true); setError(""); setMade(undefined);
    try {
      const { makeFace } = await import("./photo.ts");
      const { face, look } = await makeFace(file, me.gender, me.age ?? 25);
      // Kolory, które ktoś już wybrał albo opisał w rozmowie, są ważniejsze od odczytanych ze zdjęcia.
      setMade({ face, look: { ...look, ...(me.look.eyes && { eyes: me.look.eyes }), ...(me.look.hairColor && { hairColor: me.look.hairColor }) } });
    } catch (e) {
      const known = (e as { photo?: boolean })?.photo;
      if (!known) console.error(e);
      setError(known ? (e as Error).message : "Nie udało się zrobić modelu na tym urządzeniu. Spróbuj innego zdjęcia albo innej przeglądarki.");
    }
    setBusy(false);
  };
  const keep = async () => {
    if (!made) return;
    try { await saveFace(me.email, made.face); } catch { /* prywatne okno: model zostaje do zamknięcia karty */ }
    onDone(made.face, made.look);
  };
  const inputs = (
    <div className="set-actions photo-pick">
      <label className={made ? "secondary" : "primary"}><Camera size={18} /> Zrób zdjęcie<input type="file" accept="image/*" capture="user" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} /></label>
      <label className="secondary"><Images size={18} /> Wybierz z galerii<input type="file" accept="image/*" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ""; }} /></label>
    </div>
  );
  return (
    <Modal title={made ? "Twój model" : "Model ze zdjęcia"} onClose={onClose}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.div key={busy ? "busy" : made ? "made" : "start"} className="photo" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
          {busy ? <div className="photo-busy" role="status"><Orb size={96} active /><b>{STEPS[step]}…</b><p className="muted">Za pierwszym razem pobieram narzędzie do rozpoznawania, więc trwa to dłużej.</p></div>
            : made ? <>
              <Avatar look={{ ...me.look, ...made.look }} gender={me.gender} height={me.height ?? 168} age={me.age ?? 25} model={made.face} close />
              <p className="muted">Fryzurę, kolory i ubranie zmienisz potem w „Zmień wygląd”.</p>
              <button className="primary" onClick={() => void keep()}>Zostaw ten model</button>{inputs}
            </> : <>
              <ul className="photo-tips"><li>Patrz prosto w aparat, z bliska i przy równym świetle.</li><li>Zdejmij okulary, odsłoń czoło i zamknij usta.</li><li>Wyłącz filtry.</li></ul>
              {error && <p className="error" role="alert">{error}</p>}
              {inputs}
              <p className="muted">Zdjęcie nie opuszcza tego urządzenia i nie jest zapisywane. Gotowy model zostaje tylko w tej przeglądarce, do wylogowania. Na serwer trafiają wyłącznie nazwy kolorów, np. „oczy niebieskie”.</p>
            </>}
        </motion.div>
      </AnimatePresence>
    </Modal>
  );
}
