import { Upload } from "lucide-react";

export const FLO_MAX = 12e6;
export const FLO_EMPTY = "W tym pliku nie ma okresów, które umiem odczytać. Wybierz plik JSON lub TXT, który przysłało Flo.";
export function FloPicker({ busy = false, onFile }: { busy?: boolean; onFile: (f: File) => void }) {
  return (
    <>
      <ol className="how">
        <li>W aplikacji Flo stuknij swój awatar, potem Pomoc i Skontaktuj się z nami.</li>
        <li>Napisz, że prosisz o eksport swoich danych.</li>
        <li>Gdy dostaniesz pliki, wybierz tutaj plik JSON. Plik TXT też może zadziałać.</li>
      </ol>
      <label className="file">
        <Upload size={22} /><b>{busy ? "Sprawdzam plik…" : "Wybierz plik"}</b><span>JSON lub TXT</span>
        <input type="file" accept=".json,.txt,application/json,text/plain" disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
      </label>
    </>
  );
}
