import { test } from "node:test";
import assert from "node:assert/strict";
import { tidy, vocative } from "../server/slownik.ts";
import { clock, daysLeft, easter, isAboutTime, safeZone } from "../server/zegar.ts";
import { sameMeaning } from "../server/ai.ts";

test("pewne błędy poprawia kod, a poprawne zdania zostają", () => {
  for (const [bad, good] of [
    ["Wogóle narazie poprostu wziąść", "W ogóle na razie po prostu wziąć"], ["Zostało 3 dni", "Zostały 3 dni"], ["kredyt z stałą stopą", "kredyt ze stałą stopą"],
    ["w wtorek w Francji", "we wtorek we Francji"], ["Wokół 14. dnia", "Około 14. dnia"], ["przy zmiennej oprocentowaniu", "przy zmiennym oprocentowaniu"],
    ['Napisz "hej" — i już', "Napisz „hej” – i już"],
  ]) assert.equal(tidy(bad), good);
  for (const ok of ["z szefem, z siostrą, z zimna, z sobą, z żoną", "w wodzie, w firmie, wokół domu", "Zasługujesz na prawdę.", "w jej mieszkaniu", "Zostało 5 dni.", "`z stałą` https://a.pl/w-wtorek", "Hej!\n\n- raz\n- dwa"]) assert.equal(tidy(ok), ok);
});
test("wołacz imion", () => {
  for (const [name, g, want] of [["Ola", "female", "Olu"], ["Kasia", "female", "Kasiu"], ["Zofia", "female", "Zofio"], ["Maja", "female", "Maju"], ["Alicja", "female", "Alicjo"], ["Nicole", "female", "Nicole"],
    ["Kuba", "male", "Kubo"], ["Paweł", "male", "Pawle"], ["Tomek", "male", "Tomku"], ["Michał", "male", "Michale"], ["Oskar", "male", "Oskarze"], ["Antoni", "male", "Antoni"], ["x_1", "male", null]] as const) assert.equal(vocative(name, g), want);
});
test("zegar: strefa, święta i odmiana dni", () => {
  const c = clock("2026-12-21", "Europe/Warsaw", new Date("2026-12-21T17:05:00Z"));
  assert.equal(c.teraz.godzina, "18:05");
  assert.equal(c.najblizsze_dni["czwartek, 24 grudnia (Wigilia)"], "2026-12-24");
  assert.deepEqual(c.najblizsze_swieta[0], { co: "Wigilia", kiedy: "czwartek, 24 grudnia", ile: "zostały 3 dni" });
  for (const s of ["która godzina?", "mamy dziś czwartek?", "ile zostało do wigilii"]) assert.ok(isAboutTime(s), s);
  for (const s of ["hej, co tam?", "wkurza mnie ten ton", "czemu w windzie czuję się cięższy?"]) assert.ok(!isAboutTime(s), s);
  assert.equal(easter(2027), "2027-03-28");
  assert.deepEqual([1, 2, 5, 12, 22].map(daysLeft), ["jutro", "zostały 2 dni", "zostało 5 dni", "zostało 12 dni", "zostały 22 dni"]);
  assert.equal(safeZone("Nie/Ma"), "Europe/Warsaw");
  assert.equal(safeZone("America/New_York"), "America/New_York");
});
test("korekta nie może zmienić treści", () => {
  const t = "Zadzwoń pod 116 111, ta siła odczuwasz jako ciężar, a potem idź odpocząć.";
  assert.ok(sameMeaning(t, t.replace("ta siła", "tę siłę")));
  assert.ok(!sameMeaning(t, t.replace("116 111", "116 123")));
  assert.ok(!sameMeaning(t, "Oczywiście, oto poprawiona wiadomość o czymś zupełnie innym, 116 111."));
});
