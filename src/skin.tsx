// Skóra aksolotla: skrzela, wzory i oczy. Rysunek ma te same współrzędne co Pluska (200×200), a kolory biorą się z pluska.css.
import type { ReactNode } from "react";
import type { bodyOf } from "../shared/wardrobe.ts";

type Look = ReturnType<typeof bodyOf>;
export const HEAD = "M100 34C140 34 160 58 160 84C160 112 134 126 100 126S40 112 40 84C40 58 60 34 100 34Z";
export const BODY = "M60 140C60 112 140 112 140 140C146 176 124 186 100 186S54 176 60 140Z";
export const HEART = "M0 6C-14 -5 -8 -15 0 -8C8 -15 14 -5 0 6Z";
export const STAR = "M0 -9L2.6 -2.9L9 -2.4L4.1 1.8L5.7 8.2L0 4.7L-5.7 8.2L-4.1 1.8L-9 -2.4L-2.6 -2.9Z";
const at = (x: number, y: number, s = 1, r = 0) => `translate(${x} ${y}) rotate(${r}) scale(${s})`;

/** Jedno skrzele po lewej stronie. Rośnie od głowy (50, 78) w lewo, a kolor zależy od numeru piórka. */
export function Gill({ kind, n }: { kind: Look["gills"]; n: number }) {
  const main = `var(--gill${n + 1}, var(--gill))`, line = "var(--gill-line)";
  switch (kind) {
    case "puszyste": return <><path d="M54 80C38 82 24 78 14 71" stroke={main} strokeWidth="9" strokeLinecap="round" fill="none" />{[[44, 71, 7], [34, 69, 7.5], [23, 65, 7], [12, 69, 7.5], [42, 87, 6.5], [31, 86, 7], [20, 81, 6.5]].map(([x, y, r]) => <circle key={`${x}${y}`} cx={x} cy={y} r={r} fill={line} />)}<path d="M50 80C38 81 26 78 17 72" stroke={main} strokeWidth="5" strokeLinecap="round" fill="none" /></>;
    case "listki": return <><path d="M54 84C38 96 12 88 2 68C20 58 44 62 56 75Z" fill={main} /><path d="M50 79C34 80 20 76 8 69M36 79L28 87M36 79L30 68M24 76L16 81M24 76L20 67" stroke={line} strokeWidth="3" strokeLinecap="round" fill="none" /></>;
    case "piorka": return <><path d="M54 80C38 81 22 77 8 68" stroke={line} strokeWidth="5" strokeLinecap="round" fill="none" />{[[46, 0], [38, 1], [30, 2], [22, 3], [14, 4]].map(([x, i]) => <path key={x} d={`M${x} ${80 - i * 2}q-9 -4 -10 -15M${x} ${80 - i * 2}q-11 2 -14 11`} stroke={main} strokeWidth="5.5" strokeLinecap="round" fill="none" />)}</>;
    case "korale": return <><path d="M54 79H30C22 79 16 75 11 68M40 79C34 74 32 68 32 60M32 79C27 84 24 88 22 93M20 76C14 78 9 79 4 78" stroke={main} strokeWidth="8.5" strokeLinecap="round" fill="none" />{[[11, 68], [32, 60], [22, 93], [4, 78]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="3.4" fill={line} />)}</>;
    case "plomyki": return <><path d="M56 86C40 93 26 88 21 80C15 84 5 80 0 68C9 71 14 68 13 60C23 61 29 67 33 68C33 63 32 59 36 54C46 60 53 68 57 75Z" fill={main} /><path d="M52 81C42 84 32 81 28 76C34 77 38 75 40 71C46 74 50 77 52 81Z" fill={line} /></>;
    case "serca": return <><path d="M54 79C44 80 34 77 26 73" stroke={main} strokeWidth="6" strokeLinecap="round" fill="none" /><path d={HEART} transform={at(16, 72, 1.45, -68)} fill={main} /><path d={HEART} transform={at(36, 78, 0.7, -80)} fill={line} /><circle cx="12" cy="66" r="2.4" fill={line} /></>;
    case "gwiazdy": return <><path d="M54 79C44 80 34 77 24 72" stroke={main} strokeWidth="5.5" strokeLinecap="round" fill="none" /><path d={STAR} transform={at(14, 67, 1.4, -12)} fill={line} stroke={main} strokeWidth="1.6" strokeLinejoin="round" /><circle cx="40" cy="70" r="2.8" fill={line} /><circle cx="31" cy="85" r="2.2" fill={line} /></>;
    case "falbanki": return <><path d="M55 87C48 95 40 94 37 88C31 94 23 91 22 84C15 87 8 82 9 75C3 73 2 66 7 63C24 60 44 64 57 74Z" fill={main} /><path d="M52 79C38 79 24 75 13 69M44 82L41 88M31 79L28 85" stroke={line} strokeWidth="3.4" strokeLinecap="round" fill="none" /></>;
    default: return <><path d="M54 84C36 88 18 82 8 70C24 66 42 68 56 74Z" fill={main} /><path d="M50 79C36 80 24 77 14 71" stroke={line} strokeWidth="3.5" strokeLinecap="round" fill="none" /></>;
  }
}

/** Wzór na głowie i na brzuchu, przycięty do kształtu w Pluska.tsx. */
export function Pattern({ kind, part }: { kind: Look["pattern"]; part: "head" | "body" }) {
  const head = part === "head", c = "var(--spot)", c2 = "var(--spot2)";
  const spread = (list: number[][], draw: (s: number, i: number) => ReactNode) => <>{list.map(([x, y, s, r = 0], i) => <g key={i} transform={at(x, y, 1, r)}>{draw(s, i)}</g>)}</>;
  // Czoło i boki: środek twarzy zostaje czysty, żeby było widać minę.
  const spots = head ? [[72, 48, 1], [100, 43, 0.75], [127, 48, 1.05], [87, 58, 0.55], [114, 57, 0.6], [52, 64, 0.7], [148, 65, 0.7], [47, 112, 0.6], [153, 112, 0.6]] : [[68, 134, 0.8], [130, 134, 0.85], [66, 156, 1], [135, 158, 0.95], [74, 176, 0.75], [128, 177, 0.75]];
  switch (kind) {
    case "kropki": return spread(spots, (s, i) => <circle r={6.6 * s} fill={i % 3 ? c : c2} />);
    case "serduszka": return spread(spots, (s, i) => <path d={HEART} transform={`scale(${s * 0.95}) rotate(${(i % 3) * 12 - 12})`} fill={i % 3 ? c : c2} />);
    case "gwiazdki": return spread(spots, (s, i) => <path d={STAR} transform={`scale(${s * 0.82}) rotate(${i * 17})`} fill={i % 3 ? c : c2} />);
    case "platki": return spread(spots, (s) => <path d="M0 -8V8M-7 -4L7 4M-7 4L7 -4M-2.5 -6.500L0 -4L2.5 -6.500M-2.5 6.500L0 4L2.5 6.5" transform={`scale(${s * 0.95})`} stroke={c} strokeWidth="2" strokeLinecap="round" fill="none" />);
    case "paski": return head ? <path d="M82 26Q86 44 80 60M100 24V56M118 26Q114 44 120 60M38 70L56 74M162 70L144 74M40 106L54 102M160 106L146 102" stroke={c} strokeWidth="7.5" strokeLinecap="round" fill="none" /> : <path d="M52 136Q64 140 72 136M148 136Q136 140 128 136M50 154Q62 158 70 153M150 154Q138 158 130 153M56 173Q68 176 76 171M144 173Q132 176 124 171" stroke={c} strokeWidth="7.5" strokeLinecap="round" fill="none" />;
    case "fale": return head ? <path d="M40 58q7.5 -8 15 0t15 0 15 0 15 0 15 0 15 0 15 0 15 0M48 46q7 -7 14 0t14 0 14 0 14 0 14 0 14 0 14 0" stroke={c} strokeWidth="4.5" strokeLinecap="round" fill="none" /> : <><path d="M46 158q6 -7 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0V196H46Z" fill={c} opacity=".55" /><path d="M46 172q6 -7 12 0t12 0 12 0 12 0 12 0 12 0 12 0 12 0 12 0V196H46Z" fill={c2} opacity=".6" /></>;
    case "latki": return head ? <><path d="M44 74C46 58 60 56 72 64C86 70 88 92 74 98C58 104 42 92 44 74Z" fill={c} /><path d="M156 74C154 58 140 56 128 64C114 70 112 92 126 98C142 104 158 92 156 74Z" fill={c} /><path d="M92 30C108 28 116 38 106 46C98 50 86 42 92 30Z" fill={c2} /></> : <><path d="M50 126C66 122 78 130 72 142C64 150 50 146 50 126ZM150 126C134 122 122 130 128 142C136 150 150 146 150 126Z" fill={c} /><path d="M56 172C64 164 78 170 76 182L58 190ZM144 172C136 164 122 170 124 182L142 190Z" fill={c} /></>;
    case "plomienie": return head ? <><path d="M56 30H144V44C140 54 134 58 131 50C128 62 120 68 116 54C112 66 104 74 100 56C96 74 88 66 84 54C80 68 72 62 69 50C66 58 60 54 56 44Z" fill={c} /><path d="M70 28H130V38C126 48 121 48 118 42C114 52 107 56 100 44C93 56 86 52 82 42C79 48 74 48 70 38Z" fill={c2} /></> : <><path d="M46 192V166C54 158 58 166 60 172C64 158 70 160 73 174C78 166 82 172 84 192ZM154 192V166C146 158 142 166 140 172C136 158 130 160 127 174C122 166 118 172 116 192Z" fill={c} /><path d="M50 192V178C56 172 60 178 62 184C66 176 70 180 72 192ZM150 192V178C144 172 140 178 138 184C134 176 130 180 128 192Z" fill={c2} /></>;
    case "tecza": { const bow = ["#ff8a8a", "#ffb86b", "#ffe07a", "#9fe39b", "#8ad4f2", "#b7a2f2"]; return head ? <>{bow.map((f, i) => <path key={f} d={`M${26 + i * 7} 90A${74 - i * 7} ${70 - i * 7} 0 0 1 ${174 - i * 7} 90`} stroke={f} strokeWidth="7.6" fill="none" opacity=".92" />)}</> : <>{bow.map((f, i) => <rect key={f} x="44" y={118 + i * 12} width="112" height="12.5" fill={f} opacity=".92" />)}</>; }
    case "galaktyka": return head ? <><ellipse cx="72" cy="52" rx="34" ry="15" fill={c} opacity=".5" transform="rotate(-24 72 52)" /><ellipse cx="136" cy="70" rx="26" ry="13" fill={c2} opacity=".42" transform="rotate(38 136 70)" /><ellipse cx="60" cy="112" rx="24" ry="10" fill={c2} opacity=".32" />{spread([[70, 47, 0.55], [96, 42, 0.4], [124, 46, 0.6], [146, 62, 0.4], [50, 66, 0.4], [152, 106, 0.42]], (s) => <path d={STAR} transform={`scale(${s})`} fill="#fff6cf" />)}{[[84, 52], [110, 54], [58, 54], [138, 52], [46, 98], [100, 62], [142, 116]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.5" fill="#fff" />)}</> : <><ellipse cx="68" cy="142" rx="24" ry="13" fill={c} opacity=".45" transform="rotate(30 68 142)" /><ellipse cx="136" cy="168" rx="24" ry="12" fill={c2} opacity=".42" transform="rotate(-34 136 168)" />{spread([[66, 136, 0.5], [134, 142, 0.45], [70, 172, 0.42], [130, 176, 0.5]], (s) => <path d={STAR} transform={`scale(${s})`} fill="#fff6cf" />)}</>;
    case "pestki": return head ? <path d="M58 26Q66 42 58 58M79 22Q86 38 79 54M100 20Q106 36 100 52M121 22Q114 38 121 54M142 26Q134 42 142 58" stroke={c} strokeWidth="7" strokeLinecap="round" fill="none" /> : <>{[[88, 152], [100, 147], [112, 152], [94, 166], [107, 166]].map(([x, y]) => <path key={x} d="M0 -4C3 0 2.6 4 0 4S-3 0 0 -4Z" transform={at(x, y, 0.95, (x - 100) * 2)} fill={c2} />)}<path d="M54 128Q64 142 55 158M146 128Q136 142 145 158M60 164Q68 174 62 186M140 164Q132 174 138 186" stroke={c} strokeWidth="7" strokeLinecap="round" fill="none" /></>;
    default: return null;
  }
}
const IRIS: Record<Look["eyes"], [string, string]> = { ciemne: ["", ""], niebieskie: ["#3f9fe8", "#3f9fe8"], zielone: ["#35ab74", "#35ab74"], bursztynowe: ["#e0912a", "#e0912a"], fioletowe: ["#8f62e0", "#8f62e0"], rozowe: ["#ec6c9c", "#ec6c9c"], dwa: ["#35ab9c", "#e0912a"] };
export const irisOf = (eyes: Look["eyes"], left: boolean) => IRIS[eyes][left ? 0 : 1];
