// Kształty postaci 3D. Wszystko powstaje z kilku funkcji, bez plików modeli,
// więc każdą cechę można zmienić osobno. Przód postaci to +z, środek głowy to (0, 0, 0).
import { BufferAttribute, BufferGeometry, CatmullRomCurve3, LatheGeometry, SphereGeometry, TubeGeometry, Vector2, Vector3 } from "three";
import { mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";
import type { FullLook } from "../shared/look.ts";

const cache = new Map<string, BufferGeometry>();
/** Kształty są współdzielone i liczone raz. */
const cached = (key: string, make: () => BufferGeometry) => cache.get(key) ?? (cache.set(key, make()), cache.get(key)!);

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
type Keys = [number, number][];
function along(keys: Keys, x: number) {
  for (let i = 1; i < keys.length; i++) if (x <= keys[i][0]) {
    const [x0, y0] = keys[i - 1], [x1, y1] = keys[i];
    return y0 + (y1 - y0) * smooth(x0, x1, x);
  }
  return keys.at(-1)![1];
}

/** Punkt na powierzchni głowy w kierunku d (wektor jednostkowy), odsunięty o extra. */
export function headPoint(d: Vector3, extra = 0): Vector3 {
  const jaw = Math.max(0, -d.y);
  return new Vector3(d.x * 0.5 * (1 - 0.2 * jaw * jaw), d.y * 0.53, d.z * 0.48 * (1 - 0.08 * jaw)).addScaledVector(d, extra);
}
/** Kierunek z kąta (0 = przód, + = prawa strona ekranu) i wysokości -1..1. */
export const dir = (angle: number, y: number) => { const r = Math.sqrt(1 - y * y); return new Vector3(Math.sin(angle) * r, y, Math.cos(angle) * r); };

function deformSphere(detail: number, move: (d: Vector3) => Vector3): BufferGeometry {
  const source = new SphereGeometry(1, detail, Math.round(detail * 0.75));
  source.deleteAttribute("uv"); source.deleteAttribute("normal");
  const g = mergeVertices(source, 1e-5);
  const p = g.getAttribute("position") as BufferAttribute, v = new Vector3();
  for (let i = 0; i < p.count; i++) { const q = move(v.fromBufferAttribute(p, i).normalize()); p.setXYZ(i, q.x, q.y, q.z); }
  g.computeVertexNormals();
  return g;
}
/** Skorupa na głowie: tam, gdzie grubość spada do zera, chowa się pod skórą. Tak powstają włosy i broda. */
const shell = (thickness: (angle: number, y: number, d: Vector3) => number) =>
  deformSphere(128, (d) => headPoint(d, thickness(Math.atan2(d.x, d.z), d.y, d) - 0.045));

/** Rurka o zmiennej grubości: kosmyki, warkocze, ręce i nogi. */
function strand(points: [number, number, number][], radius: (t: number) => number, segments = 40): BufferGeometry {
  const path = new CatmullRomCurve3(points.map((p) => new Vector3(...p)));
  const around = 16, g = new TubeGeometry(path, segments, 1, around);
  const p = g.getAttribute("position") as BufferAttribute, v = new Vector3(), c = new Vector3();
  for (let i = 0; i <= segments; i++) {
    path.getPointAt(i / segments, c);
    const r = Math.max(0.0005, radius(i / segments));
    for (let j = 0; j <= around; j++) { const k = i * (around + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); }
  }
  g.deleteAttribute("uv"); g.deleteAttribute("normal");
  const merged = mergeVertices(g, 1e-5);
  merged.computeVertexNormals();
  return merged;
}
/** Grubość z zaokrąglonymi końcami. */
const round = (t: number, cap = 0.12) => Math.sqrt(Math.max(0, 1 - Math.max(0, (cap - t) / cap, (t - 1 + cap) / cap) ** 2));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const head = () => cached("head", () => deformSphere(72, (d) => headPoint(d)));

// ---------- włosy ----------
type Texture = FullLook["hairTexture"];
const ripple = (t: Texture, angle: number, y: number, d: Vector3) =>
  t === "curly" ? 0.026 * (Math.sin(d.x * 17 + 1) * Math.sin(d.y * 17) * Math.sin(d.z * 17 + 2) + 0.4)
    : t === "wavy" ? 0.011 * Math.sin(angle * 9 + Math.sin(y * 9) * 1.4) : 0.005 * Math.sin(angle * 22 + y * 3);

const SHORT: Keys = [[0, 0.5], [0.55, 0.4], [0.95, 0.24], [1.25, -0.06], [1.42, 0.04], [1.8, 0.02], [2.2, -0.38], [Math.PI, -0.6]];
const TIED: Keys = [[0, 0.56], [0.6, 0.45], [1, 0.24], [1.3, 0.06], [1.75, 0.02], [2.2, -0.35], [Math.PI, -0.62]];
const LOOSE: Keys = [[0, 0.54], [0.5, 0.4], [0.85, 0.12], [1.05, -0.35], [1.3, -0.9], [Math.PI, -1.2]];
/** Przedziałek z boku: linia włosów trochę wyżej po jednej stronie. */
const sweep = (angle: number) => 0.09 * Math.sin(angle * 1.7 + 0.5) * Math.exp(-angle * angle);

function cap(lines: Keys, thick: number, volume: number, texture: Texture) {
  return shell((angle, y, d) => {
    const line = along(lines, Math.abs(angle)) - sweep(angle);
    return smooth(line - 0.05, line + 0.09, y) * (0.045 + thick + volume * Math.max(0, y) + ripple(texture, angle, y, d));
  });
}
/** Masa włosów z tyłu: spłaszczona od przodu, żeby nie zasłaniała twarzy. */
const mane = (center: [number, number, number], size: [number, number, number], taper: number, texture: Texture) =>
  deformSphere(96, (d) => {
    const a = Math.atan2(d.x, d.z), low = Math.max(0, -d.y);
    const wave = texture === "straight" ? 0 : texture === "wavy" ? 0.035 * Math.sin(d.y * 11 + a) : 0.05 * Math.sin(d.y * 15 + a * 5) * Math.cos(a * 4);
    const k = 1 + wave + 0.018 * Math.sin(a * 18);
    // Wyższa potęga daje pełniejszy kształt niż zwykła elipsa.
    const full = Math.abs(d.y) ** 0.8 * Math.sign(d.y);
    return new Vector3(center[0] + d.x * size[0] * k * (1 - taper * low), center[1] + full * size[1], center[2] + d.z * size[2] * (d.z > 0 ? 0.35 : 1) * k);
  });
const lock = (side: number, length: number, texture: Texture) => {
  const w = texture === "straight" ? 0 : texture === "wavy" ? 0.035 : 0.05;
  return strand([[side * 0.4, 0.2, 0.2], [side * (0.47 + w), -0.12, 0.17], [side * (0.46 - w), -0.12 - length * 0.4, 0.17], [side * (0.43 + w), -0.12 - length * 0.75, 0.22], [side * 0.38, -0.12 - length, 0.24]],
    (t) => lerp(0.1, 0.075, t) * round(t, 0.3));
};

export function hair(style: FullLook["hairStyle"], texture: Texture): BufferGeometry[] {
  const g = (name: string, make: () => BufferGeometry) => cached(`${style}:${texture}:${name}`, make);
  switch (style) {
    case "bald": return [];
    case "buzz": return [g("cap", () => cap(SHORT, 0.014, 0, "straight"))];
    case "short": return [g("cap", () => cap(SHORT, 0.055, 0.085, texture))];
    case "afro": return [g("cap", () => cap(SHORT, 0.2, 0.12, "curly"))];
    case "bob": return [g("cap", () => cap(LOOSE, 0.06, 0.05, texture)), g("mane", () => mane([0, -0.2, -0.06], [0.56, 0.42, 0.44], 0.02, texture)),
      g("l", () => lock(-1, 0.42, texture)), g("r", () => lock(1, 0.42, texture))];
    case "long": return [g("cap", () => cap(LOOSE, 0.06, 0.05, texture)), g("mane", () => mane([0, -0.52, -0.12], [0.53, 0.9, 0.36], 0.22, texture)),
      g("l", () => lock(-1, 0.95, texture)), g("r", () => lock(1, 0.95, texture))];
    case "ponytail": return [g("cap", () => cap(TIED, 0.035, 0.04, texture)),
      g("tail", () => strand([[0, 0.3, -0.46], [0, 0.42, -0.66], [0.06, 0.2, -0.84], [0.1, -0.2, -0.82], [0.04, -0.62, -0.7]],
        (t) => (0.09 + 0.1 * Math.sin(Math.PI * Math.min(1, t * 1.1))) * round(t, 0.2) * (1 + (texture === "straight" ? 0 : 0.1 * Math.sin(t * 24)))))];
    case "bun": return [g("cap", () => cap(TIED, 0.035, 0.04, texture)),
      g("bun", () => deformSphere(64, (d) => new Vector3(0, 0.61, -0.16).addScaledVector(d, 0.2 + 0.012 * Math.sin(Math.atan2(d.x, d.z) * 5 + d.y * 9) + ripple(texture, 0, d.y, d))))];
    case "braids": return [g("cap", () => cap(TIED, 0.035, 0.04, texture)), ...[-1, 1].map((s) => g(`b${s}`, () =>
      strand([[s * 0.4, -0.18, -0.12], [s * 0.5, -0.36, 0], [s * 0.46, -0.68, 0.2], [s * 0.4, -1.05, 0.28]],
        (t) => (0.075 + 0.032 * Math.abs(Math.sin(t * Math.PI * 6))) * round(t, 0.14) * lerp(1, 0.8, t), 90)))];
    case "headscarf": return [
      g("cap", () => shell((angle, y) => { const l = along([[0, 0.5], [0.5, 0.4], [0.8, 0.1], [0.98, -0.4], [1.2, -1], [Math.PI, -1.2]], Math.abs(angle)); return smooth(l - 0.04, l + 0.07, y) * 0.1; })),
      g("wrap", () => deformSphere(72, (d) => new Vector3(d.x * 0.43, -0.6 + d.y * 0.24, 0.01 + d.z * 0.36).multiplyScalar(1 + 0.02 * Math.sin(d.y * 14 + d.x * 4)))),
    ];
  }
}
export const beard = () => cached("beard", () => shell((angle, y) => {
  const a = Math.abs(angle), line = along([[0, -0.53], [0.3, -0.48], [0.6, -0.26], [1.05, -0.14], [1.4, 0.05], [1.7, 0.05]], a);
  return (1 - smooth(line - 0.06, line + 0.05, y)) * (1 - smooth(1.45, 1.7, a)) * 0.085;
}));
export const mustache = (side: number) => cached(`mustache${side}`, () => {
  const at = (angle: number, y: number): [number, number, number] => headPoint(dir(angle, y), 0.012).toArray();
  return strand([at(0, -0.3), at(side * 0.12, -0.31), at(side * 0.26, -0.37)], (t) => 0.03 * round(t, 0.35) * lerp(1, 0.6, t), 20);
});
export const brow = (side: number) => cached(`brow${side}`, () => {
  const at = (angle: number, y: number): [number, number, number] => headPoint(dir(side * angle, y), 0.012).toArray();
  return strand([at(0.2, 0.25), at(0.38, 0.31), at(0.56, 0.25)], (t) => 0.016 * round(t, 0.25), 20);
});

// ---------- ciało (tu 0 to podłoga) ----------
const lathe = (points: [number, number][]) => {
  const curve = new CatmullRomCurve3(points.map(([r, y]) => new Vector3(r, y, 0)), false, "centripetal");
  const g = new LatheGeometry(curve.getPoints(60).map((p) => new Vector2(Math.max(0, p.x), p.y)), 56);
  g.scale(1, 1, 0.8);
  return g;
};
export const torso = (outfit: FullLook["outfit"]) => cached(`torso:${outfit}`, () => lathe(
  outfit === "dress" ? [[0.39, 0.5], [0.4, 0.52], [0.35, 0.72], [0.27, 0.95], [0.25, 1.04], [0.275, 1.2], [0.27, 1.34], [0.19, 1.44], [0.1, 1.48]]
    : outfit === "hoodie" ? [[0.24, 0.72], [0.3, 0.74], [0.31, 0.79], [0.335, 0.84], [0.33, 1.05], [0.325, 1.22], [0.3, 1.35], [0.2, 1.46], [0.1, 1.5]]
      : [[0.25, 0.74], [0.29, 0.75], [0.285, 0.85], [0.275, 1], [0.29, 1.2], [0.28, 1.34], [0.19, 1.44], [0.1, 1.48]]));
export const neck = () => cached("neck", () => strand([[0, 1.3, 0], [0, 1.45, 0], [0, 1.62, 0.01]], () => 0.1, 8));
/** Ręka z początkiem w barku, żeby dało się nią machać. */
export const arm = (side: number, from: number, to: number, r0: number, r1: number) => cached(`arm:${[side, from, to, r0, r1]}`, () => {
  const path = new CatmullRomCurve3([new Vector3(0, 0, 0), new Vector3(side * 0.09, -0.22, 0), new Vector3(side * 0.12, -0.48, 0.07)]);
  const at = (t: number) => path.getPointAt(lerp(from, to, t)).toArray();
  return strand([at(0), at(0.5), at(1)], (t) => lerp(r0, r1, t) * round(t, 0.16));
});
export const hand: [number, number, number] = [0.125, -0.53, 0.08];
export const leg = (side: number) => cached(`leg${side}`, () => strand([[side * 0.13, 0.86, 0], [side * 0.14, 0.5, 0.01], [side * 0.145, 0.1, 0]], (t) => lerp(0.14, 0.1, t) * round(t, 0.08)));
export const shoe = () => cached("shoe", () => deformSphere(40, (d) => new Vector3(d.x * 0.115, Math.max(-0.045, d.y * 0.1), d.z * (d.z > 0 ? 0.2 : 0.12))));
