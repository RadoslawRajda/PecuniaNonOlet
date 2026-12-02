# Frontend PecuniaNonOlet

Aplikacja mobilna React Native do obsługi kont i operacji finansowych. Frontend łączy się z API FastAPI opisanym w [`backend/README.md`](./backend/README.md).

## Wymagania

- Node.js 22.11 lub nowszy
- npm
- pnpm
- Uruchomiony backend oraz urządzenie i komputer w tej samej zaufanej sieci lokalnej (przy testach na telefonie)
- **Android:** Android Studio, Android SDK Platform 36, NDK 27.1.12297006 i JDK 17
- **iOS:** macOS, Xcode, Ruby/Bundler i CocoaPods

## Uruchomienie

W katalogu głównym repozytorium zainstaluj zależności:

```sh
pnpm install
```

Skopiuj `.env.example` do `.env` i sprawdź konfigurację opisaną w sekcji [Zmienne środowiskowe](#zmienne-środowiskowe). 

Uruchom backend zgodnie z instrukcją w [`backend/README.md`](./backend/README.md). Następnie w pierwszym terminalu uruchom Metro:

```sh
pnpm android

pnpm ios
```


Jeśli powyższe komendy nie chcą aktualizować pliku .env na telefonie (np. po aktualizacji) należey wykonać:

```sh
pnpm start --reset-cache
```

Komenda wymaga zainstalowanej aplikacji.


Polecenie iOS wymaga macOS i Xcode. Przy pierwszym uruchomieniu zainstaluj zależności Ruby poleceniem `bundle install` w katalogu głównym repozytorium, a następnie uruchom `bundle exec pod install` z katalogu `ios/`. Powtórz instalację CocoaPods po zmianie zależności natywnych. Zmiany w `.env` wymagają ponownego uruchomienia Metro.

Do testów na telefonie ustaw `API_URL` na adres HTTPS backendu dostępny z tego urządzenia. Komputer i telefon muszą być w tej samej zaufanej sieci Wi-Fi; nazwa hosta z konfiguracji musi rozwiązywać się na telefonie. Przed korzystaniem z aplikacji na urządzeniu zainstaluj i zweryfikuj lokalny CA zgodnie z sekcją [Lokalny certyfikat CA](#lokalny-certyfikat-ca).

## Zmienne środowiskowe

Frontend wczytuje główny plik `.env` podczas budowania aplikacji. Dostępne zmienne i przykładowe wartości znajdują się w [`.env.example`](./.env.example):

| Zmienna | Opis |
| --- | --- |
| `API_URL` | Bazowy adres API HTTPS, bez końcowego ukośnika, np. `https://pecunianonolet.local:8000`. |
| `TURNSTILE_SITE_KEY` | Publiczny klucz Cloudflare Turnstile używany na ekranie rejestracji. Przykład to klucz testowy — nie chroni przed botami. |
| `GOOGLE_IOS_CLIENT_ID`, `GOOGLE_ANDROID_CLIENT_ID`, `GOOGLE_WEB_CLIENT_ID` | Publiczne identyfikatory klientów OAuth z jednego projektu Google Cloud. Skonfiguruj te same identyfikatory we frontendzie i w `backend/.env`, zgodnie z [`backend/README.md`](./backend/README.md). |

Nie umieszczaj w frontendzie sekretów, takich jak `client_secret` lub klucz tajny Turnstile. Przy użyciu własnego Turnstile skonfiguruj klucz publiczny we frontendzie oraz odpowiadający mu sekret w `backend/.env`. Wartości OAuth oraz ustawienia przekierowań natywnych muszą odpowiadać konfiguracji Google opisanej w README backendu.

## Lokalny certyfikat CA

W developmentzie backend wystawia HTTPS z certyfikatem podpisanym przez lokalny prywatny CA, ponieważ publiczne urzędy certyfikacji nie wydają zaufanych certyfikatów dla domen `.local`. Telefon musi ufać temu CA, aby aplikacja mogła bezpiecznie połączyć się z API.

1. Uruchom backend i podłącz telefon oraz komputer do tej samej zaufanej sieci Wi-Fi.
2. Na telefonie otwórz `http://<adres-LAN-komputera>:8001/` i pobierz **publiczny** plik CA. Strona pokazuje instrukcję instalacji oraz odcisk SHA-256.
3. Porównaj odcisk z wartością SHA-256 wypisaną w terminalu backendu. Zainstaluj certyfikat tylko wtedy, gdy wartości są identyczne.
4. Zainstaluj certyfikat w ustawieniach systemu i włącz wymagany poziom zaufania. Instrukcje dla iOS i Androida znajdują się w [`backend/README.md`](./backend/README.md).
5. Ustaw `API_URL` na adres HTTPS backendu, np. `https://pecunianonolet.local:8000`, i uruchom ponownie Metro.

Port HTTP 8001 służy wyłącznie do pobrania publicznego CA i instrukcji. Nie wpisuj tam haseł ani danych konta. Jeśli odciski SHA-256 są różne, nie instaluj certyfikatu. Lokalny CA jest przeznaczony wyłącznie do developmentu w zaufanej sieci, nie do wdrożeń produkcyjnych.

## Uprawnienia urządzenia

Aplikacja korzysta z uprawnień systemowych tylko dla funkcji, które ich wymagają. Uprawnienia kamery i lokalizacji są proszone w kontekście funkcji, a automatyczny wybór waluty z lokalizacji jest opcjonalny.

| Uprawnienie | Zastosowanie |
| --- | --- |
| Kamera | Skanowanie kodów QR. Aplikacja prosi o dostęp po otwarciu skanera. |
| Lokalizacja podczas używania aplikacji | Opcjonalne automatyczne dobranie preferowanej waluty na podstawie kraju urządzenia. Na Androidzie używana jest lokalizacja przybliżona (`ACCESS_COARSE_LOCATION`); iOS prosi o `When In Use`. Aplikacja deklaruje, że nie zapisuje współrzędnych. Walutę można też wybrać ręcznie. |
| Zdjęcia / obrazy | Wybranie zdjęcia profilowego z biblioteki urządzenia. Dostęp jest deklarowany dla systemowego selektora zdjęć; nie jest wymagany do pozostałych funkcji profilu. |
| Internet (Android) | Połączenie z API oraz usługami logowania. To uprawnienie nie wyświetla osobnego okna zgody. |

Na Androidzie deklaracje znajdują się w `android/app/src/main/AndroidManifest.xml`; dostęp do obrazów obejmuje `READ_MEDIA_IMAGES` oraz starsze `READ_EXTERNAL_STORAGE` dla Androida 12L i wcześniejszych. Na iOS opisy zgód kamery, lokalizacji i biblioteki zdjęć znajdują się w `ios/PecuniaNonOlet/Info.plist`. Odmowa lub zablokowanie opcjonalnej lokalizacji nie wyłącza ręcznego wyboru waluty.

## Passkeys i Google Password Manager w developmentzie

Passkeys zapisane w Google Password Manager mogą nie działać z lokalną developerską wersją aplikacji. Android wymaga powiązania aplikacji z domeną przez plik [Digital Asset Links](https://developer.android.com/identity/credential-manager/prerequisites), zawierający zgodny identyfikator pakietu i fingerprint SHA-256 certyfikatu podpisującego. W tym projekcie development używa domeny `.local` i certyfikatu debugowego; takie lokalne powiązanie nie stanowi zweryfikowanej konfiguracji dostępnej dla Google Password Manager. 

Passkeys działają poprawnie z innymi aplikacjami, np. Samsung Pass.

## Strony aplikacji

- **Strona główna, logowanie i rejestracja** — wejście do aplikacji; logowanie obsługuje hasło, passkey i Google, a rejestracja weryfikuje Turnstile.
- **Pulpit użytkownika** — salda i ostatnie transakcje, rozpoczęcie przelewu oraz skróty do wymiany walut i funkcji QR.
- **Historia transakcji** — lista transakcji i dostęp do szczegółów.
- **Wymiana** — kursy walut NBP, wycena oraz potwierdzenie wymiany.
- **Kod QR** — wybór skanowania kodu lub utworzenia kodu do wpłaty.
- **Profil** — ustawienia konta, preferencje i opcje bezpieczeństwa; dostępne opcje zależą od roli.
- **Przegląd analityczny** — strona analityczna  z podsumowującymi metrykami aplikacji.
- **Użytkownicy** — strona analityczna z listą kont, filtrem według roli i informacjami o liczbie rachunków oraz transakcji.
- **Transakcje** — strona analityczna z listą operacji, filtrami rodzaju, statusu, użytkownika i daty oraz szczegółami kwot i kursu.
- **Zdarzenia audytu** — strona analityczna z listą zdarzeń i filtrami akcji, typu obiektu, aktora i daty.

Strony analityczne są dostępne wyłącznie dla roli `analyst`; każda ma własną zakładkę nawigacji. Rejestracja tworzy zwykłe konto `user`; rolę analityka nadaje się po stronie backendu.

## Struktura frontend

- `App.tsx` — wybór ekranu, nawigacja i dostępne zakładki.
- `src/controllers/` — sterowanie przepływem aplikacji i uwierzytelnianiem.
- `src/auth/` — obsługa sesji, tokenów i metod logowania.
- `src/context/` — preferencje aplikacji.
- `src/views/screens/` — ekrany użytkownika i analityka.
- `src/views/components/` — współdzielone komponenty widoku.
- `src/types/` — typy TypeScript.
- `android/`, `ios/` — natywne projekty platform.

## Testy i lint

Z katalogu głównego:

```sh
npm test -- --runInBand
npm run lint
```
