import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useReducedMotion } from "motion/react";
import { Color, MathUtils, MeshStandardMaterial, Quaternion, Vector3, type Group } from "three";
import { option, type FullLook, type LookKey } from "../shared/look.ts";
import * as shape from "./figure.ts";

const ease = (speed: number, dt: number) => 1 - Math.exp(-speed * Math.min(dt, 0.1));
const solid = (color: string, roughness = 0.62) => new MeshStandardMaterial({ color, roughness });
// Części o stałym kolorze.
const WHITE = solid("#ffffff", 0.3), DARK = solid("#2b2430", 0.4), MOUTH = solid("#b4544f"), DENIM = solid("#46568c", 0.8), SOLE = solid("#f3f5fb"),
  SCARF = solid("#c987a4", 0.85), FRAME = solid("#2f3550", 0.35), LIGHT = new MeshStandardMaterial({ color: "#fff", emissive: "#fff" }),
  BLUSH = new MeshStandardMaterial({ color: "#ff7d6e", transparent: true, opacity: 0.28, depthWrite: false });

/** Materiał, którego kolor płynnie przechodzi w nowy. */
function useTone(hex: string, roughness: number, shade = 1) {
  const target = useMemo(() => new Color(hex).multiplyScalar(shade), [hex, shade]);
  const material = useMemo(() => new MeshStandardMaterial({ color: target.clone(), roughness }), []);
  useEffect(() => () => material.dispose(), [material]);
  useFrame((_, dt) => { material.color.lerp(target, ease(3.5, dt)); });
  return material;
}
/** Nowy element wyrasta miękko zamiast pojawić się nagle. */
function Grow({ children }: { children: ReactNode }) {
  const ref = useRef<Group>(null), still = useReducedMotion();
  useFrame((_, dt) => { const g = ref.current!; g.scale.setScalar(MathUtils.lerp(g.scale.x, 1, ease(7, dt))); });
  return <group ref={ref} scale={still ? 1 : 0.82}>{children}</group>;
}
const FORWARD = new Vector3(0, 0, 1);
/** Kładzie element na powierzchni twarzy. */
function OnFace({ angle, y, out = 0, turn = 1, children }: { angle: number; y: number; out?: number; turn?: number; children: ReactNode }) {
  const d = shape.dir(angle, y);
  const q = new Quaternion().slerp(new Quaternion().setFromUnitVectors(FORWARD, d), turn);
  return <group position={shape.headPoint(d, out)} quaternion={q}>{children}</group>;
}

type Pointer = RefObject<{ x: number; y: number }>;
const EYE = 0.37;

function Figure({ look, height, pointer, spin }: { look: FullLook; height: number; pointer: Pointer; spin: RefObject<number> }) {
  const still = useReducedMotion();
  const hex = (k: LookKey) => option(k, look[k]).hex!;
  const skin = useTone(hex("skin"), 0.55), skinDark = useTone(hex("skin"), 0.6, 0.72);
  const hair = useTone(hex("hairColor"), 0.5), brows = useTone(hex("hairColor"), 0.7, 0.75);
  const iris = useTone(hex("eyes"), 0.25), cloth = useTone(hex("outfitColor"), 0.85), trim = useTone(hex("outfitColor"), 0.85, 0.82);

  const root = useRef<Group>(null), body = useRef<Group>(null), head = useRef<Group>(null), armL = useRef<Group>(null), armR = useRef<Group>(null);
  const lids = useRef<(Group | null)[]>([]), pupils = useRef<(Group | null)[]>([]);
  const clock = useRef({ t: 0, blink: 2.5, hop: 0 });
  const first = useRef(true);
  useEffect(() => { if (first.current) first.current = false; else clock.current.hop = 1; }, [JSON.stringify(look)]);

  const size = MathUtils.clamp(height / 168, 0.86, 1.13);
  useFrame((_, dt) => {
    const c = clock.current, k = ease(5, dt), g = root.current!;
    g.rotation.y = MathUtils.lerp(g.rotation.y, spin.current, ease(8, dt));
    g.scale.setScalar(MathUtils.lerp(g.scale.x, size, ease(4, dt)));
    if (still) return;
    c.t += Math.min(dt, 0.1);
    c.hop = Math.max(0, c.hop - dt * 1.7);
    const breath = Math.sin(c.t * 1.7), p = pointer.current;
    body.current!.position.y = breath * 0.006 + Math.sin(Math.PI * c.hop) * 0.12;
    body.current!.rotation.z = Math.sin(c.t * 0.8) * 0.012;
    const h = head.current!;
    h.rotation.y = MathUtils.lerp(h.rotation.y, p.x * 0.35 + Math.sin(c.t * 0.5) * 0.05, k);
    h.rotation.x = MathUtils.lerp(h.rotation.x, -p.y * 0.16 + breath * 0.01, k);
    h.rotation.z = Math.sin(c.t * 0.7) * 0.025;
    // Powitanie: jedno machnięcie po pojawieniu się.
    const raise = MathUtils.smoothstep(c.t, 0.5, 1.1) * (1 - MathUtils.smoothstep(c.t, 2.6, 3.3));
    armR.current!.rotation.z = raise * (2.5 + Math.sin(c.t * 9) * 0.22) + breath * 0.02;
    armL.current!.rotation.z = -breath * 0.02;
    c.blink -= dt;
    const closed = c.blink < 0 ? Math.sin(Math.min(1, -c.blink / 0.18) * Math.PI) : 0;
    if (c.blink < -0.18) c.blink = 2 + Math.random() * 3.5;
    lids.current.forEach((e) => e?.scale.set(1, 1 - closed * 0.92, 1));
    pupils.current.forEach((e) => e?.position.set(p.x * 0.014, p.y * 0.012, 0));
  });

  const long = look.outfit === "hoodie" || look.outfit === "shirt";
  const covered = look.hairStyle === "headscarf";
  return (
    <group ref={root} scale={size}>
      <group ref={body}>
        <mesh geometry={shape.neck()} material={skin} castShadow />
        <mesh geometry={shape.torso(look.outfit)} material={cloth} castShadow receiveShadow />
        {look.outfit === "hoodie" && <>
          <mesh material={trim} position={[0, 1.46, -0.03]} rotation={[Math.PI / 2 + 0.25, 0, 0]} scale={[1, 0.9, 1]} castShadow><torusGeometry args={[0.165, 0.065, 20, 48]} /></mesh>
          {[-1, 1].map((s) => <mesh key={s} material={SOLE} position={[s * 0.07, 1.27, 0.262]} rotation={[-0.06, 0, s * 0.05]}><capsuleGeometry args={[0.011, 0.14, 6, 10]} /></mesh>)}
          <mesh material={trim} position={[0, 0.94, 0.2]} scale={[0.19, 0.1, 0.08]}><sphereGeometry args={[1, 32, 24]} /></mesh>
        </>}
        {look.outfit === "shirt" && <>
          {[-1, 1].map((s) => <mesh key={s} material={trim} position={[s * 0.085, 1.44, 0.12]} rotation={[0.5, s * 0.5, s * 0.7]} scale={[0.1, 0.05, 0.025]} castShadow><sphereGeometry args={[1, 24, 16]} /></mesh>)}
          {[1.28, 1.13, 0.98, 0.84].map((y) => <mesh key={y} material={WHITE} position={[0, y, 0.228]} scale={[1, 1, 0.5]}><sphereGeometry args={[0.014, 12, 12]} /></mesh>)}
        </>}
        {look.outfit === "tshirt" && <mesh material={trim} position={[0, 1.465, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 0.85, 1]}><torusGeometry args={[0.118, 0.018, 12, 40]} /></mesh>}
        {[-1, 1].map((s) => (
          <group key={s} ref={s < 0 ? armL : armR} position={[s * (look.outfit === "hoodie" ? 0.29 : 0.265), 1.33, 0]}>
            <mesh geometry={long ? shape.arm(s, 0, 0.98, look.outfit === "hoodie" ? 0.115 : 0.1, 0.08) : shape.arm(s, 0, 0.5, 0.1, 0.095)} material={cloth} castShadow />
            {!long && <mesh geometry={shape.arm(s, 0.05, 1, 0.07, 0.056)} material={skin} castShadow />}
            <mesh material={skin} position={[s * shape.hand[0], shape.hand[1], shape.hand[2]]} scale={[0.85, 1.1, 0.95]} castShadow><sphereGeometry args={[0.072, 28, 24]} /></mesh>
          </group>
        ))}
        {[-1, 1].map((s) => (
          <group key={s}>
            <mesh geometry={shape.leg(s)} material={DENIM} castShadow />
            <mesh geometry={shape.shoe()} material={SOLE} position={[s * 0.15, 0.047, 0.045]} castShadow />
          </group>
        ))}

        <group ref={head} position={[0, 1.94, 0.02]} scale={0.84}>
          <mesh geometry={shape.head()} material={skin} castShadow />
          {!covered && [-1, 1].map((s) => <mesh key={s} material={skin} position={[s * 0.49, -0.05, -0.02]} rotation={[0, s * -0.3, s * -0.12]} scale={[0.05, 0.095, 0.07]}><sphereGeometry args={[1, 28, 24]} /></mesh>)}
          {[-1, 1].map((s, i) => (
            <OnFace key={s} angle={s * EYE} y={-0.03} turn={0.7}>
              <group ref={(e) => { lids.current[i] = e; }}>
                <mesh material={WHITE} scale={[0.082, 0.1, 0.045]}><sphereGeometry args={[1, 36, 28]} /></mesh>
                <group ref={(e) => { pupils.current[i] = e; }}>
                  <mesh material={iris} position={[0, 0, 0.031]} scale={[0.067, 0.078, 0.024]}><sphereGeometry args={[1, 32, 24]} /></mesh>
                  <mesh material={DARK} position={[0, 0, 0.046]} scale={[0.034, 0.041, 0.014]}><sphereGeometry args={[1, 24, 20]} /></mesh>
                  <mesh material={LIGHT} position={[0.02, 0.026, 0.056]}><sphereGeometry args={[0.013, 16, 12]} /></mesh>
                </group>
                <mesh material={DARK} position={[0, 0.004, 0.016]} rotation={[0, 0, Math.PI * 0.12]} scale={[0.95, 1.15, 1]}><torusGeometry args={[0.086, 0.01, 10, 32, Math.PI * 0.76]} /></mesh>
              </group>
            </OnFace>
          ))}
          {[-1, 1].map((s) => <mesh key={s} geometry={shape.brow(s)} material={covered || look.hairStyle === "bald" ? DARK : brows} />)}
          {[-1, 1].map((s) => <OnFace key={s} angle={s * 0.66} y={-0.33}><mesh material={BLUSH} scale={[0.075, 0.05, 0.012]}><sphereGeometry args={[1, 24, 16]} /></mesh></OnFace>)}
          <OnFace angle={0} y={-0.2} out={0.008}><mesh material={skin} scale={[0.036, 0.03, 0.036]}><sphereGeometry args={[1, 24, 20]} /></mesh></OnFace>
          <OnFace angle={0} y={-0.36} out={0.002} turn={0.4}><mesh material={MOUTH} position={[0, 0.05, 0]} rotation={[0, 0, Math.PI * 1.22]}><torusGeometry args={[0.088, 0.011, 12, 32, Math.PI * 0.56]} /></mesh></OnFace>
          {look.freckles === "yes" && [-1, 1].flatMap((s) => [[0.22, -0.2], [0.33, -0.27], [0.46, -0.24], [0.3, -0.16 - 0.17], [0.56, -0.3], [0.42, -0.33]].map(([a, y]) => (
            <OnFace key={`${s}${a}`} angle={s * a} y={y}><mesh material={skinDark} scale={[1, 1, 0.35]}><sphereGeometry args={[0.0095, 10, 8]} /></mesh></OnFace>
          )))}
          <Grow key={look.hairStyle + look.hairTexture}>
            {shape.hair(look.hairStyle, look.hairTexture).map((g) => <mesh key={g.uuid} geometry={g} material={covered ? SCARF : hair} castShadow />)}
            {look.hairStyle === "ponytail" && <mesh material={cloth} position={[0, 0.33, -0.5]} rotation={[0.7, 0, 0]}><torusGeometry args={[0.075, 0.032, 14, 32]} /></mesh>}
          </Grow>
          {look.facialHair === "beard" && <Grow><mesh geometry={shape.beard()} material={hair} /></Grow>}
          {look.facialHair !== "none" && [-1, 1].map((s) => <mesh key={s} geometry={shape.mustache(s)} material={hair} />)}
          {look.glasses !== "none" && <Grow>
            {[-1, 1].map((s) => (
              <group key={s}>
                <group position={[s * 0.178, -0.015, 0.5]} rotation={[0, s * 0.16, 0]} scale={[1, look.glasses === "square" ? 0.8 : 1, 1]}>
                  <mesh material={FRAME} rotation={[0, 0, look.glasses === "square" ? Math.PI / 4 : 0]}><torusGeometry args={look.glasses === "square" ? [0.175, 0.013, 12, 4] : [0.132, 0.013, 12, 48]} /></mesh>
                </group>
                <mesh material={FRAME} position={[s * 0.437, 0.01, 0.25]} rotation={[Math.PI / 2, 0, s * 0.36]}><capsuleGeometry args={[0.012, 0.46, 6, 10]} /></mesh>
              </group>
            ))}
            <mesh material={FRAME} position={[0, 0.01, 0.515]} rotation={[0, 0, Math.PI / 2]}><capsuleGeometry args={[0.012, 0.07, 6, 10]} /></mesh>
          </Grow>}
        </group>
      </group>
    </group>
  );
}

/** Kamera płynnie przechodzi między całą postacią a twarzą i mieści postać w każdej proporcji okna. */
function Camera({ face, height }: { face: boolean; height: number }) {
  const { camera, size } = useThree();
  const at = useRef(new Vector3(0, 1.2, 0)), started = useRef(false);
  useFrame((_, dt) => {
    const tall = MathUtils.clamp(height / 168, 0.86, 1.13);
    const narrow = Math.max(1, (face ? 0.95 : 0.62) / (size.width / size.height));
    const goal = face ? new Vector3(0, 1.78 * tall, 0) : new Vector3(0, 1.15 * tall, 0);
    const from = goal.clone().add(new Vector3(0, face ? 0.1 : 0.35, (face ? 3.1 : 6.6) * narrow));
    const k = started.current ? ease(3.5, dt) : 1;
    started.current = true;
    camera.position.lerp(from, k); at.current.lerp(goal, k); camera.lookAt(at.current);
  });
  return null;
}

export default function Avatar3D({ look, height, face = false }: { look: FullLook; height: number; face?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 }), spin = useRef(0), drag = useRef<number | null>(null);
  useEffect(() => {
    const look = (e: PointerEvent) => {
      const r = box.current?.getBoundingClientRect();
      if (!r) return;
      pointer.current = { x: MathUtils.clamp((e.clientX - r.x - r.width / 2) / 500, -1, 1), y: MathUtils.clamp(-(e.clientY - r.y - r.height * 0.35) / 500, -1, 1) };
    };
    addEventListener("pointermove", look, { passive: true });
    return () => removeEventListener("pointermove", look);
  }, []);
  return (
    <div ref={box} className="avatar-canvas"
      onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }}
      onPointerMove={(e) => { if (drag.current != null) { spin.current += (e.clientX - drag.current) * 0.011; drag.current = e.clientX; } }}
      onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      <Canvas flat shadows="percentage" dpr={[1, 2]} camera={{ fov: 26, near: 0.1, far: 40 }} gl={{ alpha: true, antialias: true }}>
        <hemisphereLight args={["#ffffff", "#f7d6c8", 1.85]} />
        <directionalLight position={[2.2, 4.5, 4]} intensity={2} castShadow shadow-mapSize={[1024, 1024]} shadow-camera-left={-2} shadow-camera-right={2} shadow-camera-top={3} shadow-camera-bottom={-1} shadow-normalBias={0.03} shadow-radius={5} />
        <directionalLight position={[-1.2, 1.2, 5]} intensity={0.45} color="#fff3ea" />
        <directionalLight position={[-3, 2.5, -3]} intensity={1.3} color="#9fe3e0" />
        <Camera face={face} height={height} />
        <Figure look={look} height={height} pointer={pointer} spin={spin} />
        <mesh position={[0, -0.075, 0]} receiveShadow><cylinderGeometry args={[0.72, 0.76, 0.14, 72]} /><meshStandardMaterial color="#ffffff" roughness={0.9} /></mesh>
      </Canvas>
    </div>
  );
}
