# Luna na Vercel

Projekt jest gotowy do wdrożenia. Ustawienia są w `vercel.json`: serwer we Frankfurcie, do 300 sekund na odpowiedź.

## Zanim zaczniesz
- **AI:** próbne API NVIDIA (`integrate.api.nvidia.com`) nie może działać w aplikacji dla ludzi ani dostawać danych osobowych i zdrowotnych ([regulamin](https://assets.ngc.nvidia.com/products/api-catalog/legal/NVIDIA%20API%20Trial%20Terms%20of%20Service.pdf), punkty 1.2, 1.4, 2.6, 4.3). Przed wpuszczeniem użytkowników ustaw `NVIDIA_BASE_URL` i klucz płatnego dostawcy tego modelu.
- **Plan Vercel:** darmowy Hobby jest do użytku prywatnego i niekomercyjnego. Gdy Luna ma zarabiać, potrzebny jest Pro ([zasady](https://vercel.com/docs/limits/fair-use-guidelines)).
- **Prawo:** polityka prywatności, regulamin i kopie zapasowe bazy. Luna przechowuje dane o zdrowiu, także osób niepełnoletnich.

## 1. Wpuść Vercel do bazy
Vercel łączy się z różnych adresów IP, więc w Atlas otwórz **Database & Network Access → IP Access List → Add IP Address** i dodaj `0.0.0.0/0`.

Bazę chroni wtedy tylko login i hasło. Dlatego użyj długiego, wygenerowanego hasła i użytkownika z prawem `readWrite` tylko do bazy `luna`.

## 2. Utwórz projekt
W folderze projektu uruchom polecenie i zaloguj się, gdy o to poprosi. Na pytania odpowiadaj Enterem, a projekt nazwij `luna`.

```powershell
npx vercel
```

Plik `.env` nie jest wysyłany. Strona się otworzy, ale logowanie ruszy dopiero po krokach 3–6.

## 3. Dodaj zmienne
Na vercel.com otwórz projekt, potem **Settings → Environment Variables**. Dodaj je dla środowiska **Production**:

| Nazwa | Wartość |
| --- | --- |
| `MONGODB_URI` | ta sama co w `.env` |
| `MONGODB_DB` | `luna` |
| `NVIDIA_API_KEY` | klucz do modelu |
| `NVIDIA_BASE_URL` | adres dostawcy modelu |
| `GROQ_API_KEY` | klucz z [console.groq.com](https://console.groq.com/keys) do kursów w Nauce. Bez niego działają tylko języki. Limit żądań i tokenów jest wspólny dla całej aplikacji, sprawdź go na swoim koncie Groq. |
| `GOOGLE_CLIENT_ID` | ten sam co w `.env` |
| `GOOGLE_CLIENT_SECRET` | ten sam co w `.env` |
| `APP_URL` | `https://www.lunaapp.pl` |
| `RESEND_API_KEY` | klucz z [resend.com](https://resend.com) (darmowy plan: 3000 maili miesięcznie). Potrzebny do maila „Nie pamiętam PIN-u”. |
| `MAIL_FROM` | nadawca, np. `Luna <pin@lunaapp.pl>`. Domenę `lunaapp.pl` trzeba najpierw dodać i potwierdzić w Resend (**Domains**, rekordy DNS). |
| `CRON_SECRET` | nieobowiązkowe: dowolny długi losowy ciąg. Vercel sam dołącza go do codziennego wywołania `/api/cron`, a obcy nie wywołają go bez niego. |

Klucze, hasła i `MONGODB_URI` oznacz jako tajne (Secret lub Sensitive). Nie dodawaj `DEV_LOGIN` ani `PORT`.

## 4. Podepnij domenę
1. W **Settings → Domains** dodaj `www.lunaapp.pl` oraz `lunaapp.pl`.
2. Ustaw, żeby `lunaapp.pl` przekierowywało na `www.lunaapp.pl`.
3. Vercel pokaże rekordy DNS. Przepisz je w panelu firmy, w której masz domenę.

## 5. Google
W Google Cloud, w swoim kliencie, w polu **Autoryzowane identyfikatory URI przekierowania** musi być:

```
https://www.lunaapp.pl/api/auth/google/callback
```

Potem w **Odbiorcy** kliknij **Opublikuj aplikację**.

## 6. Opublikuj
```powershell
npx vercel --prod
```

To samo polecenie uruchamiasz po każdej zmianie w kodzie i po każdej zmianie zmiennych.

## 7. Sprawdź
Otwórz https://www.lunaapp.pl/api/auth/options. Poprawny wynik to `{"google":true,"dev":false}`. Potem zaloguj się i napisz wiadomość.

| Objaw | Przyczyna |
| --- | --- |
| „Baza danych chwilowo nie odpowiada” | Złe `MONGODB_URI` albo brak `0.0.0.0/0` w Atlas. |
| `"google":false` | Brak kluczy Google. Po dodaniu opublikuj jeszcze raz. |
| `redirect_uri_mismatch` | Adres w Google nie zgadza się z `APP_URL`, np. brakuje `www`. |
| „Otwórz aplikację pod adresem…” | Strona jest otwarta pod innym adresem niż `APP_URL`, np. `*.vercel.app`. |
| Brak przypomnień | Na iPhonie powiadomienia działają tylko po dodaniu Luny do ekranu początkowego (Udostępnij → Do ekranu początkowego). Wysyłka idzie raz dziennie, o 16:00 UTC (`vercel.json`). |
| „Wysyłka maili nie jest jeszcze skonfigurowana” | Brak `RESEND_API_KEY`. Po dodaniu opublikuj jeszcze raz. |
| Mail z PIN-em nie dochodzi | Sprawdź Spam. W Resend → **Logs** widać każdą wysyłkę; domena z `MAIL_FROM` musi mieć status Verified. |
| Inny błąd | Na vercel.com otwórz **Logs** w projekcie. |
