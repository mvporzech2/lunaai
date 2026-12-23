// Scena postaci 3D w czystym three.js. Jedna gotowa scena czeka na kolejne wejście, więc postać nie buduje się wtedy od nowa.
import {
  CircleGeometry, DirectionalLight, MathUtils, Mesh, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PMREMGenerator, Scene, ShadowMaterial, Vector3, WebGLRenderer,
} from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Human, type Person } from "./toon.ts";

const ease = (speed: number, dt: number) => 1 - Math.exp(-speed * Math.min(dt, 0.1));
const KEEP_MS = 2 * 60_000;

export class Stage {
  pointer = { x: 0, y: 0 };
  spin = 0; zoom = false; mood: number | null = null; still = false;
  /** Opis postaci, która już stoi na scenie. */
  shown = "";
  lost = false;
  private renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: "high-performance" });
  private scene = new Scene();
  private camera = new PerspectiveCamera(25, 1, 0.1, 30);
  private human = new Human();
  private trash: { dispose(): void }[] = [];
  private at = new Vector3();
  private box: HTMLElement | null = null;
  private sizes = new ResizeObserver(() => this.fit());
  private views = new IntersectionObserver((e) => { this.seen = e.at(-1)!.isIntersecting; this.run(); });
  private seen = true; private placed = false; private wanted = ""; private height = 168; private frame = 0; private last = 0;

  constructor() {
    const r = this.renderer;
    r.toneMapping = NeutralToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap;
    Object.assign(r.domElement.style, { display: "block", width: "100%", height: "100%" });
    r.domElement.addEventListener("webglcontextlost", () => { this.lost = true; });
    r.domElement.addEventListener("webglcontextrestored", () => { this.light(); this.lost = false; });
    this.light();
    const lamp = (at: [number, number, number], power: number, color: string) => { const l = new DirectionalLight(color, power); l.position.set(...at); this.scene.add(l); return l; };
    const sun = lamp([1.6, 3.4, 2.8], 2.1, "#fff1e2"), view = sun.shadow.camera;
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.012; sun.shadow.bias = -0.0002; sun.shadow.radius = 4;
    view.left = -1.1; view.right = 1.1; view.top = 2.2; view.bottom = -0.2; view.updateProjectionMatrix();
    lamp([-2.4, 2, 1.6], 0.45, "#cfe6ff"); lamp([-1.5, 2.6, -2.6], 1.5, "#ffe9d6");
    const disc = new CircleGeometry(0.9, 72), shade = new ShadowMaterial({ opacity: 0.22 }), floor = new Mesh(disc, shade);
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
    this.scene.add(floor, this.human.group); this.trash.push(sun, disc, shade);
  }
  /** Miękkie światło studyjne. Odbija się w oczach, skórze i włosach. */
  private light() {
    const room = new RoomEnvironment(), pmrem = new PMREMGenerator(this.renderer), target = pmrem.fromScene(room, 0.04);
    this.scene.environment = target.texture; this.scene.environmentIntensity = 0.5;
    this.trash.push(target); pmrem.dispose(); room.dispose();
  }

  attach(box: HTMLElement) {
    this.box = box; this.placed = false; this.seen = true; this.spin = 0; this.human.group.rotation.y = 0; this.human.greet();
    box.append(this.renderer.domElement);
    this.sizes.observe(box); this.views.observe(box); this.fit();
  }
  detach() {
    this.box = null; this.sizes.disconnect(); this.views.disconnect(); this.run();
    this.renderer.domElement.remove();
  }
  /** Ustawia postać. Zwraca false, jeśli w międzyczasie poproszono o inną. */
  async show(p: Person, key: string): Promise<boolean> {
    this.wanted = key;
    if (this.shown === key) { this.human.cancel(); return true; }
    if (!await this.human.build(p)) return false;
    // Przy pierwszej postaci rysowanie czeka na shadery.
    if (this.shown) this.shown = key;
    this.height = p.height;
    // Shadery kompilują się w tle, żeby strona się w tym czasie nie zacinała.
    await this.renderer.compileAsync(this.scene, this.camera).catch(() => {});
    if (this.wanted !== key) return false;
    this.shown = key; this.draw(0); this.run();
    return true;
  }
  private fit() {
    const w = this.box?.clientWidth ?? 0, h = this.box?.clientHeight ?? 0;
    if (w && h) {
      this.renderer.setPixelRatio(Math.min(2, Math.max(1, devicePixelRatio))); this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      this.draw(0);
    }
    this.run();
  }
  /** Rysuje tylko wtedy, gdy postać jest na ekranie: przewijanie notatek nie obciąża wtedy telefonu. */
  private run() {
    const on = !!this.box && this.seen && !!this.shown;
    if (!on) { cancelAnimationFrame(this.frame); this.frame = 0; return; }
    if (this.frame) return;
    this.last = performance.now();
    const step = (now: number) => { this.frame = requestAnimationFrame(step); this.draw(Math.max(0, now - this.last) / 1000); this.last = now; };
    this.frame = requestAnimationFrame(step);
  }
  private draw(dt: number) {
    if (!this.shown) return;
    const { human, camera } = this;
    human.group.rotation.y = MathUtils.lerp(human.group.rotation.y, this.spin, ease(8, dt));
    human.update(dt, this.pointer, this.mood, this.still);
    // Kamera płynnie przechodzi między całą postacią a twarzą i mieści je w każdej proporcji okna.
    const tall = this.height / 100, narrow = Math.max(1, (this.zoom ? 0.8 : 0.5) / camera.aspect);
    const goal = this.zoom ? new Vector3(0, human.eyes - 0.035, 0.03) : new Vector3(0, tall * 0.5, 0);
    const from = goal.clone().add(this.zoom ? new Vector3(0, 0.02, 0.8 * narrow) : new Vector3(0, tall * 0.12, tall * 2.55 * narrow));
    const k = this.placed ? ease(3.5, dt) : 1;
    this.placed = true;
    camera.position.lerp(from, k); this.at.lerp(goal, k); camera.lookAt(this.at);
    this.renderer.render(this.scene, camera);
  }
  dispose() {
    this.detach(); this.wanted = this.shown = ""; this.human.dispose(); this.trash.forEach((t) => t.dispose());
    this.renderer.dispose(); this.renderer.forceContextLoss();
  }
}

let spare: Stage | null = null, timer: ReturnType<typeof setTimeout> | undefined;
export function takeStage(): Stage {
  clearTimeout(timer);
  const s = spare; spare = null;
  if (s?.lost) s.dispose(); else if (s) return s;
  return new Stage();
}
/** Odkłada scenę na później. Po dwóch minutach bez użycia zwalnia pamięć karty graficznej. */
export function returnStage(s: Stage) {
  s.detach();
  if (spare || s.lost) { s.dispose(); return; }
  spare = s;
  timer = setTimeout(() => { spare?.dispose(); spare = null; }, KEEP_MS);
}
