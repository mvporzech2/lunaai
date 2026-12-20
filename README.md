# Luna

Czat z AI, który sam prowadzi notatki o Twoim życiu. Zakładki: Rozmowa, Informacje (notatki i postać 3D), Zdrowie (dla kobiet, które ją wybiorą) i Profil.

## Uruchomienie

1. `npm install`
2. Uzupełnij plik `.env` (wzór: `.env.example`):
   - **AI (Luna 3.5):** klucz `NVIDIA_API_KEY` z https://build.nvidia.com/nvidia/nemotron-3.5-super-vl-120b-a12b
   - **Baza:** `MONGODB_URI`, instrukcja w [MONGODB.md](MONGODB.md). Puste = lokalna baza w `data/mongo`.
   - **Google:** identyfikator OAuth typu „Aplikacja internetowa” z https://console.cloud.google.com/apis/credentials
     z adresem przekierowania `http://localhost:3000/api/auth/google/callback`
3. `npm run dev`, potem http://localhost:3000

`DEV_LOGIN=1` pokazuje „konto testowe”, żeby działać bez Google. W produkcji przycisk jest zawsze wyłączony.

## Jak to działa

- `server/prompts.ts`: zasady Luny, osobno dla osób poniżej i powyżej 18 lat.
- `server/ai.ts`: model i narzędzia, którymi Luna zapisuje notatki, kalendarz i wygląd postaci.
- `server/db.ts`, `server/mongo.ts`: MongoDB.
- `shared/look.ts`: lista cech postaci. `src/figure.ts` i `src/Avatar3D.tsx`: jej kształty i animacje.
- `shared/flo.ts`: odczyt eksportu z Flo (JSON, TXT). Flo nie publikuje opisu formatu.
- `shared/cycle.ts`: obliczenia cyklu i prognozy.

Każda wiadomość to dwa równoległe zapytania: odpowiedź i notatki. Krótkie awarie API są ponawiane przez ok. 20 s.

Wiek można poprawić tylko z serwera: `npm run set-age -- adres@email 19`.

## Testy

`npm test` i `npm run check`. Aplikację z atrapą AI i bazą w pamięci uruchomisz dwoma poleceniami:
`node test/fake-ai.ts` oraz `node --env-file=test/fake.env server/index.ts` (http://localhost:3100).

Wdrożenie w internecie: [VERCEL.md](VERCEL.md). `server/app.ts` to wspólne API, `server/index.ts` uruchamia je lokalnie, a `api/index.ts` na Vercel.

## Przed udostępnieniem innym

- **API NVIDIA:** adres `integrate.api.nvidia.com` jest próbny. [Regulamin](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf)
  zakazuje użycia produkcyjnego (1.2, 1.4) oraz wysyłania danych osobowych i zdrowotnych (2.6, 4.3). Do prób używaj zmyślonych danych.
  Potem wpisz w `NVIDIA_BASE_URL` adres płatnego dostawcy tego modelu albo własnego serwera NIM.
- Sprawdź odpowiedzi z prawdziwym modelem, zwłaszcza dla osób poniżej 18 lat.
- Adres HTTPS w `APP_URL`, `npm run build`, `npm start`, baza z kopiami zapasowymi.
- Polityka prywatności i regulamin. Dane o zdrowiu to w RODO dane szczególnej kategorii.
- Osoby poniżej 16 lat: w Polsce potrzebna jest zgoda rodzica. Teraz to tylko pole do zaznaczenia, bez weryfikacji.
