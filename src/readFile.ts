// Zamienia zdjęcie zeszytu, PDF albo plik tekstowy na notatki do kursu.
import { PdfError, pdfText } from "../shared/pdf.ts";
import { NOTES_MAX } from "../shared/learn.ts";
import { api } from "./api.ts";
import { shrink } from "./picture.ts";

type Read = { text: string; topic: string };
/** Odczyt na serwerze: zdjęcia ogląda model, a długi tekst skraca do najważniejszych rzeczy. */
const ask = (body: { photo: string } | { text: string }) => api<Read>("POST", "/learn/read", body);
export async function readNotes(file: File): Promise<Read> {
  if (file.type.startsWith("image/")) return ask({ photo: await shrink(file) });
  if (file.size > 20_000_000) throw new Error("Ten plik jest za duży. Zmieści się do 20 MB.");
  let text = "";
  if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
    try { text = await pdfText(new Uint8Array(await file.arrayBuffer())); } catch (e) { throw e instanceof PdfError ? e : new Error("Nie umiem odczytać tego PDF-a. Zrób zdjęcia stron."); }
  } else if (file.type.startsWith("text/") || /\.(txt|md)$/i.test(file.name)) text = (await file.text()).trim();
  else throw new Error("Wybierz zdjęcie, PDF albo plik TXT.");
  if (!text) throw new Error("Ten plik jest pusty.");
  return text.length <= NOTES_MAX / 2 ? { text, topic: "" } : ask({ text: text.slice(0, 24_000) });
}
