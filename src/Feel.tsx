// Ustawienia w Profilu: kolory z nastroju, dźwięki i wibracje.
import { useState } from "react";
import { canShake, setShakes, setSounds, shakes, soundsOn } from "./feel.ts";
import { moodColors, setMoodColors } from "./theme.ts";

function Toggle({ get, set, title, text }: { get: () => boolean; set: (on: boolean) => void; title: string; text: string }) {
  const [on, setOn] = useState(get);
  return <label className="check"><input type="checkbox" checked={on} onChange={(e) => { setOn(e.target.checked); set(e.target.checked); }} /><span><b>{title}</b><br /><small className="muted">{text}</small></span></label>;
}
export function FeelSettings() {
  return (
    <section className="card setting">
      <h2>Kolory, dźwięki i wibracje</h2>
      <p className="muted">Wybór zapamiętujemy na tym urządzeniu.</p>
      <div className="toggles">
        <Toggle get={moodColors} set={setMoodColors} title="Kolory z nastroju" text="Gdy zapiszesz, jak się czujesz, aplikacja lekko zmieni barwy do końca dnia." />
        <Toggle get={soundsOn} set={setSounds} title="Dźwięki" text="Ciche dźwięki w rozmowie, nauce i grach." />
        {canShake && <Toggle get={shakes} set={setShakes} title="Wibracje" text="Delikatne drgnięcie przy ważniejszych dotknięciach." />}
      </div>
    </section>
  );
}
