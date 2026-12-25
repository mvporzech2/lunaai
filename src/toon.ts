// Stylizowana postać z pakietu Quaternius „Universal Base Characters” (CC0), przygotowanego przez tools/avatar/build.mjs.
// Jednostką jest metr, postać patrzy w +z, jej lewa strona to +x. Ubrania powstają na miejscu z kształtu ciała.
import {
  AdditiveBlending, Bone, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, Color, DoubleSide, Euler, Float32BufferAttribute, FrontSide, Group, LoadingManager,
  MathUtils, Matrix4, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Object3D, Quaternion, RepeatWrapping, ShaderChunk, Shape, ShapeGeometry, SkinnedMesh, SphereGeometry,
  SRGBColorSpace, Texture, TextureLoader, TubeGeometry, Vector3, Vector4, type Material, type WebGLProgramParametersWithUniforms,
} from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneRig } from "three/addons/utils/SkeletonUtils.js";
import { option, type FullLook } from "../shared/look.ts";
import type { Gender } from "../shared/types.ts";
import type { FaceModel } from "./faceStore.ts";
import { asset, grab, parts, texturesOf } from "./figure.ts";

// Pliki mają w nazwie skrót zawartości, więc nazwy tekstur zapisane w modelach tłumaczymy na prawdziwe adresy.
const manager = new LoadingManager().setURLModifier((url) => asset(url.split("/").pop()!) ?? url);
const files = new Map<string, Promise<GLTF>>();
const gltf = (name: string) => {
  if (!files.has(name)) files.set(name, Promise.all([`${name}.bin`, ...texturesOf(name)].map(grab)).then(() => new GLTFLoader(manager).loadAsync(`${name}.bin`)).catch((e) => { files.delete(name); throw e; }));
  return files.get(name)!;
};
const pictures = new Map<string, Promise<Texture>>();
const picture = (name: string) => {
  if (!pictures.has(name)) pictures.set(name, grab(`${name}.webp`).then(() => new TextureLoader(manager).loadAsync(`${name}.webp`)).then((t) => { t.flipY = false; t.colorSpace = SRGBColorSpace; t.anisotropy = 8; return t; }, (e) => { pictures.delete(name); throw e; }));
  return pictures.get(name)!;
};

export type Person = { look: FullLook; gender: Gender | null; age: number; height: number; face: FaceModel | null };

// ---------- analiza siatki ----------
type Rig = { names: string[]; at: Vector3[]; inv: Matrix4[]; find: (n: string) => number };
/** Dla każdej kości: jej nazwa bez strony i numer następnej kości. */
function chain(rig: Rig) {
  const plain = rig.names.map(base);
  return { plain, next: rig.names.map((name, i) => { const next = NEXT[plain[i]]; return next ? rig.find(next === "Head" || next.startsWith("spine") || next === "neck_01" ? next : next + side(name)) : -1; }) };
}
function rigOf(m: SkinnedMesh): Rig {
  const names = m.skeleton.bones.map((b) => b.name), inv = m.skeleton.boneInverses;
  return { names, inv, at: inv.map((i) => new Vector3().setFromMatrixPosition(i.clone().invert())), find: (n) => names.indexOf(n) };
}
const NEXT: Record<string, string> = {
  upperarm: "lowerarm", lowerarm: "hand", thigh: "calf", calf: "foot", clavicle: "upperarm", foot: "ball",
  spine_01: "spine_02", spine_02: "spine_03", spine_03: "neck_01", neck_01: "Head", pelvis: "spine_01",
};
const base = (n: string) => n.replace(/_[lr]$/, "");
const side = (n: string) => (n.endsWith("_l") ? "_l" : n.endsWith("_r") ? "_r" : "");
/** Dla każdego punktu: najważniejsza kość i miejsce wzdłuż niej (0 przy stawie, 1 przy następnym). */
function analyse(g: BufferGeometry, rig: Rig) {
  const n = g.attributes.position.count, idx = g.attributes.skinIndex, w = g.attributes.skinWeight, pos = g.attributes.position;
  const bone = new Int16Array(n), t = new Float32Array(n), p = new Vector3(), a = new Vector3(), { plain, next } = chain(rig);
  for (let i = 0; i < n; i++) {
    let best = 0, bw = -1;
    for (let k = 0; k < 4; k++) { const v = w.getComponent(i, k); if (v > bw) { bw = v; best = idx.getComponent(i, k); } }
    bone[i] = best;
    const j = next[best];
    if (j >= 0) { a.subVectors(rig.at[j], rig.at[best]); p.fromBufferAttribute(pos, i).sub(rig.at[best]); t[i] = p.dot(a) / a.lengthSq(); }
  }
  return { bone, t, name: (i: number) => plain[bone[i]] };
}
/** Punkty w tym samym miejscu (szwy UV) dostają jeden wspólny numer. */
function weldIds(pos: BufferAttribute | ArrayLike<number>, count: number) {
  const a = pos instanceof BufferAttribute ? pos.array : pos, at = new Map<number, number>(), id = new Int32Array(count);
  // Trzy współrzędne po 17 bitów (do ±3 m) mieszczą się w jednej liczbie.
  const q = (v: number) => Math.round(v * 2e4) + 65536;
  for (let i = 0; i < count; i++) { const k = (q(a[i * 3]) * 131072 + q(a[i * 3 + 1])) * 131072 + q(a[i * 3 + 2]), first = at.get(k); if (first === undefined) at.set(k, i); id[i] = first ?? i; }
  return id;
}

/** Odchudza części ciała, ściągając punkty do osi kości. Pakiet ma sylwetki superbohaterów. */
function slim(g: BufferGeometry, rig: Rig, amount: Record<string, number>) {
  const pos = g.attributes.position, idx = g.attributes.skinIndex, w = g.attributes.skinWeight, p = new Vector3(), q = new Vector3(), d = new Vector3(), seg = new Vector3(), { plain, next } = chain(rig);
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i); d.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const b = idx.getComponent(i, k), wt = w.getComponent(i, k), f = amount[plain[b]], j = next[b];
      if (!wt || f == null || j < 0) continue;
      seg.subVectors(rig.at[j], rig.at[b]);
      const t = MathUtils.clamp(q.subVectors(p, rig.at[b]).dot(seg) / seg.lengthSq(), 0, 1);
      q.copy(rig.at[b]).addScaledVector(seg, t);
      d.addScaledVector(q.sub(p), -(f - 1) * wt);
    }
    // Ruch w kierunku osi: przy kości ramienia punkty zbliżają się do niej.
    pos.setXYZ(i, p.x + d.x, p.y + d.y, p.z + d.z);
  }
}
/** Spłaszcza biust: u dzieci mocno, u dorosłych trochę, bo pakiet przesadza z proporcjami. */
function flatten(g: BufferGeometry, from: number, to: number, k: number) {
  // Środek piersi to najbardziej wysunięty punkt po każdej stronie; spłaszczamy łagodnie wokół niego, razem ze spodem.
  const pos = g.attributes.position, c = new Vector3(0, 0, -9);
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i); if (x > 0.03 && x < 0.2 && y > from && y < to && z > c.z) c.set(x, y, z); }
  let z0 = -9;
  for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getX(i)) < 0.015 && Math.abs(pos.getY(i) - c.y - 0.04) < 0.02) z0 = Math.max(z0, pos.getZ(i));
  if (z0 < -1) return;
  const R = 0.11;
  for (let i = 0; i < pos.count; i++) {
    const x = Math.abs(pos.getX(i)), y = pos.getY(i), z = pos.getZ(i);
    if (z <= z0 - 0.02) continue;
    const w = 1 - MathUtils.smoothstep(Math.hypot(x - c.x, (y - c.y) * 0.9), R * 0.45, R);
    if (w > 0) pos.setZ(i, z0 - 0.02 + (z - z0 + 0.02) * (1 - k * w));
  }
}

/** Ubranie: wybrany kawałek ciała wygładzony (znikają mięśnie) i odsunięty od skóry. */
function shell(src: BufferGeometry, inside: (v: number) => boolean, thick: number, rounds: number, lift = 0, deep?: (v: number) => boolean, under?: (v: number) => boolean) {
  const index = src.index!.array, keep: number[] = [];
  for (let i = 0; i < index.length; i += 3) if (inside(index[i]) && inside(index[i + 1]) && inside(index[i + 2])) keep.push(index[i], index[i + 1], index[i + 2]);
  if (!keep.length) return null;
  const used = [...new Set(keep)], map = new Map(used.map((v, i) => [v, i])), n = used.length, pos = src.attributes.position, nor = src.attributes.normal;
  const p = new Float32Array(n * 3), p0 = new Float32Array(n * 3), n0 = new Float32Array(n * 3);
  used.forEach((v, i) => { p.set([pos.getX(v), pos.getY(v), pos.getZ(v)], i * 3); n0.set([nor.getX(v), nor.getY(v), nor.getZ(v)], i * 3); });
  const id = weldIds(p, n);
  // Wspólna normalna dla punktów na szwie, żeby ubranie się nie rozchodziło.
  const sum = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) sum[id[i] * 3 + k] += n0[i * 3 + k];
  for (let i = 0; i < n; i++) { const r = id[i] * 3, l = Math.hypot(sum[r], sum[r + 1], sum[r + 2]) || 1; for (let k = 0; k < 3; k++) n0[i * 3 + k] = sum[r + k] / l; }
  p0.set(p);
  const tri = keep.map((v) => id[map.get(v)!]), near = new Map<number, Set<number>>(), edges = new Map<number, number>();
  for (let i = 0; i < tri.length; i += 3) for (let k = 0; k < 3; k++) {
    const a = tri[i + k], b = tri[i + ((k + 1) % 3)];
    if (!near.has(a)) near.set(a, new Set()); if (!near.has(b)) near.set(b, new Set());
    near.get(a)!.add(b); near.get(b)!.add(a);
    const e = a < b ? a * 1048576 + b : b * 1048576 + a; edges.set(e, (edges.get(e) ?? 0) + 1);
  }
  const roots = [...near.keys()], rim = new Set<number>();
  for (const [e, c] of edges) if (c === 1) { rim.add(Math.floor(e / 1048576)); rim.add(e % 1048576); }
  // Punkty na brzegu wygładzamy tylko wzdłuż brzegu: obszycie robi się równe i nie cofa się w głąb.
  const pull = roots.map((v) => Int32Array.from(rim.has(v) ? [...near.get(v)!].filter((u) => rim.has(u)) : near.get(v)!)), next = new Float64Array(roots.length * 3);
  // Wygładzanie Taubina (krok w przód i lekko w tył): mięśnie znikają, a ubranie się nie kurczy.
  for (let r = 0; r < rounds * 2; r++) {
    const f = r % 2 ? -0.63 : 0.6;
    for (let i = 0; i < roots.length; i++) {
      const l = pull[i], v = roots[i] * 3; let x = 0, y = 0, z = 0;
      for (let j = 0; j < l.length; j++) { const u = l[j] * 3; x += p[u]; y += p[u + 1]; z += p[u + 2]; }
      const n = l.length || 1, g = l.length ? f : 0;
      next[i * 3] = p[v] + (x / n - p[v]) * g; next[i * 3 + 1] = p[v + 1] + (y / n - p[v + 1]) * g; next[i * 3 + 2] = p[v + 2] + (z / n - p[v + 2]) * g;
    }
    for (let i = 0; i < roots.length; i++) { const v = roots[i] * 3; p[v] = next[i * 3]; p[v + 1] = next[i * 3 + 1]; p[v + 2] = next[i * 3 + 2]; }
  }
  // Brzeg: odległość w krokach od krawędzi, do ściągaczy i obszyć.
  const ring = new Map<number, number>(), queue: number[] = [];
  for (const v of rim) { ring.set(v, 0); queue.push(v); }
  for (let q = 0; q < queue.length; q++) { const v = queue[q], r = ring.get(v)!; if (r >= 8) continue; for (const u of near.get(v)!) if (!ring.has(u)) { ring.set(u, r + 1); queue.push(u); } }
  // Przy brzegu ubranie leży co najmniej „thick” nad skórą, żeby skóra nie przebijała.
  // Dalej skóra jest schowana, więc materiał może przykryć mięśnie gładko, zamiast je obrysowywać.
  for (const v of roots) {
    const need = deep?.(used[v]) ? MathUtils.lerp(thick, thick * 0.4 - 0.006, MathUtils.smoothstep(ring.get(v) ?? 8, 2, 6)) : thick;
    let d = 0; for (let k = 0; k < 3; k++) d += (p[v * 3 + k] - p0[v * 3 + k]) * n0[v * 3 + k];
    const push = Math.max(0, need - d); for (let k = 0; k < 3; k++) p[v * 3 + k] += n0[v * 3 + k] * push;
    // Część schowana pod inną warstwą chowa się w głąb, żeby nie przebijała przez materiał nad nią.
    if (under?.(used[v])) for (let k = 0; k < 3; k++) p[v * 3 + k] = p0[v * 3 + k] - n0[v * 3 + k] * 0.012;
    p[v * 3 + 1] += lift;
  }
  const g = new BufferGeometry(), out = new Float32Array(n * 3), edge = new Float32Array(n);
  for (let i = 0; i < n; i++) { out.set(p.subarray(id[i] * 3, id[i] * 3 + 3), i * 3); const r = ring.get(id[i]); edge[i] = r == null || r > 3 ? 0 : 1 - r / 3; }
  g.setAttribute("position", new Float32BufferAttribute(out, 3));
  for (const name of ["uv", "skinIndex", "skinWeight"]) {
    const a = src.attributes[name] as BufferAttribute, o = new (a.array.constructor as Float32ArrayConstructor)(n * a.itemSize);
    used.forEach((v, i) => { for (let k = 0; k < a.itemSize; k++) o[i * a.itemSize + k] = a.array[v * a.itemSize + k]; });
    g.setAttribute(name, new BufferAttribute(o, a.itemSize, a.normalized));
  }
  g.setAttribute("edge", new Float32BufferAttribute(edge, 1));
  g.setIndex(keep.map((v) => map.get(v)!));
  smoothNormals(g);
  return g;
}
function smoothNormals(g: BufferGeometry) {
  g.computeVertexNormals();
  const pos = g.attributes.position, nor = g.attributes.normal, id = weldIds(pos as BufferAttribute, pos.count), s = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) for (let k = 0; k < 3; k++) s[id[i] * 3 + k] += nor.getComponent(i, k);
  for (let i = 0; i < pos.count; i++) { const r = id[i] * 3, l = Math.hypot(s[r], s[r + 1], s[r + 2]) || 1; nor.setXYZ(i, s[r] / l, s[r + 1] / l, s[r + 2] / l); }
}

// ---------- materiały ----------
/** Na samym konturze normalna wychodzi poza zakres i odblask robi się nieskończony: białe iskry, najbardziej widoczne na ciemnym tle. */
const NO_SPARKS = `#include <lights_fragment_end>
  reflectedLight.directSpecular = min( reflectedLight.directSpecular, vec3( 0.35 ) );
  reflectedLight.indirectSpecular = min( reflectedLight.indirectSpecular, vec3( 0.35 ) );
  #ifdef USE_SHEEN
    sheenSpecularDirect = min( sheenSpecularDirect, vec3( 0.18 ) ); sheenSpecularIndirect = min( sheenSpecularIndirect, vec3( 0.18 ) );
  #endif`;
/** Skóra przepuszcza trochę światła: krawędź cienia robi się ciepła zamiast szarej. */
function softLight(m: MeshPhysicalMaterial, wrap = "0.34, 0.15, 0.09") {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace("#include <lights_physical_pars_fragment>", ShaderChunk.lights_physical_pars_fragment.replace("vec3 irradiance = dotNL * directLight.color;",
      `vec3 wrap = vec3( ${wrap} ); vec3 irradiance = saturate( ( dot( geometryNormal, directLight.direction ) + wrap ) / ( 1.0 + wrap ) ) * directLight.color;`))
      .replace("#include <lights_fragment_end>", NO_SPARKS);
  };
  m.customProgramCacheKey = () => `soft${wrap}`;
  return m;
}
let knit: CanvasTexture | null = null;
/** Drobny splot materiału jako mapa wypukłości. */
function weave() {
  if (knit) return knit;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const x = c.getContext("2d")!, img = x.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let i = 0; i < 128; i++) { const v = 128 + Math.sin(i * 1.6) * 30 + Math.sin(y * 1.6 + i * 0.8) * 30 + (Math.random() - 0.5) * 40, o = (y * 128 + i) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = v; img.data[o + 3] = 255; }
  x.putImageData(img, 0, 0);
  knit = new CanvasTexture(c); knit.wrapS = knit.wrapT = RepeatWrapping; knit.repeat.set(26, 26);
  return knit;
}
type Pattern = "plain" | "shirt" | "hoodie" | "suit" | "jacket" | "jeans" | "shoes" | "skirt" | "stripes" | "checks" | "sweater" | "stars" | "wave" | "varsity";
const KIND: Record<Pattern, number> = { plain: 0, shirt: 1, hoodie: 2, suit: 3, jacket: 4, jeans: 5, shoes: 6, skirt: 7, stripes: 8, checks: 9, sweater: 10, stars: 11, wave: 12, varsity: 13 };
function fabric(color: Color, pattern: Pattern, y: { waist: number; chest: number; neck: number; foot: number }, accent = new Color("#f4f4f6"), sheen = 0.5) {
  const m = new MeshPhysicalMaterial({ color, roughness: pattern === "shoes" ? 0.55 : pattern === "jacket" ? 0.6 : 0.88, sheen, sheenRoughness: 0.6, sheenColor: color.clone().lerp(new Color("#fff"), 0.4), side: DoubleSide, bumpMap: weave(), bumpScale: pattern === "shoes" ? 0.1 : 0.35 });
  m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    s.uniforms.uY = { value: new Vector4(y.waist, y.chest, y.neck, y.foot) }; s.uniforms.uAccent = { value: accent };
    s.vertexShader = `attribute float edge; varying vec3 vRest; varying float vEdge;\n${s.vertexShader}`.replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = position; vEdge = edge;");
    s.fragmentShader = `uniform vec4 uY; uniform vec3 uAccent; varying vec3 vRest; varying float vEdge;\n${s.fragmentShader}`.replace("#include <lights_fragment_end>", NO_SPARKS).replace("#include <color_fragment>", `#include <color_fragment>
      vec3 P = vRest; float front = smoothstep( -0.03, 0.0, P.z ); int kind = ${KIND[pattern]};
      if ( kind == 1 || kind == 3 ) {
        float vTop = uY.y - 0.12;
        float placket = ( 1.0 - smoothstep( 0.009, 0.011, abs( P.x ) ) ) * front * step( uY.x, P.y );
        float by = mod( P.y - uY.x, 0.075 ); float button = ( 1.0 - smoothstep( 0.004, 0.0052, length( vec2( P.x, by - 0.04 ) ) ) ) * placket;
        if ( kind == 1 ) { diffuseColor.rgb *= 1.0 - 0.07 * placket; diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.93 ), button ); }
        else {
          float v = front * step( vTop, P.y ) * ( 1.0 - smoothstep( ( P.y - vTop ) * 0.5, ( P.y - vTop ) * 0.5 + 0.002, abs( P.x ) ) );
          float tie = ( 1.0 - smoothstep( 0.0105 + ( uY.z - P.y ) * 0.04, 0.012 + ( uY.z - P.y ) * 0.04, abs( P.x ) ) ) * step( uY.z - 0.06, -P.y + 2.0 * uY.z - 0.06 );
          vec3 shirt = mix( vec3( 0.95 ), uAccent, tie );
          float lapel = ( 1.0 - smoothstep( 0.0, 0.004, abs( abs( P.x ) - ( P.y - vTop ) * 0.5 - 0.006 ) ) ) * front * step( vTop, P.y );
          diffuseColor.rgb = mix( diffuseColor.rgb * ( 1.0 - 0.25 * lapel ), shirt, v );
          float b2 = ( 1.0 - smoothstep( 0.0045, 0.0055, min( length( vec2( P.x, P.y - vTop + 0.035 ) ), length( vec2( P.x, P.y - vTop + 0.105 ) ) ) ) ) * front;
          diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 0.45, b2 );
        }
      }
      if ( kind == 2 ) {
        float h = P.y - uY.x; float pocket = front * step( 0.02, h ) * step( h, 0.15 ) * ( 1.0 - step( 0.11 - h * 0.25, abs( P.x ) ) );
        float seam = pocket * ( 1.0 - smoothstep( 0.0, 0.003, min( abs( h - 0.15 ), abs( abs( P.x ) - ( 0.11 - h * 0.25 ) ) ) ) );
        diffuseColor.rgb *= ( 1.0 - 0.05 * pocket ) * ( 1.0 - 0.3 * seam );
        diffuseColor.rgb *= 1.0 - vEdge * ( 0.1 + 0.08 * sin( atan( P.x, P.z ) * 120.0 + P.y * 40.0 ) );
      }
      if ( kind == 4 ) {
        float zip = ( 1.0 - smoothstep( 0.003, 0.0045, abs( P.x ) ) ) * front * step( uY.x - 0.05, P.y );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.75, 0.76, 0.8 ), zip );
        diffuseColor.rgb *= 1.0 - vEdge * 0.15;
      }
      if ( kind == 5 ) {
        diffuseColor.rgb *= 0.93 + 0.07 * sin( ( P.x * 0.7 + P.y ) * 2200.0 ) + 0.04 * sin( P.y * 310.0 + P.x * 90.0 );
        diffuseColor.rgb *= 1.0 - vEdge * 0.25;
      }
      if ( kind == 6 ) {
        float sole = 1.0 - smoothstep( uY.w + 0.018, uY.w + 0.022, P.y );
        diffuseColor.rgb = mix( diffuseColor.rgb, uAccent, sole );
      }
      // Ubrania z Garderoby. „ramie” to rękaw: w pozie wyjściowej ręce są rozłożone na boki.
      if ( kind >= 8 ) {
        vec3 base = diffuseColor.rgb; float h = P.y - uY.x, lum = dot( base, vec3( 0.3, 0.6, 0.1 ) );
        vec3 pale = lum > 0.55 ? base * vec3( 0.32, 0.38, 0.52 ) : mix( base, vec3( 1.0 ), 0.86 );
        float ramie = smoothstep( 0.185, 0.195, abs( P.x ) ), along = mix( P.y, abs( P.x ), ramie );
        if ( kind == 8 ) diffuseColor.rgb = mix( base, pale, smoothstep( 0.45, 0.55, abs( fract( along / 0.052 ) - 0.5 ) * 2.0 ) );
        if ( kind == 9 ) {
          float u = smoothstep( 0.46, 0.54, abs( fract( mix( P.x, P.y, ramie ) / 0.075 ) - 0.5 ) * 2.0 ), v = smoothstep( 0.46, 0.54, abs( fract( along / 0.075 ) - 0.5 ) * 2.0 );
          diffuseColor.rgb = mix( base, pale, ( u + v ) * 0.36 );
        }
        if ( kind == 10 ) {
          float a = atan( P.x, P.z ) * 0.17; float band = step( abs( h - 0.27 ), 0.07 ) * ( 1.0 - ramie );
          vec2 q = vec2( abs( fract( a / 0.06 ) - 0.5 ) * 2.0, ( h - 0.27 ) / 0.045 );
          float zig = 1.0 - smoothstep( 0.16, 0.24, abs( abs( q.y ) - q.x ) ), edge2 = step( 0.058, abs( h - 0.27 ) );
          diffuseColor.rgb = mix( base, pale, band * max( zig, edge2 ) );
          diffuseColor.rgb = mix( diffuseColor.rgb, pale, ramie * step( abs( abs( P.x ) - 0.36 ), 0.02 ) );
          diffuseColor.rgb *= 0.94 + 0.06 * sin( P.y * 900.0 ) * sin( ( P.x + P.z ) * 700.0 );
        }
        if ( kind == 11 ) {
          vec2 cell = vec2( P.x + step( 0.0, P.z ) * 0.31, P.y ) / 0.082; vec2 id = floor( cell ), f = fract( cell ) - 0.5;
          float r1 = fract( sin( dot( id, vec2( 12.9, 78.2 ) ) ) * 43758.5 ); f += ( vec2( r1, fract( r1 * 7.0 ) ) - 0.5 ) * 0.4;
          float an = atan( f.y, f.x ), rad = 0.11 + 0.055 * cos( an * 5.0 - 1.57 );
          diffuseColor.rgb = mix( base, vec3( 1.0, 0.8, 0.36 ), ( 1.0 - smoothstep( rad, rad + 0.03, length( f ) ) ) * step( 0.35, r1 ) );
        }
        if ( kind == 12 ) {
          float w = P.y + 0.014 * sin( mix( atan( P.x, P.z ) * 9.0, P.x * 60.0, ramie ) ); float k = ( w - uY.x ) / 0.1;
          vec3 deep = mix( base, vec3( 0.04, 0.3, 0.36 ), 0.65 );
          diffuseColor.rgb = k < 0.5 ? deep : k < 1.2 ? mix( base, deep, 0.5 ) : k < 1.45 ? pale : base;
        }
        if ( kind == 13 ) {
          diffuseColor.rgb = mix( base, vec3( 0.95, 0.93, 0.88 ), ramie );
          float hem = step( h, 0.0 ) * step( 0.35, abs( fract( h / 0.022 ) - 0.5 ) * 2.0 );
          diffuseColor.rgb = mix( diffuseColor.rgb, pale, hem * ( 1.0 - ramie ) );
          float line = ( 1.0 - smoothstep( 0.003, 0.0045, abs( P.x ) ) ) * front; diffuseColor.rgb *= 1.0 - 0.4 * line;
          float snap = ( 1.0 - smoothstep( 0.006, 0.0075, length( vec2( P.x - 0.013, mod( h, 0.08 ) - 0.04 ) ) ) ) * front * step( 0.0, h );
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.97 ), snap );
        }
        diffuseColor.rgb *= 1.0 - vEdge * 0.12;
      }
      if ( kind == 7 ) diffuseColor.rgb *= 0.92 + 0.08 * cos( atan( P.x, P.z + 0.04 ) * 26.0 );
    `);
  };
  m.customProgramCacheKey = () => `fabric${pattern}`;
  return m;
}

// ---------- wygląd ----------
/** Mnożnik tekstury skóry. Brązowa i ciemna mają osobną teksturę. */
const SKIN: Record<FullLook["skin"], [number, number, number]> = {
  porcelain: [1.12, 1.1, 1.12], light: [1.03, 1, 0.98], warm: [0.92, 0.82, 0.72], olive: [0.8, 0.66, 0.5], brown: [1.12, 1.02, 0.95], dark: [0.68, 0.6, 0.58],
};
/** Dla jakiej głowy zrobiono fryzurę. */
const HAIR_FROM: Record<string, "f" | "m"> = { hair_long: "f", hair_buns: "f", hair_buzzedfemale: "f", hair_buzzed: "m", hair_simpleparted: "m", hair_beard: "m" };
const WAVES: Record<string, [number, number]> = { straight: [0, 0], wavy: [0.006, 34], curly: [0.011, 70] };
function hairMaterial(src: MeshStandardMaterial, color: Color, texture: string, repeat?: [number, number]) {
  let map = src.map;
  if (repeat && map) { map = map.clone(); map.wrapS = map.wrapT = RepeatWrapping; map.repeat.set(...repeat); map.needsUpdate = true; }
  const m = new MeshStandardMaterial({ map, normalMap: repeat ? null : src.normalMap, color, roughness: 0.5, side: DoubleSide });
  if (src.normalScale) m.normalScale.copy(src.normalScale);
  const [amp, freq] = WAVES[texture];
  if (amp) {
    m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", `vec2 hairUv = vMapUv + vec2( sin( vMapUv.y * ${freq.toFixed(1)} + vMapUv.x * 18.0 ) * ${amp.toFixed(4)}, 0.0 );\n${ShaderChunk.map_fragment.replaceAll("vMapUv", "hairUv")}`); };
    m.customProgramCacheKey = () => `hair${texture}`;
  }
  return m;
}

/** Rurka o zmiennej grubości, np. kucyk albo pasmo warkocza. */
function strand(points: Vector3[], radius: (t: number) => number, around = 14, along = 40) {
  const curve = new CatmullRomCurve3(points), frames = curve.computeFrenetFrames(along, false), pos: number[] = [], uv: number[] = [], index: number[] = [];
  for (let j = 0; j <= along; j++) {
    const t = j / along, c = curve.getPointAt(t), r = radius(t);
    for (let i = 0; i <= around; i++) { const a = (i / around) * Math.PI * 2; const d = frames.normals[j].clone().multiplyScalar(Math.cos(a)).addScaledVector(frames.binormals[j], Math.sin(a)); pos.push(c.x + d.x * r, c.y + d.y * r, c.z + d.z * r); uv.push(i / around, t); }
  }
  for (let j = 0; j < along; j++) for (let i = 0; i < around; i++) { const a = j * (around + 1) + i, b = a + around + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new BufferGeometry(); g.setAttribute("position", new Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

type Box = { min: Vector3; max: Vector3; c: Vector3; s: Vector3 };
/** Rozmiar głowy w danym pliku: według niego dopasowujemy fryzury zrobione dla drugiej płci. */
function headOf(g: BufferGeometry, rig: Rig): Box {
  const a = analyse(g, rig), h = rig.find("Head"), pos = g.attributes.position, min = new Vector3(9, 9, 9), max = new Vector3(-9, -9, -9), p = new Vector3();
  for (let i = 0; i < pos.count; i++) if (a.bone[i] === h && pos.getY(i) > rig.at[h].y + 0.02) { p.fromBufferAttribute(pos, i); min.min(p); max.max(p); }
  return { min, max, c: min.clone().add(max).multiplyScalar(0.5), s: max.clone().sub(min) };
}
const bodyMesh = (g: GLTF) => { let best: SkinnedMesh | null = null; g.scene.traverse((o) => { if ((o as SkinnedMesh).isSkinnedMesh && (!best || (o as SkinnedMesh).geometry.attributes.position.count > best.geometry.attributes.position.count)) best = o as SkinnedMesh; }); return best! as SkinnedMesh; };
/** Głowy z obu plików (wynik headOf: najmniejsze i największe x, y, z), żeby dla samej miary nie pobierać całego drugiego ciała. */
const HEADS = {
  f: [-0.0888824462890625, 1.5698699951171875, -0.1128997802734375, 0.0888824462890625, 1.7666473388671875, 0.1119232177734375],
  m: [-0.09063720703125, 1.61993408203125, -0.10614013671875, 0.09063720703125, 1.8100738525390625, 0.11517333984375],
};
const headBox = (sex: "f" | "m"): Box => { const [a, b, c, d, e, f] = HEADS[sex], min = new Vector3(a, b, c), max = new Vector3(d, e, f); return { min, max, c: min.clone().add(max).multiplyScalar(0.5), s: max.clone().sub(min) }; };

export class Human {
  group = new Group();
  /** Wysokość oczu w metrach, dla kamery. */
  eyes = 1.6;
  private inner = new Group();
  private garbage: { dispose(): void }[] = [];
  private bones: Record<string, Bone> = {};
  private rest: Record<string, Quaternion> = {};
  private parent: Record<string, Quaternion> = {};
  private wave: Record<string, Quaternion> = {};
  private faces: SkinnedMesh[] = [];
  private eyeballs: Mesh[] = [];
  private turn = 0;
  private t = 0;
  private blink = 2.5;
  private mood = 0.35;
  constructor() { this.group.add(this.inner); }

  /** Buduje postać na nowo. Gdy w międzyczasie przyjdzie nowsza zmiana, starsza się wycofuje. */
  async build({ look, gender, age, height, face }: Person): Promise<boolean> {
    const turn = ++this.turn, { sex, skin: skinFile, hair: hairFile, beard } = parts(look, gender, face?.kind);
    /** Oddaje przeglądarce chwilę między cięższymi krokami, żeby strona się nie zacinała. */
    const breathe = async () => { await new Promise((r) => setTimeout(r)); return turn === this.turn; };
    const [src, skinMap, hairSrc, beardSrc] = await Promise.all([gltf(sex), picture(skinFile), hairFile ? gltf(hairFile) : null, beard ? gltf("hair_beard") : null]);
    const hairBox = hairFile && HAIR_FROM[hairFile] !== sex ? headBox(HAIR_FROM[hairFile]) : null, beardBox = beard && sex !== "m" ? headBox("m") : null, ownBody = bodyMesh(src), ownBox = headOf(ownBody.geometry, rigOf(ownBody));
    if (ownBox.max.distanceTo(headBox(sex).max) > 1e-4) console.warn("Pliki postaci się zmieniły: popraw HEADS w toon.ts.");
    if (turn !== this.turn) return false;

    const garbage: { dispose(): void }[] = [], root = cloneRig(src.scene), inner = new Group();
    inner.add(root); root.updateMatrixWorld(true);
    let body!: SkinnedMesh, eyesSrc!: SkinnedMesh, browsSrc!: SkinnedMesh;
    root.traverse((o) => { const m = o as SkinnedMesh; if (!m.isSkinnedMesh) return; m.frustumCulled = false; if (/eye/i.test(m.name) && !/brow/i.test(m.name)) eyesSrc = m; else if (/brow|^face$/i.test(m.name)) browsSrc = m; });
    body = root.getObjectByName(bodyMesh(src).name) as SkinnedMesh;
    const rig = rigOf(body), bone = (n: string) => body.skeleton.bones[rig.find(n)];
    const at = (n: string) => rig.at[rig.find(n)], young = age < 16, teen = age < 18;

    // ---------- ciało ----------
    const g = body.geometry.clone(); garbage.push(g);
    slim(g, rig, sex === "m"
      ? { upperarm: 0.68, lowerarm: 0.78, clavicle: 0.82, neck_01: 0.9, spine_03: young ? 0.86 : 0.93, spine_02: young ? 0.9 : 0.96, thigh: 0.86, calf: 0.86 }
      : { upperarm: 0.84, lowerarm: 0.9, neck_01: 0.92, clavicle: 0.92, thigh: young ? 0.9 : 0.97, calf: 0.95, spine_03: young ? 0.92 : 1 });
    if (sex === "f") flatten(g, at("spine_02").y - 0.02, at("spine_03").y + 0.1, young ? 0.85 : teen ? 0.65 : 0.4);
    if (!await breathe()) return false;
    const eyeCentre = (s: number) => { const p = eyesSrc.geometry.attributes.position, c = new Vector3(); let n = 0; for (let i = 0; i < p.count; i++) if (p.getX(i) * s > 0) { c.x += p.getX(i); c.y += p.getY(i); c.z += p.getZ(i); n++; } return c.divideScalar(n); };
    const eyeL = eyeCentre(1), eyeR = eyeCentre(-1), eyeR0 = (() => { const p = eyesSrc.geometry.attributes.position; let r = 0; for (let i = 0; i < p.count; i++) if (p.getX(i) > 0) r = Math.max(r, Math.abs(p.getY(i) - eyeL.y)); return r; })();
    if (face) shapeFace(g, rig, face.shape, eyeL);
    const A = analyse(g, rig), pos = g.attributes.position;
    smoothNormals(g);

    // Skóra: kolor z wyboru albo ze zdjęcia. Piegi dorysowujemy na policzkach.
    const canvas = document.createElement("canvas"), img = skinMap.image as HTMLImageElement; canvas.width = img.width; canvas.height = img.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!; ctx.drawImage(img, 0, 0);
    const uv = g.attributes.uv, cheeks: number[][] = [];
    for (let i = 0; i < pos.count; i++) {
      const x = Math.abs(pos.getX(i)), y = pos.getY(i);
      if (A.name(i) === "Head" && pos.getZ(i) > eyeL.z - 0.02 && y < eyeL.y - 0.012 && y > eyeL.y - 0.045 && x > 0.018 && x < 0.052) cheeks.push([uv.getX(i) * canvas.width, uv.getY(i) * canvas.height]);
    }
    const tint = new Color().setRGB(...SKIN[look.skin]);
    if (face) {
      const lin = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), avg = [0, 0, 0];
      for (const [x, y] of cheeks) { const d = ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data; for (let k = 0; k < 3; k++) avg[k] += lin(d[k] / 255) / cheeks.length; }
      tint.setRGB(...(face.tint.map((v, k) => MathUtils.clamp(v / (avg[k] || 1), 0.2, 3)) as [number, number, number]));
    }
    if (look.freckles === "yes") {
      ctx.fillStyle = "rgba(122, 64, 38, 0.42)";
      for (const [x, y] of cheeks) for (let k = 0; k < 3; k++) { const r = canvas.width / 1100 * (0.8 + Math.random() * 0.9); ctx.beginPath(); ctx.arc(x + (Math.random() - 0.5) * canvas.width * 0.03, y + (Math.random() - 0.5) * canvas.width * 0.03, r, 0, Math.PI * 2); ctx.fill(); }
    }
    const skinTexture = new CanvasTexture(canvas); skinTexture.flipY = false; skinTexture.colorSpace = SRGBColorSpace; skinTexture.anisotropy = 8; garbage.push(skinTexture);
    const own = body.material as MeshStandardMaterial;
    const skin = softLight(new MeshPhysicalMaterial({ map: skinTexture, normalMap: own.normalMap, normalScale: own.normalScale, roughnessMap: own.roughnessMap, roughness: 0.9, color: tint, sheen: 0.3, sheenRoughness: 0.5, sheenColor: new Color("#ffd2bd"), specularIntensity: 0.5 }));
    garbage.push(skin);

    // ---------- mimika: mruganie, uśmiech, smutek ----------
    const red = (i: number) => { const d = ctx.getImageData(Math.round(uv.getX(i) * canvas.width), Math.round(uv.getY(i) * canvas.height), 1, 1).data; return (d[0] - d[1]) / Math.max(1, d[0]); };
    const mouthCand: number[] = [];
    for (let i = 0; i < pos.count; i++) if (A.name(i) === "Head" && pos.getZ(i) > eyeL.z && Math.abs(pos.getX(i)) < 0.035 && pos.getY(i) < eyeL.y - 0.05 && pos.getY(i) > eyeL.y - 0.1) mouthCand.push(i);
    const reds = mouthCand.map(red).sort((a, b) => a - b), cut = reds[Math.floor(reds.length * 0.75)] ?? 1, lips = mouthCand.filter((i) => red(i) >= cut);
    const corner = [1, -1].map((s) => lips.reduce((best, i) => (pos.getX(i) * s > pos.getX(best) * s ? i : best), lips[0] ?? 0)).map((i) => new Vector3().fromBufferAttribute(pos, i));
    const smile = new Float32Array(pos.count * 3), sad = new Float32Array(pos.count * 3), shut = new Float32Array(pos.count * 3), p = new Vector3(), q = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      if (A.name(i) !== "Head") continue;
      p.fromBufferAttribute(pos, i);
      corner.forEach((c, k) => {
        const s = k ? -1 : 1, d2 = p.distanceToSquared(c), gm = Math.exp(-d2 / 0.016 ** 2), gc = Math.exp(-p.distanceToSquared(q.set(c.x + s * 0.012, c.y + 0.02, c.z)) / 0.02 ** 2);
        smile[i * 3] += s * 0.0025 * gm; smile[i * 3 + 1] += 0.006 * gm + 0.0022 * gc; smile[i * 3 + 2] += -0.0018 * gm + 0.0015 * gc;
        sad[i * 3] += s * 0.001 * gm; sad[i * 3 + 1] -= 0.0045 * gm;
      });
      // Górna powieka obraca się wokół środka oka i zasłania gałkę.
      for (const c of [eyeL, eyeR]) {
        const d = p.distanceTo(c);
        if (d > eyeR0 + 0.009 || p.y < c.y - 0.001 || p.z < c.z - 0.002) continue;
        const w = 1 - MathUtils.smoothstep(d, eyeR0 + 0.002, eyeR0 + 0.009), a = 0.95 * w * MathUtils.smoothstep(p.y - c.y, -0.001, 0.004);
        const y = p.y - c.y, z = p.z - c.z, ny = y * Math.cos(a) - z * Math.sin(a), nz = y * Math.sin(a) + z * Math.cos(a);
        shut[i * 3 + 1] += ny - y; shut[i * 3 + 2] += nz - z;
      }
    }
    g.morphTargetsRelative = true;
    g.morphAttributes.position = [new Float32BufferAttribute(shut, 3), new Float32BufferAttribute(smile, 3), new Float32BufferAttribute(sad, 3)];

    if (!await breathe()) return false;

    // ---------- ubranie ----------
    const ys = { waist: at("pelvis").y + (sex === "m" ? 0.055 : 0.06), chest: at("spine_03").y, neck: at("neck_01").y, foot: 0 };
    let foot = 9; for (let i = 0; i < pos.count; i++) foot = Math.min(foot, pos.getY(i)); ys.foot = foot;
    const neck = at("neck_01");
    // Każda część ubrania jako warunek na punkt skóry. „m” to zapas w metrach: skórę chowamy tylko z zapasem
    // od brzegu, bo przy brzegu ubranie odstaje i bez skóry pod spodem widać by było przez nie na wylot.
    const torso = (i: number, m = 0) => {
      const n = A.name(i), y = pos.getY(i);
      // Dekolt jako elipsa: z przodu niżej niż z tyłu.
      const front = pos.getZ(i) > neck.z, x = pos.getX(i), dy = y - (neck.y + (front ? -0.012 : 0.01)), rx = 0.075 + m, ry = 0.04 + m;
      if (n === "Head" || (x / rx) ** 2 + (dy / ry) ** 2 < 1 || (Math.abs(x) < rx && dy > 0)) return false;
      // Dół ubrania wyznacza wysokość, a nie granica kości: obszycie jest wtedy proste.
      return (n === "spine_01" || n === "spine_02" || n === "spine_03" || n === "clavicle" || n === "pelvis" || n === "thigh" || n === "neck_01") && y > ys.waist - 0.09 + m;
    };
    const sleeve = (len: number) => (i: number, m = 0) => { const n = A.name(i), l = len - m / 0.25; return (n === "upperarm" && A.t[i] < l) || (n === "lowerarm" && A.t[i] < l - 1); };
    const legs = (i: number, m = 0) => { const n = A.name(i), y = pos.getY(i); return (n === "calf" && A.t[i] < 0.9 - m / 0.45) || ((n === "thigh" || n === "pelvis" || n === "spine_01") && y < ys.waist + 0.03 - m); };
    const feet = (i: number, m = 0) => { const n = A.name(i); return n === "foot" || n === "ball" || (n === "calf" && A.t[i] > 0.86 + m / 0.45); };
    const outfit = look.outfit, cloth = new Color(option("outfitColor", look.outfitColor).hex!), skirt = outfit === "dress";
    const EXTRA: Partial<Record<typeof outfit, { len: number; thick: number; pattern: Pattern }>> = {
      stripes: { len: 0.55, thick: 0.009, pattern: "stripes" }, checks: { len: 1.93, thick: 0.009, pattern: "checks" }, sweater: { len: 1.92, thick: 0.018, pattern: "sweater" },
      stars: { len: 1.92, thick: 0.016, pattern: "stars" }, wave: { len: 1.92, thick: 0.016, pattern: "wave" }, varsity: { len: 1.93, thick: 0.02, pattern: "varsity" },
    };
    const top = EXTRA[outfit] ?? (outfit === "tshirt" ? { len: 0.55, thick: 0.009, pattern: "plain" as Pattern } : outfit === "shirt" || outfit === "dress" ? { len: 1.93, thick: 0.008, pattern: "shirt" as Pattern }
      : outfit === "hoodie" ? { len: 1.92, thick: 0.016, pattern: "hoodie" as Pattern } : outfit === "jacket" ? { len: 1.93, thick: 0.02, pattern: "jacket" as Pattern } : { len: 1.93, thick: 0.017, pattern: "suit" as Pattern });
    const arms = sleeve(top.len), upper = (i: number, m = 0) => torso(i, m) || arms(i, m);
    const covered: ((i: number, m: number) => boolean)[] = [upper, feet], hiddenAt = (v: number) => covered.some((f) => f(v, 0.03));
    const skinned = (geo: BufferGeometry, mat: Material, order = 0) => {
      const m = new SkinnedMesh(geo, mat); m.bind(body.skeleton, body.bindMatrix); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.renderOrder = order;
      // Warstwa wierzchnia (bluza na spodniach) wygrywa tam, gdzie leżą prawie w tym samym miejscu.
      if (order) { mat.polygonOffset = true; mat.polygonOffsetFactor = -2 * order; mat.polygonOffsetUnits = -6 * order; }
      body.parent!.add(m); garbage.push(geo, mat); return m;
    };
    const suitDark = outfit === "suit" ? cloth.clone().multiplyScalar(0.85) : null;
    if (!skirt) {
      covered.push(legs);
      const gl = shell(g, legs, 0.007, 12, 0, hiddenAt, (v) => upper(v, 0.03));
      if (gl) skinned(gl, fabric(suitDark ?? new Color("#46689b"), suitDark ? "plain" : "jeans", ys, undefined, 0.3));
    } else {
      skinned(skirtGeometry(g, A, ys.waist - 0.03, at("calf_l").y + 0.07, body, rig), fabric(cloth.clone().multiplyScalar(0.8), "skirt", ys));
    }
    if (!await breathe()) return false;
    const gt = shell(g, upper, top.thick, 45, 0, hiddenAt);
    if (gt) skinned(gt, fabric(outfit === "suit" ? cloth.clone().multiplyScalar(0.85) : cloth, top.pattern, ys, outfit === "suit" ? new Color("#9b2f3a") : undefined), 1);
    if (!await breathe()) return false;
    const gs = shell(g, feet, 0.008, 5);
    if (gs) skinned(gs, fabric(new Color(outfit === "suit" ? "#3b2c26" : "#f3f3f5"), "shoes", ys, new Color(outfit === "suit" ? "#1d1714" : "#c9ccd4"), 0.2));

    if (look.hairStyle === "headscarf") {
      const wrap = (i: number, m = 0) => {
        const n = A.name(i), x = pos.getX(i), y = pos.getY(i), faceHole = pos.getZ(i) > ownBox.c.z + 0.035 - m && (x / (0.06 + m)) ** 2 + ((y - eyeL.y + 0.03) / (0.075 + m)) ** 2 < 1;
        return !faceHole && (n === "Head" || n === "neck_01" || (n === "spine_03" && y > neck.y - 0.05 + m && Math.abs(x) < 0.12 - m));
      };
      const scarf = shell(g, wrap, 0.018, 90);
      if (scarf) skinned(scarf, fabric(new Color("#c08aa0"), "plain", ys, undefined, 0.6), 2);
      // Uszy i skóra głowy zostają pod chustą.
      covered.push((i, m) => wrap(i, m * 0.6));
    }

    // Skóra pod ubraniem znika, żeby nigdzie nie przebijała.
    const index = g.index!.array, visible: number[] = [], hidden = hiddenAt;
    for (let i = 0; i < index.length; i += 3) if (!(hidden(index[i]) && hidden(index[i + 1]) && hidden(index[i + 2]))) visible.push(index[i], index[i + 1], index[i + 2]);
    g.setIndex(visible);
    body.geometry = g; body.updateMorphTargets(); body.material = skin; body.castShadow = body.receiveShadow = true;
    this.faces = [body];

    // ---------- rzeczy na głowie: przyczepione do kości głowy ----------
    const head = bone("Head"), toHead = rig.inv[rig.find("Head")], onHead = (o: Object3D) => { head.add(o); return o; };
    const solid = (geo: BufferGeometry, mat: Material) => { geo.applyMatrix4(toHead); const m = new Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; onHead(m); garbage.push(geo, mat); return m; };
    const hairColor = new Color(option("hairColor", look.hairColor).hex), hairTone = hairColor.clone().multiplyScalar(1.6);
    const fit = (geo: BufferGeometry, from: Box | null) => {
      if (!from) return geo;
      const s = ownBox.s.clone().divide(from.s), p2 = geo.attributes.position;
      for (let i = 0; i < p2.count; i++) p2.setXYZ(i, ownBox.c.x + (p2.getX(i) - from.c.x) * s.x, ownBox.c.y + (p2.getY(i) - from.c.y) * s.y, ownBox.c.z + (p2.getZ(i) - from.c.z) * s.z);
      return geo;
    };
    const firstMesh = (gt: GLTF) => { let m: Mesh | null = null; gt.scene.traverse((o) => { if ((o as Mesh).isMesh && !m) m = o as Mesh; }); return m! as Mesh; };

    // Brwi w kolorze włosów, oczy z tęczówką w wybranym kolorze.
    browsSrc.material = new MeshStandardMaterial({ map: (browsSrc.material as MeshStandardMaterial).map, color: look.hairStyle === "headscarf" || look.hairStyle === "bald" ? new Color("#4a3428") : hairColor.clone().multiplyScalar(1.1), roughness: 0.8 });
    garbage.push(browsSrc.material as Material);
    eyesSrc.visible = false;
    const eyeMat = irisMaterial(eyesSrc.material as MeshStandardMaterial, new Color(option("eyes", look.eyes).hex)); garbage.push(eyeMat);
    this.eyeballs = [eyeL, eyeR].map((c, k) => {
      const geo = eyesSrc.geometry.clone(), p3 = geo.attributes.position, keep: number[] = [], ix = geo.index!.array;
      for (let i = 0; i < ix.length; i += 3) if (p3.getX(ix[i]) * (k ? -1 : 1) > 0) keep.push(ix[i], ix[i + 1], ix[i + 2]);
      geo.setIndex(keep); geo.deleteAttribute("skinIndex"); geo.deleteAttribute("skinWeight");
      geo.translate(-c.x, -c.y, -c.z);
      const m = new Mesh(geo, eyeMat), local = c.clone().applyMatrix4(toHead); m.position.copy(local); onHead(m); garbage.push(geo);
      return m;
    });

    if (hairSrc && hairFile) {
      const hm = firstMesh(hairSrc), geo = fit(hm.geometry.clone(), hairBox);
      geo.deleteAttribute("skinIndex"); geo.deleteAttribute("skinWeight");
      if (look.hairStyle === "long") longer(geo, eyeL.y - 0.07);
      solid(geo, hairMaterial(hm.material as MeshStandardMaterial, hairTone, look.hairTexture));
      const back = ownBox.min.z, c = ownBox.c;
      if (look.hairStyle === "ponytail") {
        const tail = strand([new Vector3(0, c.y + 0.005, back + 0.012), new Vector3(0, c.y - 0.03, back - 0.03), new Vector3(0, c.y - 0.12, back - 0.045), new Vector3(0, c.y - 0.23, back - 0.03), new Vector3(0, c.y - 0.3, back - 0.02)],
          (t) => 0.033 * (1 - t * 0.7) * (t < 0.08 ? 0.75 + t * 3 : 1) * (1 - MathUtils.smoothstep(t, 0.8, 1) * 0.85));
        solid(tail, hairMaterial(hm.material as MeshStandardMaterial, hairTone, look.hairTexture, [3, 1]));
        const tie = new SphereGeometry(0.02, 16, 10); tie.scale(1, 1, 0.7); tie.translate(0, c.y - 0.01, back - 0.008);
        solid(tie, new MeshStandardMaterial({ color: "#2b2730", roughness: 0.5 }));
      }
      if (look.hairStyle === "braids") for (const s of [1, -1]) {
        const path = [new Vector3(s * 0.06, c.y - 0.03, back + 0.03), new Vector3(s * 0.085, c.y - 0.1, back + 0.02), new Vector3(s * 0.095, c.y - 0.2, back + 0.0), new Vector3(s * 0.1, c.y - 0.32, back + 0.01)];
        const curve = new CatmullRomCurve3(path);
        for (let k = 0; k < 3; k++) {
          const pts = Array.from({ length: 40 }, (_, j) => { const t = j / 39, a = t * 22 + (k * Math.PI * 2) / 3; return curve.getPointAt(t).add(new Vector3(Math.cos(a) * 0.011 * s, 0, Math.sin(a) * 0.011)); });
          solid(strand(pts, (t) => 0.012 * (1 - t * 0.4), 10, 80), hairMaterial(hm.material as MeshStandardMaterial, hairTone, "straight", [2, 6]));
        }
        const band = new SphereGeometry(0.012, 12, 8); band.translate(path[3].x, path[3].y + 0.015, path[3].z); solid(band, new MeshStandardMaterial({ color: "#2b2730" }));
      }
    }
    if (look.hairStyle === "afro") solid(afro(ownBox, eyeL.y), hairMaterial(new MeshStandardMaterial({ map: (browsSrc.material as MeshStandardMaterial).map }), hairTone.clone().multiplyScalar(0.9), "curly", [6, 6]));
    if (beardSrc) {
      const bm = firstMesh(beardSrc), geo = fit(bm.geometry.clone(), beardBox);
      geo.deleteAttribute("skinIndex"); geo.deleteAttribute("skinWeight");
      if (look.facialHair === "mustache") {
        const mouth = (corner[0].y + corner[1].y) / 2, bp = geo.attributes.position, ix = geo.index!.array, keep: number[] = [];
        for (let i = 0; i < ix.length; i += 3) { const y = (bp.getY(ix[i]) + bp.getY(ix[i + 1]) + bp.getY(ix[i + 2])) / 3, x = Math.abs(bp.getX(ix[i])); if (y > mouth - 0.004 && x < 0.04 && bp.getZ(ix[i]) > eyeL.z) keep.push(ix[i], ix[i + 1], ix[i + 2]); }
        geo.setIndex(keep);
      }
      solid(geo, hairMaterial(bm.material as MeshStandardMaterial, hairTone, "straight"));
    }
    if (look.glasses !== "none") {
      const holder = new Group(); holder.applyMatrix4(toHead); onHead(holder);
      const dm = new Group(); dm.scale.setScalar(0.1); holder.add(dm);
      glasses(look.glasses, [eyeL.clone().multiplyScalar(10), eyeR.clone().multiplyScalar(10)], eyeR0 * 10, (geo, mat, where) => { const m = new Mesh(geo, mat); m.position.copy(where); dm.add(m); garbage.push(geo, mat); return m; });
    }

    // ---------- proporcje i poza ----------
    const headScale = young ? 1.1 : teen ? 1.07 : 1.04;
    head.scale.setScalar(headScale);
    const topY = at("Head").y + (ownBox.max.y - at("Head").y) * headScale, scale = height / 100 / (topY - foot + 0.012);
    inner.scale.setScalar(scale); inner.position.y = (-foot + 0.012) * scale;
    this.eyes = (at("Head").y + (eyeL.y - at("Head").y) * headScale - foot + 0.012) * scale;

    this.group.add(inner); inner.updateMatrixWorld(true);
    const innerQ = new Quaternion(); inner.getWorldQuaternion(innerQ); innerQ.invert();
    const modelQ = (o: Object3D) => { const q2 = new Quaternion(); o.getWorldQuaternion(q2); return innerQ.clone().multiply(q2); };
    const modelP = (o: Object3D) => inner.worldToLocal(o.getWorldPosition(new Vector3()));
    const aim = (b: Bone, child: Bone, dir: Vector3) => {
      inner.updateMatrixWorld(true);
      const cur = modelP(child).sub(modelP(b)).normalize(), d = new Quaternion().setFromUnitVectors(cur, dir.clone().normalize());
      b.quaternion.copy(modelQ(b.parent!).invert().multiply(d.multiply(modelQ(b))));
      inner.updateMatrixWorld(true);
    };
    const names = ["upperarm_l", "lowerarm_l", "upperarm_r", "lowerarm_r", "hand_r", "Head", "neck_01", "spine_03"];
    const bones: Record<string, Bone> = {}; for (const n of names) bones[n] = bone(n);
    const wave: Record<string, Quaternion> = {};
    // Najpierw pozycja powitania (zapamiętana), potem swobodna poza.
    aim(bones.upperarm_r, bones.lowerarm_r, new Vector3(-0.62, -0.75, 0.25)); aim(bones.lowerarm_r, bone("hand_r"), new Vector3(-0.42, 0.85, 0.5));
    wave.upperarm_r = bones.upperarm_r.quaternion.clone(); wave.lowerarm_r = bones.lowerarm_r.quaternion.clone();
    for (const s of [1, -1]) {
      const k = s > 0 ? "_l" : "_r";
      aim(bones[`upperarm${k}`], bones[`lowerarm${k}`], new Vector3(0.2 * s, -1, -0.05)); aim(bones[`lowerarm${k}`], bone(`hand${k}`), new Vector3(0.1 * s, -1, 0.17));
    }
    const rest: Record<string, Quaternion> = {}, parent: Record<string, Quaternion> = {};
    for (const n of names) { rest[n] = bones[n].quaternion.clone(); parent[n] = modelQ(bones[n].parent!); }

    this.clear();
    this.inner = inner; this.garbage = garbage; this.bones = bones; this.rest = rest; this.parent = parent; this.wave = wave;
    this.update(0, { x: 0, y: 0 }, null, true);
    return true;
  }

  /** Obrót kości podany w układzie postaci, nałożony na jej pozycję spoczynkową. */
  private turnBone(n: string, d: Quaternion, from = this.rest[n]) {
    const p = this.parent[n];
    this.bones[n].quaternion.copy(p.clone().invert().multiply(d).multiply(p).multiply(from));
  }
  /** Oddech, mruganie, wzrok za kursorem, powitanie i wyraz twarzy zależny od nastroju z Dziennika. */
  update(dt: number, look: { x: number; y: number }, mood: number | null, still: boolean) {
    if (!this.bones.Head) return;
    this.t += Math.min(dt, 0.1);
    const t = this.t, breath = still ? 0 : Math.sin(t * 1.6), k = 1 - Math.exp(-5 * Math.min(dt, 0.1));
    const raise = still ? 0 : MathUtils.smoothstep(t, 0.6, 1.4) * (1 - MathUtils.smoothstep(t, 2.9, 3.9));
    for (const n of ["upperarm_l", "lowerarm_l", "upperarm_r", "lowerarm_r"]) this.bones[n].quaternion.copy(this.rest[n]);
    if (raise) for (const n of ["upperarm_r", "lowerarm_r"]) this.bones[n].quaternion.slerp(this.wave[n], raise);
    this.turnBone("hand_r", new Quaternion().setFromEuler(new Euler(0, 0, Math.sin(t * 8) * 0.3 * raise)));
    this.turnBone("spine_03", new Quaternion().setFromEuler(new Euler(breath * 0.01, 0, still ? 0 : Math.sin(t * 0.6) * 0.01)));
    const goal = new Quaternion().setFromEuler(new Euler(-look.y * 0.16 + breath * 0.006, look.x * 0.3 + (still ? 0 : Math.sin(t * 0.43) * 0.04), still ? 0 : Math.sin(t * 0.6) * 0.015));
    this.head = (this.head ?? new Quaternion()).slerp(goal, k);
    this.turnBone("Head", this.head); this.turnBone("neck_01", this.head.clone().slerp(new Quaternion(), 0.6));
    for (const e of this.eyeballs) e.quaternion.setFromEuler(new Euler(-look.y * 0.18, look.x * 0.3, 0));
    this.blink -= dt;
    const closed = !still && this.blink < 0 ? Math.sin(Math.min(1, -this.blink / 0.18) * Math.PI) : 0;
    if (this.blink < -0.18) this.blink = 2 + Math.random() * 3.5;
    this.mood = MathUtils.lerp(this.mood, mood == null ? 0.35 : [-0.75, -0.3, 0.25, 0.65, 1][mood - 1], k * 0.5);
    for (const m of this.faces) { const i = m.morphTargetInfluences!; i[0] = closed; i[1] = Math.max(0, this.mood); i[2] = Math.max(0, -this.mood); }
  }
  private head?: Quaternion;
  /** Porzuca budowanie, które jeszcze trwa. */
  cancel() { this.turn++; }
  /** Zaczyna od powitania, np. po ponownym wejściu na stronę. */
  greet() { this.t = 0; }
  clear() { this.group.remove(this.inner); this.garbage.forEach((g) => g.dispose()); this.garbage = []; this.eyeballs = []; this.faces = []; }
  dispose() { this.turn++; this.clear(); this.bones = {}; }
}

/** Tęczówka w środku tekstury oka dostaje wybrany kolor, z zachowaniem jej wzoru i odblasku. */
function irisMaterial(src: MeshStandardMaterial, color: Color) {
  const m = new MeshPhysicalMaterial({ map: src.map, normalMap: src.normalMap, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.04 });
  m.onBeforeCompile = (s: WebGLProgramParametersWithUniforms) => {
    s.uniforms.uIris = { value: color };
    s.fragmentShader = `uniform vec3 uIris;\n${s.fragmentShader}`.replace("#include <map_fragment>", `#include <map_fragment>
      float r = length( vMapUv - vec2( 0.497, 0.5 ) ); float iris = 1.0 - smoothstep( 0.1, 0.112, r ); float pupil = 1.0 - smoothstep( 0.034, 0.042, r );
      float lum = dot( diffuseColor.rgb, vec3( 0.3, 0.59, 0.11 ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, uIris * ( 0.35 + lum * 2.2 ) + max( lum - 0.6, 0.0 ) * 2.0, iris * ( 1.0 - pupil ) );`);
  };
  m.customProgramCacheKey = () => "iris";
  return m;
}
/** Wydłuża włosy do ramion w długie: dolna część rośnie w dół i lekko odsuwa się od ciała. */
function longer(g: BufferGeometry, from: number) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i); if (y > from) continue;
    const d = from - y, x = p.getX(i), z = p.getZ(i);
    p.setXYZ(i, x * (1 + d * 0.9), from - d * 2.6, z - d * (z < 0 ? 0.25 : -0.05));
  }
  g.computeVertexNormals();
}
/** Afro: miękka, gęsta kula loków nad czołem i wokół głowy. */
function afro(box: Box, brow: number) {
  const g = new SphereGeometry(1, 96, 72), p = g.attributes.position, c = box.c.clone().add(new Vector3(0, 0.025, -0.01)), r = box.s.clone().multiplyScalar(0.5).multiply(new Vector3(1.55, 1.35, 1.45));
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = 1 + 0.035 * Math.sin(x * 23 + y * 7) * Math.sin(y * 19 + z * 11) + 0.02 * Math.sin(z * 31 + x * 13);
    p.setXYZ(i, c.x + x * r.x * n, c.y + y * r.y * n, c.z + z * r.z * n);
  }
  const ix = g.index!.array, keep: number[] = [];
  for (let i = 0; i < ix.length; i += 3) {
    const y = (p.getY(ix[i]) + p.getY(ix[i + 1]) + p.getY(ix[i + 2])) / 3, z = (p.getZ(ix[i]) + p.getZ(ix[i + 1]) + p.getZ(ix[i + 2])) / 3;
    if (!(z > c.z + r.z * 0.1 && y < brow + 0.06) && y > box.min.y + 0.03) keep.push(ix[i], ix[i + 1], ix[i + 2]);
  }
  g.setIndex(keep); g.computeVertexNormals();
  return g;
}
/** Spódnica: stożek od talii do kolan, przypięty do miednicy. */
function skirtGeometry(body: BufferGeometry, A: ReturnType<typeof analyse>, top: number, bottom: number, mesh: SkinnedMesh, rig: Rig) {
  const pos = body.attributes.position, around = 64, rows = 24;
  let rx = 0, zmin = 9, zmax = -9;
  for (let i = 0; i < pos.count; i++) if (Math.abs(pos.getY(i) - top) < 0.08 && A.name(i) !== "hand" && A.name(i) !== "lowerarm" && Math.abs(pos.getX(i)) < 0.25) { rx = Math.max(rx, Math.abs(pos.getX(i))); zmin = Math.min(zmin, pos.getZ(i)); zmax = Math.max(zmax, pos.getZ(i)); }
  const cz = (zmin + zmax) / 2, rz = (zmax - zmin) / 2, P: number[] = [], U: number[] = [], I: number[] = [], SI: number[] = [], SW: number[] = [], E: number[] = [], pelvis = rig.find("pelvis");
  for (let j = 0; j <= rows; j++) {
    const t = j / rows, y = top + (bottom - top) * t, flare = 1.06 + t * 0.5;
    for (let i = 0; i <= around; i++) { const a = (i / around) * Math.PI * 2, wob = 1 + 0.03 * Math.cos(a * 13) * t; P.push(Math.sin(a) * (rx + 0.012) * flare * wob, y, cz + Math.cos(a) * (rz + 0.014) * flare * wob); U.push(i / around, t); SI.push(pelvis, 0, 0, 0); SW.push(1, 0, 0, 0); E.push(j === rows ? 1 : j === rows - 1 ? 0.6 : 0); }
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) { const a = j * (around + 1) + i, b = a + around + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(P, 3)); g.setAttribute("uv", new Float32BufferAttribute(U, 2));
  g.setAttribute("skinIndex", new BufferAttribute(new Uint16Array(SI), 4)); g.setAttribute("skinWeight", new Float32BufferAttribute(SW, 4)); g.setAttribute("edge", new Float32BufferAttribute(E, 1));
  g.setIndex(I); g.computeVertexNormals();
  void mesh;
  return g;
}

type Shape3 = FaceModel["shape"];
/** Rysy ze zdjęcia: szerokość twarzy, żuchwa, nos i długość twarzy. Zmiany są łagodne i stylizowane. */
function shapeFace(g: BufferGeometry, rig: Rig, s: Shape3, eye: Vector3) {
  const A = analyse(g, rig), pos = g.attributes.position, mouth = eye.y - 0.065, chin = eye.y - 0.11;
  for (let i = 0; i < pos.count; i++) {
    const n = A.name(i); if (n !== "Head" && n !== "neck_01") continue;
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    // Na szyi zmiana słabnie w dół, żeby nie było uskoku przy tułowiu.
    const w = MathUtils.smoothstep(y, eye.y - 0.2, eye.y - 0.09);
    x *= 1 + 0.07 * s.wide * w;
    const low = MathUtils.smoothstep(mouth - y, -0.01, 0.045) * w;
    x *= 1 + 0.12 * s.jaw * low;
    if (y < eye.y) y = eye.y + (y - eye.y) * (1 + 0.07 * s.long * w);
    if (z > eye.z) { const nose = Math.exp(-((x / 0.02) ** 2 + ((y - eye.y + 0.035) / 0.022) ** 2)); x *= 1 + 0.25 * s.nose * nose; }
    if (y < chin + 0.03 && Math.abs(x) < 0.03 && z > eye.z - 0.03) z += 0.006 * s.chin * low;
    pos.setXYZ(i, x, y, z);
  }
}

function glasses(kind: "round" | "square", [l, r]: Vector3[], eye: number, add: (g: BufferGeometry, m: Material, at: Vector3) => Mesh) {
  const frame = () => new MeshStandardMaterial({ color: "#23252e", roughness: 0.28, metalness: 0.35 }), gap = (l.x - r.x) / 2, z = l.z + eye * 1.4;
  const w = Math.min(gap * 0.8, eye * 1.9), h = kind === "round" ? w * 0.96 : w * 0.74, e = kind === "round" ? 2 : 4.5;
  const ring = Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return new Vector3(Math.sign(c) * Math.abs(c) ** (2 / e) * w, Math.sign(s) * Math.abs(s) ** (2 / e) * h, 0); });
  for (const c of [l, r]) {
    const at = new Vector3(c.x, c.y - 0.02, z), sd = Math.sign(c.x);
    add(new TubeGeometry(new CatmullRomCurve3(ring, true), 96, 0.018, 10, true), frame(), at).rotation.y = sd * 0.1;
    const lens = add(new ShapeGeometry(new Shape(ring.map((p) => p as never))), new MeshPhysicalMaterial({ color: "#000", roughness: 0.04, blending: AdditiveBlending, transparent: true, depthWrite: false, side: FrontSide }), at);
    lens.rotation.y = sd * 0.1; lens.castShadow = false; lens.renderOrder = 5;
    const out = sd * (gap + w * 0.99), ear = sd * (gap + 0.55);
    add(new TubeGeometry(new CatmullRomCurve3([new Vector3(out, h * 0.45, -0.03), new Vector3(ear - sd * 0.02, h * 0.42, -0.28), new Vector3(ear + sd * 0.03, h * 0.36, -0.95), new Vector3(ear, -0.06, -1.25)]), 32, 0.016, 8), frame(), new Vector3(0, at.y, z));
  }
  add(new CapsuleGeometry(0.016, (gap - w) * 2, 6, 10), frame(), new Vector3(0, l.y + 0.03, z + 0.03)).rotation.z = Math.PI / 2;
}
