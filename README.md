# Luna

Czat z AI, który sam prowadzi notatki o Twoim życiu. Na pasku: Rozmowa (także ze zdjęciem i dyktowaniem), Inne i Profil. W „Inne” są kafelki: Nauka (języki i kursy na dowolny temat), Cele, Zdrowie, Spokój (oddech i pięć zmysłów), Dziennik, Wspomnienia (wyszukiwarka i oś czasu), „Pomóż mi napisać”, Garderoba (ubrania za naukę i cele), Listy do siebie, Ulubione i Informacje. Charakter Luny i długość odpowiedzi ustawia się w Profilu. „Rok z Luną” pokazuje się sam od 20 grudnia 2027 r. (`shared/year.ts`); lokalnie można go obejrzeć wcześniej z `YEAR_PREVIEW=2026`.

## Uruchomienie

1. `npm install`
2. Uzupełnij plik `.env` (wzór: `.env.example`):
   - **AI (Luna 3.5):** klucz `NVIDIA_API_KEY` z https://build.nvidia.com/nvidia/nemotron-3.5-super-vl-120b-a12b
   - **Nauka (Luna-1.5 Learn):** klucz `GROQ_API_KEY` z https://console.groq.com/keys. Puste = działają tylko kursy językowe.
   - **Baza:** `MONGODB_URI`, instrukcja w [MONGODB.md](MONGODB.md). Puste = lokalna baza w `data/mongo`.
   - **Google:** identyfikator OAuth typu „Aplikacja internetowa” z https://console.cloud.google.com/apis/credentials
     z adresem przekierowania `http://localhost:3000/api/auth/google/callback`
3. `npm run dev`, potem http://localhost:3000

`DEV_LOGIN=1` pokazuje „konto testowe”, żeby działać bez Google. W produkcji przycisk jest zawsze wyłączony.

## Jak to działa

- `server/prompts.ts`: zasady Luny, osobno dla osób poniżej i powyżej 18 lat.
- `server/slownik.ts`: słownik polszczyzny (pewne poprawki, ściąga z form, wołacze). Nowy błąd Luny dopisz tutaj. `server/zegar.ts`: data, godzina i święta.
- `server/ai.ts`: model i narzędzia, którymi Luna zapisuje notatki, kalendarz i wygląd aksolotla.
- `server/db.ts`, `server/mongo.ts`: MongoDB.
- `shared/wardrobe.ts`: 15 odmian aksolotla, wzory, skrzela, oczy, stroje, tła i więź. `src/Pluska.tsx`, `src/skin.tsx`, `src/props.tsx`, `src/acts.ts`: rysunek SVG i animacje. `src/Pet.tsx`: głaskanie i wybór odmiany.
- `shared/bottle.ts`, `server/bottles.ts`, `src/Bottle.tsx`: list w butelce. Link `/#butelka=…` otwiera się bez logowania i działa 90 dni. Numer w linku jest losowy (128 bitów), więc nie da się go zgadnąć.
- `server/mail.ts`: maile (Resend) i ich szablon w stylu Luny. `src/theme.ts`: jasny, ciemny albo systemowy motyw.
- `server/life.ts`, `server/weekly.ts`, `server/push.ts`, `server/lock.ts`: nastrój, ważne daty, powroty do tematów, podsumowanie tygodnia, powiadomienia i blokada.
- `server/groq.ts`, `server/learn.ts`: kursy tworzone w tle przez `openai/gpt-oss-120b`. Sześć kroków zapisywanych w bazie, co najmniej 2 minuty (`LEARN_MIN_MS`), a gotowy kurs znika po 7 dniach. `shared/languages.ts`: słówka i lekcje języków, bez AI.
- `server/extras.ts`: cele, zdjęcia w rozmowie (najpierw ocena bezpieczeństwa, potem zapis na 30 dni), pisanie w trzech tonach, wyszukiwarka i oś czasu.
- `shared/blocks.ts`, `src/Rich.tsx`: interaktywne odpowiedzi (lista, quiz, wykres, porównanie, kroki). `shared/modes.ts`, `server/hints.ts`: tryby rozmowy i wskazówki dla modelu.
- `shared/plans.ts`, `server/plans.ts`, `src/Plans.tsx`: plany, które Luna układa sama z rozmowy, i przypomnienia o krokach.
- `src/Voice.tsx`, `shared/speech.ts`: rozmowa głosowa. Słucha i mówi przeglądarka, więc jakość głosu zależy od urządzenia.
- `src/readFile.ts`, `shared/pdf.ts`: notatki ze zdjęć i PDF-ów. PDF czytamy w przeglądarce, a skany bez tekstu trzeba sfotografować.
- `src/Break.tsx`, `shared/games.ts`: gry na przerwę i lista słów. `src/feel.ts`, `src/grow.ts`, `src/vibe.css`: dźwięki, wibracje, przejścia i kolory z nastroju.
- `shared/party.ts`, `server/party.ts`, `src/Party.tsx`: Impreza na jednym telefonie. Imiona graczy zostają na urządzeniu.
- `src/gen.css`, `src/gen`: bąbelki przy generowaniu, osobny GIF dla każdego motywu i nastroju.
- `public/okladki`: okładki kafelków. Wszystkie są z generatora obrazów w jednym stylu (miękka plastelina, morze, ciepłe światło). Po podmianie pliku podnieś numer w `cover` w `src/ui.tsx`.
- `shared/flo.ts`: odczyt eksportu z Flo (JSON, TXT). Flo nie publikuje opisu formatu.
- `shared/cycle.ts`: obliczenia cyklu i prognozy.

Każda wiadomość to dwa równoległe zapytania, odpowiedź i notatki, a potem krótka korekta języka (do 4 zapytań, po jednym na część odpowiedzi). Styl na żywym modelu sprawdzisz przez `npm run rozmowy`. Krótkie awarie API są ponawiane przez ok. 20 s.

Wiek poprawia administrator w panelu albo z serwera: `npm run set-age -- adres@email 19`.

## Panel administratora

Przycisk „Admin panel” jest na dole zakładki Inne i widzi go tylko konto Google administratora. O dostępie decyduje serwer przy każdym zapytaniu (`server/admin.ts`): właściwy adres, odblokowana aplikacja i PIN podany w ciągu ostatnich 15 minut. Wszyscy inni dostają 404.

W `server/config.ts` jest skrót SHA-256 adresu. Inne konto można wskazać zmienną `ADMIN_EMAIL`. Każde zajrzenie do cudzych danych i każda zmiana trafiają do dziennika `admin_log` na rok. Kalendarza zdrowia, notatek i listów do siebie panel nie pokazuje.

## Testy

`npm test` i `npm run check`. Aplikację z atrapą AI i bazą w pamięci uruchomisz dwoma poleceniami:
`node test/fake-ai.ts` oraz `node --env-file=test/fake.env server/index.ts` (http://localhost:3100).

Wdrożenie w internecie: [VERCEL.md](VERCEL.md). `server/app.ts` to wspólne API, `server/index.ts` uruchamia je lokalnie, a `api/index.ts` na Vercel.

## Bezpieczeństwo

- Zmiana PIN-u, wyłączenie blokady i usunięcie konta wymagają obecnego PIN-u, a po zmianie pozostałe urządzenia od razu się blokują. W Profilu można też wylogować inne urządzenia.
- Nagłówki, w tym politykę treści (CSP), ustawia `vercel.json`, a `server/index.ts` używa tych samych. Po zmianie skryptu motywu w `index.html` popraw jego skrót SHA-256 w `vercel.json`. Pilnuje tego test.
- `CRON_SECRET` na Vercel (długi losowy tekst) sprawia, że zadania w tle uruchomi tylko Vercel. Bez niego też działają, ale może je wywołać każdy.
- `test/bezpieczenstwo.test.ts` sprawdza znane luki. Nową dopisz tam razem z poprawką.

## Przed udostępnieniem innym

- **API NVIDIA:** adres `integrate.api.nvidia.com` jest próbny. [Regulamin](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf)
  zakazuje użycia produkcyjnego (1.2, 1.4) oraz wysyłania danych osobowych i zdrowotnych (2.6, 4.3). Do prób używaj zmyślonych danych.
  Potem wpisz w `NVIDIA_BASE_URL` adres płatnego dostawcy tego modelu albo własnego serwera NIM.
- Sprawdź odpowiedzi z prawdziwym modelem, zwłaszcza dla osób poniżej 18 lat.
- Adres HTTPS w `APP_URL`, `npm run build`, `npm start`, baza z kopiami zapasowymi.
- Dyktowanie korzysta z rozpoznawania mowy przeglądarki. Chrome i Safari mogą wysyłać nagranie do Google lub Apple. Firefox go nie obsługuje.
- Polityka prywatności i regulamin. Dane o zdrowiu to w RODO dane szczególnej kategorii.
- Osoby poniżej 16 lat: w Polsce potrzebna jest zgoda rodzica. Teraz to tylko pole do zaznaczenia, bez weryfikacji.
