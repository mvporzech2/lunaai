import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from "react";
import { motion } from "motion/react";
import { Maximize2, ScanFace } from "lucide-react";
import { fullLook, LOOK, LOOK_KEYS, lookLabel, option, type Look, type LookKey } from "../shared/look.ts";
import type { Gender } from "../shared/types.ts";
import type { FaceModel } from "./faceStore.ts";
import { loadAvatar, warmFigure } from "./figure.ts";
import { SeasonFx } from "./Scene.tsx";
import { Orb } from "./ui.tsx";
import { today } from "./api.ts";
import { outfitNeed, seasonOf } from "../shared/wardrobe.ts";

// three.js jest duże, więc ładuje się dopiero, gdy postać jest potrzebna.
const Avatar3D = lazy(loadAvatar);

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? <p className="avatar-wait muted">Ta przeglądarka nie może pokazać postaci 3D.</p> : this.props.children; }
}

export function Avatar({ look, gender, height, age = 25, mood = null, model = null, close = false }: { look: Look; gender: Gender | null; height: number; age?: number; mood?: number | null; model?: FaceModel | null; close?: boolean }) {
  const [face, setFace] = useState(close), [ready, setReady] = useState(false);
  // Pliki postaci pobierają się razem z kodem 3D, a nie dopiero po nim.
  useEffect(() => warmFigure(look, gender, model?.kind), [look, gender, model?.kind]);
  const full = fullLook(look, gender);
  const label = `Twoja postać 3D: ${LOOK_KEYS.filter((k) => look[k]).map((k) => `${LOOK[k].label.toLowerCase()} ${lookLabel(k, full[k])}`).join(", ") || "wygląd domyślny"}`;
  return (
    <div className="avatar-stage" data-season={seasonOf(today())}>
      <SeasonFx season={seasonOf(today())} />
      <div className="avatar-in" role="img" aria-label={label}><Guard>
        <Suspense fallback={<div className="avatar-wait"><Orb size={64} active /></div>}>
          {!ready && <div className="avatar-wait avatar-over"><Orb size={64} active /></div>}
          <motion.div className="avatar-in" initial={{ opacity: 0 }} animate={{ opacity: ready ? 1 : 0 }} transition={{ duration: 0.45 }}><Avatar3D look={full} gender={gender} age={age} height={height} face={model} zoom={face} mood={mood} onReady={() => setReady(true)} /></motion.div>
        </Suspense>
      </Guard></div>
      <button type="button" className="icon avatar-zoom" aria-label={face ? "Pokaż całą postać" : "Przybliż twarz"} onClick={() => setFace(!face)}>{face ? <Maximize2 size={18} /> : <ScanFace size={19} />}</button>
    </div>
  );
}

export function LookEditor({ look, gender, onChange, wardrobe = false }: { look: Look; gender: Gender | null; onChange: (change: Look) => void; /** Pokazuje przejście do Garderoby. */ wardrobe?: boolean }) {
  const [tab, setTab] = useState<LookKey>("hairColor");
  const full = fullLook(look, gender);
  return (
    <div className="look-editor">
      <div className="look-tabs" role="tablist" aria-label="Wygląd postaci">
        {LOOK_KEYS.map((k) => <button type="button" key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{k === "hairTexture" ? "Skręt" : LOOK[k].label}</button>)}
      </div>
      <motion.div key={tab} className="look-options" role="group" aria-label={LOOK[tab].label} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        {Object.keys(LOOK[tab].options).filter((v) => tab !== "outfit" || !outfitNeed(v) || full.outfit === v).map((v) => {
          const { hex, label } = option(tab, v);
          return (
            <motion.button type="button" key={v} whileTap={{ scale: 0.9 }} aria-pressed={full[tab] === v} aria-label={label} title={label}
              className={hex ? "swatch" : "chip"} style={hex ? { background: hex } : undefined} onClick={() => onChange({ [tab]: v } as Look)}>{hex ? null : label}</motion.button>
          );
        })}
        {wardrobe && tab === "outfit" && <a className="chip" href="#garderoba">Więcej w Garderobie</a>}
      </motion.div>
    </div>
  );
}
