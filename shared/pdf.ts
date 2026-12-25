// Wyciąga tekst z PDF-a bez wysyłania pliku i bez dodatkowych bibliotek. Radzi sobie z plikami z Worda, Dokumentów Google
// i przeglądarek. Skany nie mają tekstu, więc dla nich zostają zdjęcia stron.

export class PdfError extends Error {}
type Name = { name: string };
type Ref = { ref: number };
type Dict = Map<string, Val>;
type Val = number | string | null | boolean | Name | Ref | Dict | Val[] | { op: string };
type Obj = { val: Val; data?: string };

const isName = (v: unknown): v is Name => !!v && typeof v === "object" && "name" in v;
const isRef = (v: unknown): v is Ref => !!v && typeof v === "object" && "ref" in v;
const WS = /[\0\t\n\f\r ]/, END = /[\0\t\n\f\r ()<>[\]{}/%]/;

/** Czyta wartości PDF: liczby, nazwy, teksty, tablice i słowniki. Teksty to bajty zapisane jako znaki 0-255. */
class Reader {
  s: string; i: number;
  constructor(s: string, i = 0) { this.s = s; this.i = i; }
  skip() { for (; this.i < this.s.length; this.i++) { const c = this.s[this.i]; if (c === "%") { while (this.i < this.s.length && !/[\r\n]/.test(this.s[this.i])) this.i++; } else if (!WS.test(c)) return; } }
  next(depth = 0): Val | undefined {
    this.skip();
    const { s } = this, c = s[this.i];
    if (c === undefined || depth > 60) return undefined;
    if (c === "/") { const from = ++this.i; while (this.i < s.length && !END.test(s[this.i])) this.i++; return { name: s.slice(from, this.i).replace(/#([\da-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))) }; }
    if (c === "(") return this.text();
    if (c === "<" && s[this.i + 1] === "<") {
      this.i += 2;
      const d: Dict = new Map();
      for (;;) { this.skip(); if (this.i >= s.length) return d; if (s.startsWith(">>", this.i)) { this.i += 2; return d; } const k = this.next(depth + 1), v = this.next(depth + 1); if (!isName(k) || v === undefined) return d; d.set(k.name, v); }
    }
    if (c === "<") { const to = s.indexOf(">", this.i), hex = s.slice(this.i + 1, to < 0 ? s.length : to).replace(/[^\da-f]/gi, ""); this.i = to < 0 ? s.length : to + 1; return (hex.length % 2 ? `${hex}0` : hex).replace(/../g, (h) => String.fromCharCode(parseInt(h, 16))); }
    if (c === "[") { this.i++; const list: Val[] = []; for (;;) { this.skip(); if (this.i >= s.length) return list; if (s[this.i] === "]") { this.i++; return list; } const v = this.next(depth + 1); if (v === undefined) return list; list.push(v); } }
    if (/[)>\]{}]/.test(c)) { this.i++; return { op: c }; }
    const from = this.i;
    while (this.i < s.length && !END.test(s[this.i])) this.i++;
    const word = s.slice(from, this.i);
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) { const ref = /^\s+\d+\s+R(?![A-Za-z])/.exec(s.slice(this.i, this.i + 24)); if (ref && /^\d+$/.test(word)) { this.i += ref[0].length; return { ref: Number(word) }; } return Number(word); }
    return word === "true" ? true : word === "false" ? false : word === "null" ? null : { op: word };
  }
  text(): string {
    let out = "", deep = 1;
    for (this.i++; this.i < this.s.length; this.i++) {
      const c = this.s[this.i];
      if (c === "\\") {
        const n = this.s[++this.i], oct = /^[0-7]{1,3}/.exec(this.s.slice(this.i, this.i + 3));
        if (oct) { out += String.fromCharCode(parseInt(oct[0], 8) & 255); this.i += oct[0].length - 1; }
        else if (n === "\r" || n === "\n") { if (n === "\r" && this.s[this.i + 1] === "\n") this.i++; }
        else out += ({ n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" } as Record<string, string>)[n] ?? n ?? "";
      } else if (c === "(") { deep++; out += c; } else if (c === ")") { if (!--deep) { this.i++; break; } out += c; } else out += c;
    }
    return out;
  }
}
const latin = (b: Uint8Array) => { let s = ""; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return s; };
const LIMIT = 40_000_000;
async function inflate(data: string): Promise<string> {
  const bytes = Uint8Array.from(data, (c) => c.charCodeAt(0)), parts: Uint8Array[] = [];
  let size = 0;
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  // Dodatkowe bajty po końcu danych zgłaszają błąd, ale to, co już rozpakowane, jest dobre.
  try { for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.length; if (size > LIMIT) throw new PdfError("Ten PDF jest za duży."); parts.push(value); } } catch (e) { if (e instanceof PdfError || !parts.length) throw e; }
  return parts.map(latin).join("");
}
/** Polskie i zwykłe znaki, które czcionki opisują nazwą. */
const GLYPHS: Record<string, string> = { aogonek: "ą", cacute: "ć", eogonek: "ę", lslash: "ł", nacute: "ń", oacute: "ó", sacute: "ś", zacute: "ź", zdotaccent: "ż", zdot: "ż", Aogonek: "Ą", Cacute: "Ć", Eogonek: "Ę", Lslash: "Ł", Nacute: "Ń", Oacute: "Ó", Sacute: "Ś", Zacute: "Ź", Zdotaccent: "Ż", Zdot: "Ż", space: " ", period: ".", comma: ",", colon: ":", semicolon: ";", hyphen: "-", endash: "–", emdash: "—", quotedblleft: "“", quotedblright: "”", quotedblbase: "„", quoteright: "’", quoteleft: "‘", bullet: "•", parenleft: "(", parenright: ")", question: "?", exclam: "!", slash: "/", percent: "%", equal: "=", plus: "+", fi: "fi", fl: "fl", zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9" };
const WIN = new TextDecoder("windows-1252");
type Font = (s: string) => string;
const wide = (s: string) => { let out = ""; for (let i = 0; i + 1 < s.length; i += 2) out += String.fromCharCode((s.charCodeAt(i) << 8) | s.charCodeAt(i + 1)); return out; };
const code = (s: string) => { let n = 0; for (const c of s) n = n * 256 + c.charCodeAt(0); return n; };

/** Tabela „numer znaku → litera” dołączona do czcionki. */
function cmap(src: string): Font {
  const map = new Map<string, string>(), sizes = new Set<number>(), r = new Reader(src);
  let stack: Val[] = [];
  for (let v = r.next(); v !== undefined; v = r.next()) {
    if (!v || typeof v !== "object" || !("op" in v)) { stack.push(v); continue; }
    if (v.op === "endcodespacerange") for (const s of stack) { if (typeof s === "string") sizes.add(s.length); }
    if (v.op === "endbfchar") for (let i = 0; i + 1 < stack.length; i += 2) { const [a, b] = [stack[i], stack[i + 1]]; if (typeof a === "string" && typeof b === "string") map.set(a, wide(b)); }
    if (v.op === "endbfrange") for (let i = 0; i + 2 < stack.length; i += 3) {
      const [a, b, to] = [stack[i], stack[i + 1], stack[i + 2]];
      if (typeof a !== "string" || typeof b !== "string") continue;
      const from = code(a), n = Math.min(code(b) - from, 65535);
      for (let k = 0; k <= n; k++) {
        const key = Array.from({ length: a.length }, (_, x) => String.fromCharCode(((from + k) >> (8 * (a.length - 1 - x))) & 255)).join("");
        if (Array.isArray(to)) { if (typeof to[k] === "string") map.set(key, wide(to[k] as string)); }
        else if (typeof to === "string") { const w = wide(to); map.set(key, w.slice(0, -1) + String.fromCharCode(w.charCodeAt(w.length - 1) + k)); }
      }
    }
    stack = [];
  }
  const order = [...(sizes.size ? sizes : new Set([...map.keys()].map((k) => k.length)))].sort((a, b) => b - a);
  return (s) => { let out = ""; for (let i = 0; i < s.length;) { const n = order.find((x) => map.has(s.slice(i, i + x))); if (n) { out += map.get(s.slice(i, i + n)); i += n; } else i += order[0] ?? 1; } return out; };
}

export async function pdfText(file: Uint8Array, maxPages = 60, maxChars = 60_000): Promise<string> {
  const src = latin(file);
  if (!src.slice(0, 1024).includes("%PDF")) throw new PdfError("To nie wygląda na plik PDF.");
  const objects = new Map<number, Obj>(), find = /(?:^|[^\d])(\d+)\s+\d+\s+obj\b/g;
  for (let m = find.exec(src); m; m = find.exec(src)) {
    const r = new Reader(src, m.index + m[0].length), val = r.next() ?? null;
    let data: string | undefined;
    if (val instanceof Map) {
      r.skip();
      if (src.startsWith("stream", r.i)) {
        const from = r.i + 6 + (src.startsWith("\r\n", r.i + 6) ? 2 : 1), len = val.get("Length");
        const to = typeof len === "number" && /^\s*endstream/.test(src.slice(from + len, from + len + 20)) ? from + len : src.indexOf("endstream", from);
        data = src.slice(from, to < 0 ? src.length : to); r.i = to < 0 ? src.length : to;
      }
    }
    objects.set(Number(m[1]), { val, data });
    find.lastIndex = Math.max(find.lastIndex, r.i);
  }
  const get = (v: Val | undefined, n = 0): Val | undefined => (isRef(v) && n < 20 ? get(objects.get(v.ref)?.val, n + 1) : v);
  const dict = (v: Val | undefined): Dict => { const x = get(v); return x instanceof Map ? x : new Map(); };
  const named = (v: Val | undefined) => { const x = get(v); return isName(x) ? x.name : ""; };
  const read = async (o?: Obj): Promise<string> => {
    if (!o?.data || !(o.val instanceof Map)) return "";
    const f = get(o.val.get("Filter")), list = (Array.isArray(f) ? f : f ? [f] : []).map(named);
    if (list.some((x) => x !== "FlateDecode" && x !== "Fl")) return "";
    let out = o.data;
    for (const _ of list) out = await inflate(out).catch((e) => { if (e instanceof PdfError) throw e; return ""; });
    return out;
  };
  if (/\/Encrypt\s+\d+\s+\d+\s+R/.test(src) || [...objects.values()].some((o) => o.val instanceof Map && named(o.val.get("Type")) === "XRef" && o.val.has("Encrypt"))) throw new PdfError("Ten PDF jest zabezpieczony hasłem. Zrób zdjęcia stron.");
  for (const o of [...objects.values()]) if (o.val instanceof Map && named(o.val.get("Type")) === "ObjStm") {
    const text = await read(o), first = Number(get(o.val.get("First"))), n = Math.min(Number(get(o.val.get("N"))) || 0, 100_000), head = new Reader(text);
    for (let i = 0; i < n; i++) { const id = head.next(), at = head.next(); if (typeof id !== "number" || typeof at !== "number") break; if (!objects.has(id)) objects.set(id, { val: new Reader(text, first + at).next() ?? null }); }
  }

  const pages: { page: Dict; res: Val | undefined }[] = [], seen = new Set<Val>();
  const walk = (v: Val | undefined, res: Val | undefined) => {
    const d = dict(v), kids = get(d.get("Kids"));
    if (seen.has(d) || pages.length >= maxPages) return;
    seen.add(d);
    const mine = d.get("Resources") ?? res;
    if (Array.isArray(kids)) for (const k of kids) walk(k, mine); else if (d.size) pages.push({ page: d, res: mine });
  };
  for (const o of objects.values()) if (o.val instanceof Map && named(o.val.get("Type")) === "Catalog") walk(o.val.get("Pages"), undefined);
  if (!pages.length) for (const o of objects.values()) if (o.val instanceof Map && named(o.val.get("Type")) === "Page" && pages.length < maxPages) pages.push({ page: o.val, res: o.val.get("Resources") });

  const fonts = new Map<Val, Font>();
  const fontOf = async (v: Val | undefined): Promise<Font> => {
    const d = dict(v), old = fonts.get(d);
    if (old) return old;
    const uni = d.get("ToUnicode"), enc = get(d.get("Encoding")), src = isRef(uni) ? await read(objects.get(uni.ref)) : "";
    let font: Font = (s) => WIN.decode(Uint8Array.from(s, (c) => c.charCodeAt(0)));
    if (src) font = cmap(src);
    // Bez tabeli liter numery znaków nic nie znaczą, więc lepiej nie zwracać nic niż krzaki.
    else if (named(d.get("Subtype")) === "Type0") font = () => "";
    else if (enc instanceof Map) {
      const own = new Map<number, string>(), list = get(enc.get("Differences"));
      let at = 0;
      if (Array.isArray(list)) for (const x of list) { if (typeof x === "number") at = x; else if (isName(x)) { const u = /^uni([\dA-F]{4})$/i.exec(x.name); own.set(at++, GLYPHS[x.name] ?? (u ? String.fromCharCode(parseInt(u[1], 16)) : x.name.length === 1 ? x.name : "")); } }
      const base = font;
      font = (s) => Array.from(s, (c) => own.get(c.charCodeAt(0)) || base(c)).join("");
    }
    fonts.set(d, font);
    return font;
  };
  const draw = async (content: string, resources: Val | undefined, depth = 0): Promise<string> => {
    const res = dict(resources), all = dict(res.get("Font")), forms = dict(res.get("XObject")), r = new Reader(content);
    let out = "", font: Font = (s) => s, size = 12, x = 0, y = 0, scale = 1, shown = 0, stack: Val[] = [];
    const line = () => { if (out && !out.endsWith("\n")) out += "\n"; }, gap = () => { if (out && !/\s$/.test(out)) out += " "; };
    const put = (s: string) => { const t = font(s); shown += t.length; out += t; };
    // Niektóre programy ustawiają każdą literę osobno. Odstęp jest dopiero wtedy, gdy przesunięcie jest większe niż pokazany tekst.
    const moved = (dx: number) => { const em = size * scale; if (dx > (shown < 2 ? 1.05 * em : shown * 0.48 * em + 0.1 * em) || dx < 0) gap(); shown = 0; };
    const nums = () => stack.filter((x) => typeof x === "number");
    for (let v = r.next(); v !== undefined && out.length < maxChars; v = r.next()) {
      if (!v || typeof v !== "object" || !("op" in v)) { stack.push(v); if (stack.length > 2000) stack = []; continue; }
      const last = stack.at(-1), n = nums();
      // Nowy blok tekstu po całym słowie to zwykle następna komórka tabeli.
      if (v.op === "BT") { if (shown > 2) gap(); }
      else if (v.op === "Tf") { const f = stack.find(isName); size = Math.abs(n.at(-1) ?? 12) || 12; if (f) font = await fontOf(all.get(f.name)); }
      else if (v.op === "Tj" && typeof last === "string") put(last);
      else if ((v.op === "'" || v.op === '"') && typeof last === "string") { line(); shown = 0; put(last); }
      else if (v.op === "TJ" && Array.isArray(last)) { for (const x of last) { if (typeof x === "string") put(x); else if (typeof x === "number" && x < -180) gap(); } }
      else if (v.op === "Td" || v.op === "TD") { if (Math.abs(n[1] ?? 0) > size * 0.1) { line(); shown = 0; } else moved((n[0] ?? 0) * scale); x += (n[0] ?? 0) * scale; y += (n[1] ?? 0) * scale; }
      else if (v.op === "T*") line();
      else if (v.op === "Tm") { const [a = 1, b = 0, , , tx = 0, ty = 0] = n; scale = Math.hypot(a, b) || 1; if (Math.abs(ty - y) > 2) { line(); shown = 0; } else moved(tx - x); x = tx; y = ty; }
      else if (v.op === "BI") { const to = /\sEI\s/.exec(content.slice(r.i)); r.i = to ? r.i + to.index + 4 : content.length; }
      else if (v.op === "Do" && isName(last) && depth < 3) { const f = forms.get(last.name), o = isRef(f) ? objects.get(f.ref) : undefined; if (o?.val instanceof Map && named(o.val.get("Subtype")) === "Form") { line(); out += await draw(await read(o), o.val.get("Resources") ?? resources, depth + 1); line(); } }
      stack = [];
    }
    return out;
  };
  let text = "";
  for (const { page, res } of pages) {
    if (text.length >= maxChars) break;
    const c = page.get("Contents"), direct = get(c), refs = Array.isArray(direct) ? direct : [c];
    text += `${await draw((await Promise.all(refs.map((x) => (isRef(x) ? read(objects.get(x.ref)) : "")))).join("\n"), res)}\n\n`;
  }
  const clean = text.normalize("NFC").replace(/[\0-\x08\x0b-\x1f\ufffd\ue000-\uf8ff]/g, "").replace(/\u00ad/g, "").replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if ((clean.match(/\p{L}/gu)?.length ?? 0) < 40) throw new PdfError("W tym PDF-ie nie ma tekstu, który da się odczytać. To pewnie skan, więc zrób zdjęcia stron.");
  return clean.slice(0, maxChars);
}
