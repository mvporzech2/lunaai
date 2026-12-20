// Model ze zdjęcia. Wszystko dzieje się w przeglądarce: zdjęcie nigdy nie trafia na serwer,
// a połączeń z obcymi adresami pilnuje reguła Content-Security-Policy w index.html.
import { LOOK, type FullLook, type Look } from "../shared/look.ts";
import type { Gender } from "../shared/types.ts";
import type { FaceModel } from "./faceStore.ts";
import wasmLoaderPath from "@mediapipe/tasks-vision/vision_wasm_internal.js?url";
import wasmBinaryPath from "@mediapipe/tasks-vision/vision_wasm_internal.wasm?url";

/** Czoło, policzki i nos: miejsca, z których bierzemy kolor skóry. */
const CHEEKS = [50, 101, 118, 205, 280, 330, 347, 425, 151, 9, 108, 337, 5, 195];

// ---------- rozpoznawanie ----------
type Seen = { p: { x: number; y: number; z: number }[]; width: number; height: number };
export async function detect(image: TexImageSource & { width: number; height: number }): Promise<Seen[]> {
  const { FaceLandmarker } = await import("@mediapipe/tasks-vision");
  const finder = await FaceLandmarker.createFromOptions({ wasmLoaderPath, wasmBinaryPath }, { baseOptions: { modelAssetPath: "/twarz/face_landmarker.task", delegate: "CPU" }, runningMode: "IMAGE", numFaces: 2 });
  try { return finder.detect(image).faceLandmarks.map((p) => ({ p, width: image.width, height: image.height })); } finally { finder.close(); }
}

/** Błąd z gotowym wyjaśnieniem dla użytkownika. */
export class PhotoError extends Error { photo = true; }
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

async function open(file: Blob) {
  let img: ImageBitmap;
  try { img = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch { throw new PhotoError("Nie mogę otworzyć tego pliku. Wybierz zdjęcie JPG albo PNG."); }
  const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d", { willReadFrequently: true })!.drawImage(img, 0, 0, c.width, c.height); img.close();
  return c;
}
const clamp = (v: number) => Math.max(-1, Math.min(1, v));
export async function makeFace(file: Blob, gender: Gender | null, age: number): Promise<{ face: FaceModel; look: Look }> {
  void gender; void age;
  const photo = await open(file), faces = await detect(photo);
  if (!faces.length) throw new PhotoError("Nie widzę twarzy na tym zdjęciu. Zrób je z bliska, na wprost i w dobrym świetle.");
  if (faces.length > 1) throw new PhotoError("Na zdjęciu jest więcej niż jedna twarz. Wybierz takie, na którym widać tylko Ciebie.");
  const seen = faces[0], px = (i: number) => [seen.p[i].x * photo.width, seen.p[i].y * photo.height], dist = (a: number, b: number) => Math.hypot(px(a)[0] - px(b)[0], px(a)[1] - px(b)[1]);
  const size = dist(454, 234);
  if (size < 170) throw new PhotoError("Twarz jest za mała. Zrób zdjęcie z bliższej odległości.");
  // Nos daleko od środka twarzy albo jedno oko dużo wyżej: głowa jest obrócona lub przechylona.
  const mid = (px(454)[0] + px(234)[0]) / 2, turn = Math.abs(px(1)[0] - mid) / size, tilt = Math.abs(px(263)[1] - px(33)[1]) / size;
  if (turn > 0.13 || tilt > 0.12) throw new PhotoError("Głowa jest odwrócona albo przechylona. Spójrz prosto w aparat.");

  // ---------- proporcje twarzy (średnie z wielu twarzy dorosłych, z grubsza) ----------
  const tall = dist(10, 152);
  const shape = {
    wide: clamp((size / tall - 0.86) / 0.06),
    long: clamp((tall / size - 1.16) / 0.08),
    jaw: clamp((dist(172, 397) / size - 0.76) / 0.05),
    nose: clamp((dist(98, 327) / size - 0.25) / 0.03),
    chin: clamp((dist(17, 152) / tall - 0.2) / 0.03),
  };

  const x = photo.getContext("2d", { willReadFrequently: true })!;
  const patch = (cx: number, cy: number, r: number) => { const s = Math.max(1, Math.round(r)), d = x.getImageData(Math.round(cx - s), Math.round(cy - s), s * 2 + 1, s * 2 + 1).data, l: number[][] = []; for (let i = 0; i < d.length; i += 4) if (d[i + 3]) l.push([d[i], d[i + 1], d[i + 2]].map((v) => linear(v / 255))); return l; };
  const median = (l: number[][]) => [0, 1, 2].map((k) => l.map((p) => p[k]).sort((a, b) => a - b)[l.length >> 1] ?? 0) as [number, number, number];
  const tone = median(CHEEKS.flatMap((i) => patch(px(i)[0], px(i)[1], size * 0.02)));

  // ---------- kolory ----------
  const kind = nearest("skin", tone, SKINS), look: Look = { skin: kind, facialHair: "none", freckles: "no" };
  const iris = [468, 473].flatMap((i) => { const c = px(i), r = Math.hypot(px(i + 1)[0] - c[0], px(i + 1)[1] - c[1]); return Array.from({ length: 24 }, (_, k) => { const a = (k / 24) * Math.PI * 2; return Math.sin(a) < -0.25 ? [] : patch(c[0] + Math.cos(a) * r * 0.68, c[1] + Math.sin(a) * r * 0.68, r * 0.08); }).flat(); });
  look.eyes = eyeColor(median(iris), tone);
  const [top, chin] = [px(10), px(152)], up = [top[0] - chin[0], top[1] - chin[1]], hair = [0.1, 0.14, 0.18].flatMap((k) => [-0.12, 0, 0.12].flatMap((q) => patch(top[0] + up[0] * k - up[1] * q, top[1] + up[1] * k + up[0] * q, size * 0.015)));
  if (hair.length > 50) look.hairColor = nearest("hairColor", median(hair), ["black", "dark_brown", "brown", "light_brown", "blonde", "platinum", "ginger", "auburn", "gray"]);
  // Zarost: broda wyraźnie ciemniejsza od policzków.
  const lum = (c: number[]) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11, beard = median([152, 148, 377, 175].flatMap((i) => patch(px(i)[0], px(i)[1] - size * 0.03, size * 0.015))), lip = median([0, 37, 267].flatMap((i) => patch(px(i)[0], px(i)[1] - size * 0.025, size * 0.01)));
  if (lum(beard) < lum(tone) * 0.45) look.facialHair = "beard"; else if (lum(lip) < lum(tone) * 0.45) look.facialHair = "mustache";
  return { face: { v: 2, tint: tone, kind, shape }, look };
}

// ---------- dobór kolorów ----------
const SKINS = Object.keys(LOOK.skin.options);
const lab = ([r, g, b]: number[]) => { const l = Math.cbrt(0.4122 * r + 0.5363 * g + 0.0515 * b), m = Math.cbrt(0.2119 * r + 0.6807 * g + 0.1074 * b), s = Math.cbrt(0.0883 * r + 0.2817 * g + 0.63 * b); return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.026 * l + 0.7828 * m - 0.8087 * s]; };
const fromHex = (h: string) => [1, 3, 5].map((i) => linear(parseInt(h.slice(i, i + 2), 16) / 255));
function nearest<K extends "skin" | "hairColor">(key: K, c: number[], from: string[]) {
  const a = lab(c), d = (v: string) => { const b = lab(fromHex((LOOK[key].options as Record<string, { hex: string }>)[v].hex)); return Math.hypot((a[0] - b[0]) * (key === "skin" ? 1.5 : 1.1), a[1] - b[1], a[2] - b[2]); };
  return from.reduce((x, y) => (d(y) < d(x) ? y : x)) as FullLook[K];
}
function eyeColor(c: number[], skin: number[]): FullLook["eyes"] {
  // Światło zdjęcia zabarwia też tęczówkę, więc odejmujemy część zafarbu widocznego na skórze.
  const [L, a, b] = lab(c), warm = (lab(skin)[2] - 0.055) * 0.5, y = b - warm;
  if (y < -0.012) return "blue";
  if (y < 0.018) return a < -0.012 ? "green" : L > 0.36 ? "gray" : "dark_brown";
  if (a < 0.004) return "green";
  return L > 0.48 ? "hazel" : L > 0.3 ? "brown" : "dark_brown";
}
