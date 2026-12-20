# Jak podpiąć MongoDB do Luny

Bez konfiguracji `npm run dev` używa lokalnej bazy w folderze `data/mongo`. Wystarczy do prób na swoim komputerze.
Poniżej podłączenie bazy w chmurze (MongoDB Atlas, darmowy klaster 0,5 GB). Nazwy przycisków są po angielsku, tak jak w panelu.

## 1. Załóż darmowy klaster
1. Wejdź na https://www.mongodb.com/cloud/atlas/register i załóż konto.
2. W projekcie kliknij **Create**.
3. Wybierz opcję **Free (M0)**.
4. Wybierz dostawcę i region w Europie, np. Frankfurt, jeśli jest na liście. Dane o zdrowiu najlepiej trzymać w UE.
5. Wpisz nazwę, np. `luna` (później jej nie zmienisz), i kliknij **Create**.

## 2. Utwórz użytkownika bazy
Atlas zapyta o to od razu po utworzeniu klastra. Później znajdziesz to w **Security → Database & Network Access → Database Users → Add New Database User**.

1. Zostaw metodę **Password**.
2. Wpisz nazwę, np. `luna-app`.
3. Kliknij **Autogenerate Secure Password** i skopiuj hasło w bezpieczne miejsce.
4. Najbezpieczniej w **Specific Privileges** dać `readWrite` tylko do bazy `luna`. Użytkownik nie potrzebuje praw administratora.
5. Kliknij **Add User**.

To nie jest Twoje konto do strony Atlas, tylko osobny użytkownik, którym loguje się aplikacja.

## 3. Wpuść swój komputer
1. Otwórz **Database & Network Access → IP Access List → Add IP Address**.
2. Dodaj swój obecny adres IP i kliknij **Confirm**.

Domowy adres IP czasem się zmienia. Jeśli aplikacja nagle przestanie łączyć się z bazą, dodaj nowy.
Do pracy na swoim komputerze nie wpisuj `0.0.0.0/0`, bo to otwiera bazę na cały internet. Wyjątkiem jest [wdrożenie na Vercel](VERCEL.md).

## 4. Skopiuj adres bazy
1. Przy klastrze kliknij **Connect**, a potem **Drivers**.
2. Wybierz **Node.js** i skopiuj adres. Wygląda tak:
   `mongodb+srv://luna-app:<db_password>@luna.abc12.mongodb.net/?appName=luna`

## 5. Wklej go do pliku `.env`
Zamień `<db_password>` razem z nawiasami na hasło z kroku 2:

```
MONGODB_URI=mongodb+srv://luna-app:TwojeHaslo@luna.abc12.mongodb.net/?appName=luna
MONGODB_DB=luna
```

Znaki specjalne w haśle trzeba zakodować, np. `@` → `%40`, `#` → `%23`, `/` → `%2F`, `:` → `%3A`, `%` → `%25`.
Nikomu nie pokazuj pliku `.env`. Jest już w `.gitignore`.

## 6. Uruchom i sprawdź
1. Zatrzymaj aplikację (Ctrl+C) i uruchom `npm run dev`.
2. W terminalu powinno się pojawić **Połączono z MongoDB.**
3. Załóż konto w aplikacji. W Atlas, w przeglądarce danych klastra, zobaczysz bazę `luna` z kolekcją `users`.

Kolekcje i indeksy tworzą się same. Konta z bazy lokalnej nie przenoszą się do Atlas.

## Gdy coś nie działa
| Komunikat w terminalu | Co zrobić |
| --- | --- |
| Zły użytkownik lub hasło | Użyj danych z kroku 2 i zakoduj znaki specjalne (krok 5). |
| Baza nie odpowiada | Dodaj swój adres IP (krok 3). Sprawdź, czy klaster nie jest wstrzymany: darmowy wstrzymuje się po 30 dniach bez połączeń. |
| Nie znaleziono serwera | Skopiuj adres jeszcze raz (krok 4). |
| Zły format | Sprawdź, czy nie zostały nawiasy `< >` i czy hasło jest zakodowane. |

## Zanim wpuścisz innych
Darmowy klaster nie ma zwykłych kopii zapasowych. Przed startem z prawdziwymi użytkownikami przejdź na płatny plan z kopiami.

Dokumentacja: [klaster](https://www.mongodb.com/docs/atlas/tutorial/deploy-free-tier-cluster/) · [użytkownicy](https://www.mongodb.com/docs/atlas/security-add-mongodb-users/) · [adresy IP](https://www.mongodb.com/docs/atlas/security/ip-access-list/) · [połączenie](https://www.mongodb.com/docs/atlas/driver-connection/)
