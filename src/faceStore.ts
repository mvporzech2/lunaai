// Model ze zdjęcia jest zapisany tylko w tej przeglądarce. Osobny plik, bo wylogowanie nie potrzebuje całej grafiki 3D.
import type { FullLook } from "../shared/look.ts";

/** Co zostaje ze zdjęcia: kolor skóry i proporcje twarzy. Samo zdjęcie nie jest zapisywane. */
export type FaceModel = {
  v: 2;
  /** Kolor skóry z policzków (liniowo, 0–1) i karnacja, do której jest najbliżej. */
  tint: [number, number, number]; kind: FullLook["skin"];
  /** Rysy w skali od -1 do 1: szeroka twarz, szeroka żuchwa, szeroki nos, długa twarz, wysunięty podbródek. */
  shape: { wide: number; jaw: number; nose: number; long: number; chin: number };
};

function store<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((ok, no) => {
    const o = indexedDB.open("luna", 1);
    o.onupgradeneeded = () => o.result.createObjectStore("twarz");
    o.onerror = () => no(o.error);
    o.onsuccess = () => { const t = o.result.transaction("twarz", mode), r = run(t.objectStore("twarz")); t.oncomplete = () => { o.result.close(); ok(r.result); }; t.onerror = t.onabort = () => { o.result.close(); no(t.error); }; };
  });
}
export const saveFace = (account: string, face: FaceModel) => store("readwrite", (s) => s.put(face, account)).then(() => {});
export async function loadFace(account: string): Promise<FaceModel | null> {
  const f = await store<FaceModel | undefined>("readonly", (s) => s.get(account));
  // Starsze zapisy (z poprzedniej postaci) pomijamy.
  return f && f.v === 2 ? f : null;
}
export const forgetFaces = () => store("readwrite", (s) => s.clear());
