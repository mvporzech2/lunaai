# Postać 3D: skąd się bierze

`build.mjs` robi z pakietu Quaternius „Universal Base Characters” lekkie pliki dla przeglądarki
w `public/postac/`: dwa ciała (`f`, `m`), fryzury, brwi, brodę i tekstury `.webp`.
Ubrania, kucyk, warkocze, afro, chusta, okulary i mimika powstają w przeglądarce, w `src/toon.ts`.

## Źródła i licencje
- Ciała, fryzury, brwi, broda i tekstury: Quaternius, „Universal Base Characters [Standard]”
  (darmowa wersja z itch.io), licencja **CC0**. Nie wymaga podpisu, ale go zostawiamy:
  „Postać oparta na Universal Base Characters od Quaternius (CC0)”.
- Punkty twarzy do modelu ze zdjęcia: Google MediaPipe Face Landmarker
  (`public/twarz/face_landmarker.task` i paczka `@mediapipe/tasks-vision`), licencja **Apache 2.0**.

## Jak przebudować
```
node tools/avatar/build.mjs "<rozpakowany folder Universal Base Characters[Standard]>" [folder z modułem sharp]
```
Skrypt nadpisuje pliki w `public/postac/` (razem około 3 MB).

## Model ze zdjęcia
Ze zdjęcia bierzemy tylko kolory (skóra, oczy, włosy, zarost) i kilka proporcji twarzy
(szerokość, żuchwa, nos, długość, podbródek). `src/toon.ts` delikatnie dopasowuje do nich głowę.
Samo zdjęcie nie jest nigdzie zapisywane.
