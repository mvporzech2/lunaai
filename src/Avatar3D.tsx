import { useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useReducedMotion } from "motion/react";
import { MathUtils, NeutralToneMapping, PMREMGenerator, Vector3 } from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Human, type Person } from "./toon.ts";

const ease = (speed: number, dt: number) => 1 - Math.exp(-speed * Math.min(dt, 0.1));
type Props = Person & { zoom: boolean; mood: number | null; onReady: () => void };

/** Miękkie światło studyjne. Odbija się w oczach, skórze i włosach. */
function Studio() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const room = new RoomEnvironment(), pmrem = new PMREMGenerator(gl), target = pmrem.fromScene(room, 0.04);
    scene.environment = target.texture; scene.environmentIntensity = 0.5;
    return () => { scene.environment = null; target.dispose(); pmrem.dispose(); room.dispose(); };
  }, [gl, scene]);
  return null;
}

function Figure({ pointer, spin, zoom, mood, onReady, onFail, look, gender, age, height, face }: Props & { onFail: () => void; pointer: { x: number; y: number }; spin: { current: number } }) {
  const still = !!useReducedMotion();
  const [human] = useState(() => new Human());
  const { camera, size } = useThree();
  const at = useRef(new Vector3()), started = useRef(false);
  useEffect(() => () => human.dispose(), [human]);
  useEffect(() => { human.build({ look, gender, age, height, face }).then((ok) => ok && onReady(), (e) => { console.error(e); onFail(); }); }, [JSON.stringify(look), gender, age, height, face]);
  useFrame((_, dt) => {
    human.group.rotation.y = MathUtils.lerp(human.group.rotation.y, spin.current, ease(8, dt));
    human.update(dt, pointer, mood, still);
    // Kamera płynnie przechodzi między całą postacią a twarzą i mieści je w każdej proporcji okna.
    const tall = height / 100, narrow = Math.max(1, (zoom ? 0.8 : 0.5) / (size.width / size.height));
    const goal = zoom ? new Vector3(0, human.eyes - 0.035, 0.03) : new Vector3(0, tall * 0.5, 0);
    const from = goal.clone().add(zoom ? new Vector3(0, 0.02, 0.8 * narrow) : new Vector3(0, tall * 0.12, tall * 2.55 * narrow));
    const k = started.current ? ease(3.5, dt) : 1;
    started.current = true;
    camera.position.lerp(from, k); at.current.lerp(goal, k); camera.lookAt(at.current);
  });
  return <primitive object={human.group} />;
}

export default function Avatar3D(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const pointer = useRef({ x: 0, y: 0 }), spin = useRef(0), drag = useRef<number | null>(null);
  useEffect(() => {
    const look = (e: PointerEvent) => {
      const r = box.current?.getBoundingClientRect();
      if (r) { pointer.current.x = MathUtils.clamp((e.clientX - r.x - r.width / 2) / 500, -1, 1); pointer.current.y = MathUtils.clamp(-(e.clientY - r.y - r.height * 0.35) / 500, -1, 1); }
    };
    addEventListener("pointermove", look, { passive: true });
    return () => removeEventListener("pointermove", look);
  }, []);
  if (failed) throw new Error("avatar");
  return (
    <div ref={box} className="avatar-canvas"
      onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (drag.current != null) { spin.current += (e.clientX - drag.current) * 0.011; drag.current = e.clientX; } }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      <Canvas shadows="percentage" dpr={[1, 2]} camera={{ fov: 25, near: 0.1, far: 30 }} gl={{ alpha: true, antialias: true, toneMapping: NeutralToneMapping, toneMappingExposure: 1.05 }}>
        <Studio />
        <directionalLight position={[1.6, 3.4, 2.8]} intensity={2.1} color="#fff1e2" castShadow shadow-mapSize={[2048, 2048]} shadow-camera-left={-1.1} shadow-camera-right={1.1} shadow-camera-top={2.2} shadow-camera-bottom={-0.2} shadow-normalBias={0.012} shadow-bias={-0.0002} shadow-radius={4} />
        <directionalLight position={[-2.4, 2, 1.6]} intensity={0.45} color="#cfe6ff" />
        <directionalLight position={[-1.5, 2.6, -2.6]} intensity={1.5} color="#ffe9d6" />
        <Figure {...props} pointer={pointer.current} spin={spin} onFail={() => setFailed(true)} />
        <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow><circleGeometry args={[0.9, 72]} /><shadowMaterial opacity={0.22} /></mesh>
      </Canvas>
    </div>
  );
}
