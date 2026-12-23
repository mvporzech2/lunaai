// Przygotowuje postać z pakietu Quaternius „Universal Base Characters” (CC0) dla przeglądarki: src/postac.
// Aplikacja nie potrzebuje tego skryptu, uruchamia się go tylko przy zmianie postaci. Opis: tools/avatar/README.md
// node tools/avatar/build.mjs <rozpakowany folder „Universal Base Characters[Standard]”> [folder z modułem sharp]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const [PACK, SHARP_FROM = process.cwd() + "/"] = process.argv.slice(2);
const sharp = createRequire(path.resolve(SHARP_FROM, "x.js"))("sharp");
const OUT = "src/postac";
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

const BODY = `${PACK}/Base Characters/Godot - UE`, TEX = `${PACK}/Base Characters/Textures`, HAIR = `${PACK}/Hairstyles/Rigged to Head Bone/glTF (Godot -Unreal)`;
// Wielkość tekstur: skóra z bliska potrzebuje szczegółów, chropowatość nie.
const SIZES = { BaseColor: 2048, Normal: 1024, Roughness: 512, Eye: 256, Hair: 1024 };
const size = (name) => (/Eye/.test(name) ? SIZES.Eye : /Hair/.test(name) ? SIZES.Hair : /Normal/.test(name) ? SIZES.Normal : /Roughness/.test(name) ? SIZES.Roughness : SIZES.BaseColor);
const done = new Set();
async function image(file, name) {
  if (done.has(name)) return; done.add(name);
  await sharp(file).resize(size(name), size(name)).webp({ quality: /Hair.*Normal/.test(name) ? 65 : /Normal/.test(name) ? 80 : 82, effort: 6 }).toFile(`${OUT}/${name}.webp`);
}
// Tylko to, czego używa aplikacja: położenie, normalne, jedno UV i (przy ciele) kości.
const SHAPE = ["POSITION", "NORMAL", "TEXCOORD_0"], RIG = ["JOINTS_0", "WEIGHTS_0"];
// Dokładność zapisu, np. położenie co 1/65536 m. Oko tego nie widzi, a plik po kompresji maleje o jedną trzecią.
const STEPS = { POSITION: 65536, NORMAL: 256, TEXCOORD_0: 8192, WEIGHTS_0: 256 };
/** Zapisuje model jako jeden plik GLB z geometrią. Tekstury zostają osobno, bo dzielą je różne modele. */
async function model(dir, file, name, find, head = false) {
  const g = JSON.parse(fs.readFileSync(`${dir}/${file}.gltf`, "utf8")), bin = fs.readFileSync(`${dir}/${g.buffers[0].uri}`), keep = head ? SHAPE : [...SHAPE, ...RIG], step = new Map();
  for (const m of g.meshes) for (const p of m.primitives) for (const k of Object.keys(p.attributes)) { if (!keep.includes(k)) delete p.attributes[k]; else step.set(p.attributes[k], STEPS[k]); }
  // Fryzurę aplikacja przypina do kości głowy ciała, więc jej własny szkielet jest zbędny.
  if (head) { g.meshes.length = 1; g.nodes = [{ mesh: 0, name }]; g.scenes = [{ nodes: [0] }]; g.scene = 0; delete g.skins; }
  // Kolor skóry aplikacja wczytuje osobno (skin_*).
  for (const m of g.materials) if (/Superhero/.test(m.name)) delete m.pbrMetallicRoughness.baseColorTexture;
  // Przepisujemy bufor tylko z używanymi danymi.
  const used = new Set(g.meshes.flatMap((m) => m.primitives.flatMap((p) => [...Object.values(p.attributes), p.indices])).concat((g.skins ?? []).map((s) => s.inverseBindMatrices)));
  const views = [], accessors = [], at = new Map(), parts = [];
  let offset = 0;
  [...used].sort((a, b) => a - b).forEach((i) => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const per = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type] * { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
    const stride = v.byteStride ?? per, out = Buffer.alloc(per * a.count), s = step.get(i);
    for (let n = 0; n < a.count; n++) bin.copy(out, n * per, start + n * stride, start + n * stride + per);
    if (s && a.componentType === 5126) {
      for (let o = 0; o < out.length; o += 4) out.writeFloatLE(Math.round(out.readFloatLE(o) * s) / s, o);
      if (a.min) for (const k of ["min", "max"]) a[k] = a[k].map((x) => Math.round(x * s) / s);
    }
    const pad = (4 - (offset % 4)) % 4; if (pad) { parts.push(Buffer.alloc(pad)); offset += pad; }
    views.push({ buffer: 0, byteOffset: offset, byteLength: out.length, ...(v.target ? { target: v.target } : {}) });
    accessors.push({ ...a, bufferView: views.length - 1, byteOffset: 0 }); at.set(i, accessors.length - 1);
    parts.push(out); offset += out.length;
  });
  for (const m of g.meshes) for (const p of m.primitives) { for (const k of Object.keys(p.attributes)) p.attributes[k] = at.get(p.attributes[k]); p.indices = at.get(p.indices); }
  for (const s of g.skins ?? []) s.inverseBindMatrices = at.get(s.inverseBindMatrices);
  const end = (4 - (offset % 4)) % 4; if (end) { parts.push(Buffer.alloc(end)); offset += end; }
  g.accessors = accessors; g.bufferViews = views; g.buffers = [{ byteLength: offset }];
  // Zostają tylko tekstury, do których odwołuje się jakiś materiał.
  const textures = [], images = [];
  for (const m of g.materials) for (const slot of [m.normalTexture, m.pbrMetallicRoughness.baseColorTexture, m.pbrMetallicRoughness.metallicRoughnessTexture]) {
    if (!slot) continue;
    const t = g.textures[slot.index], base = path.basename(g.images[t.source].uri, ".png").replace(/_png$/, "");
    await image(find(base), base);
    images.push({ uri: `${base}.webp`, mimeType: "image/webp" }); textures.push({ ...t, source: images.length - 1 }); slot.index = textures.length - 1;
  }
  g.textures = textures; g.images = images;
  delete g.animations;
  // GLB: nagłówek, opis JSON i dane. Rozszerzenie .bin, bo takie pliki Vercel wysyła skompresowane.
  let json = Buffer.from(JSON.stringify(g)); json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 32)]);
  const u32 = (...n) => { const x = Buffer.alloc(n.length * 4); n.forEach((v, i) => x.writeUInt32LE(v, i * 4)); return x; };
  fs.writeFileSync(`${OUT}/${name}.bin`, Buffer.concat([u32(0x46546c67, 2, 28 + json.length + offset), u32(json.length, 0x4e4f534a), json, u32(offset, 0x004e4942), ...parts]));
}
const tex = (base) => [`${TEX}/${base}.png`, `${TEX}/Normals Unity - Godot/${base}.png`, `${BODY}/${base}.png`, `${HAIR}/${base}.png`].find((f) => /Normal/.test(base) ? f.includes("Normals Unity") || f.startsWith(HAIR) : fs.existsSync(f)) ?? `${BODY}/${base}.png`;
await model(BODY, "Superhero_Female_FullBody", "f", tex);
await model(BODY, "Superhero_Male_FullBody", "m", tex);
// Brwi są już w plikach ciał.
for (const f of fs.readdirSync(HAIR).filter((f) => /^Hair_.*\.gltf$/.test(f))) await model(HAIR, f.replace(".gltf", ""), f.replace(".gltf", "").toLowerCase(), tex, true);
// Druga karnacja każdej płci: aplikacja wybiera teksturę sama.
for (const [file, name] of [["T_Superhero_Female_Light_BaseColor", "skin_f_light"], ["T_Superhero_Female_Dark_BaseColor", "skin_f_dark"], ["T_Superhero_Male_Ligh", "skin_m_light"], ["T_Superhero_Male_Dark", "skin_m_dark"]]) await image(`${TEX}/${file}.png`, name);
const all = fs.readdirSync(OUT).map((f) => fs.statSync(`${OUT}/${f}`).size).reduce((a, b) => a + b, 0);
console.log(`gotowe: ${fs.readdirSync(OUT).length} plików, ${(all / 1e6).toFixed(1)} MB`);
