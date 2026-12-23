import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import { MathUtils } from "three";
import { returnStage, takeStage, type Stage } from "./stage.ts";
import type { Person } from "./toon.ts";

type Props = Person & { zoom: boolean; mood: number | null; onReady: () => void };

export default function Avatar3D({ look, gender, age, height, face, zoom, mood, onReady }: Props) {
  const still = !!useReducedMotion(), box = useRef<HTMLDivElement>(null), drag = useRef<number | null>(null);
  const [stage, setStage] = useState<Stage | null>(null), [failed, setFailed] = useState(false);
  useEffect(() => {
    let mine: Stage;
    try { mine = takeStage(); } catch (e) { console.error(e); setFailed(true); return; }
    mine.pointer = { x: 0, y: 0 };
    mine.attach(box.current!); setStage(mine);
    const follow = (e: PointerEvent) => {
      const r = box.current?.getBoundingClientRect();
      if (r) { mine.pointer.x = MathUtils.clamp((e.clientX - r.x - r.width / 2) / 500, -1, 1); mine.pointer.y = MathUtils.clamp(-(e.clientY - r.y - r.height * 0.35) / 500, -1, 1); }
    };
    addEventListener("pointermove", follow, { passive: true });
    return () => { removeEventListener("pointermove", follow); returnStage(mine); };
  }, []);
  useEffect(() => { if (stage) { stage.zoom = zoom; stage.mood = mood; stage.still = still; } }, [stage, zoom, mood, still]);
  const key = JSON.stringify([look, gender, age, height, face]);
  useEffect(() => { let on = true; stage?.show({ look, gender, age, height, face }, key).then((ok) => { if (ok && on) onReady(); }, (e) => { console.error(e); if (on) setFailed(true); }); return () => { on = false; }; }, [stage, key]);
  if (failed) throw new Error("avatar");
  return (
    <div ref={box} className="avatar-canvas"
      onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (drag.current != null && stage) { stage.spin += (e.clientX - drag.current) * 0.011; drag.current = e.clientX; } }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} />
  );
}
