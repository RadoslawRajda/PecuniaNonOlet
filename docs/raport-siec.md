# Raport: komunikacja sieciowa - Pecunia non olet

## 1.1 Mapa połączeń

Poniższa tabela obejmuje połączenia wykonywane bezpośrednio przez aplikację i backend oraz połączenia otwierane przez WebView. Adresy API są konfigurowane przez `.env`; wartości publiczne, takie jak site key CAPTCHA i client ID Google, nie są sekretami.

| Połączenie | Domena | Co wysyłamy | Protokół | Uwierzytelnienie | Problem | Decyzja i źródło |
|---|---|---|---|---|---|---|
| API aplikacji | `pecunianonolet.local:8000` | Dane formularzy, tokeny w body lub nagłówku, dane finansowe | HTTPS | `Authorization: Bearer <access_token>` dla endpointów chronionych | Lokalny certyfikat CA wymaga instalacji i zaufania na telefonie | Pozostawić HTTPS; `API_URL` w `.env`, `src/auth/session.ts:184-210`, `backend/launcher.py:355-361` |
| Rejestracja | API aplikacji | E-mail, hasło, token Turnstile | HTTPS, JSON | Brak sesji przed rejestracją | Token CAPTCHA mógłby być wysłany bez weryfikacji serwerowej | Backend zawsze wywołuje Siteverify przed INSERT-em: `backend/app/routes/auth.py:45-69` |
| Logowanie | API aplikacji | E-mail i hasło | HTTPS, JSON | Po sukcesie lokalna sesja access/refresh | Hasło nie może pojawić się w URL ani logach | `src/controllers/useAppController.ts:257-300`, `backend/app/routes/auth.py:85-145` |
| Google OIDC | Google OAuth / Google API | Żądanie OAuth, code/ID token; backend pobiera certyfikaty Google | HTTPS | OIDC, PKCE, podpis ID tokenu, nonce | Błędne `aud`, `iss` lub ponowne użycie tokenu | Stały issuer/certs URL, walidacja claims: `backend/app/routes/google_auth.py`, `backend/app/adapters/google_oidc.py` |
| CAPTCHA | `challenges.cloudflare.com` | Publiczny site key, dane wyzwania, token wynikowy | HTTPS w WebView i Siteverify | Backendowy sekret Turnstile przy Siteverify | WebView wymaga dostępu do subdomen Cloudflare | `src/views/components/TurnstileCaptcha.tsx:54-105`, `backend/app/adapters/turnstile.py:19-66` |
| Kursy NBP | `api.nbp.pl` | Żądanie tabeli A | HTTPS | Brak; publiczne API | Dostawca zewnętrzny może być niedostępny | Stały URL, timeout 5 s i brak redirectów: `backend/app/adapters/nbp_rates.py:13-70` |
| Strona źródłowa kursów | `nbp.pl`, `www.nbp.pl` | Brak danych logowania; nawigacja strony | HTTPS w WebView | Brak | WebView nie powinien przejść na obcą domenę | Allowlista hostów: `src/views/screens/ExchangeRatesScreen.tsx:296-315` |
| Passkeys | RP ID `pecunianonolet.local`, systemowy menedżer poświadczeń | Challenge, assertion/attestation, credential ID | HTTPS / WebAuthn | Podpis kluczem prywatnym urządzenia | Błędny RP ID/origin lub brak Associated Domains | Backend sprawdza challenge, origin i RP ID: `backend/app/routes/passkeys.py`, `backend/app/services/passkey_*` |
| mDNS | `pecunianonolet.local` | Ogłoszenie usługi i portu, bez danych użytkownika | mDNS/LAN | Brak | mDNS nie szyfruje danych aplikacji | mDNS służy wyłącznie do odnalezienia API; właściwy ruch idzie po HTTPS: `backend/launcher.py:20-25,305-323` |
| Instalacja lokalnego CA | `http://<LAN_IP>:8001` | Tylko pobranie publicznego certyfikatu CA i instrukcji | HTTP, ograniczone do bootstrapu | Brak | HTTP nie może służyć do logowania ani operacji finansowych | Port 8001 wystawia wyłącznie stronę instalacji i `/local-root-ca.cer`; API działa na HTTPS: `backend/README.md:32-39` |

## 1.2 Scenariusze

| Scenariusz | Co powinno się stać | Co dzieje się w projekcie | Jak sprawdziliśmy / dowód |
|---|---|---|---|
| Publiczne Wi-Fi z podsłuchem | Dane logowania i tokeny nie powinny być czytelne | API używa HTTPS; bez zaufanego CA połączenie powinno zostać odrzucone | Konfiguracja `API_URL`, launcher TLS i lokalny CA; testy `backend/tests/test_local_tls.py` |
| Proxy z własnym certyfikatem CA | Ruch powinien przejść tylko po ręcznym zaufaniu właściwemu CA | Telefon musi jawnie zainstalować i zaufać lokalnemu CA; aplikacja nie wyłącza weryfikacji TLS | `backend/README.md:34-39`, konfiguracje Android/iOS |
| Certyfikat dodany przez użytkownika | Zaufanie powinno być ograniczone do świadomej konfiguracji testowej | Lokalny build korzysta z lokalnego CA dla domeny `.local`; nie jest to profil publicznego wdrożenia | `backend/app/local_tls.py`, `backend/README.md:39` |
| Zapytanie przez HTTP do API | Nie powinno obsługiwać danych wrażliwych | Port HTTP 8001 służy tylko do pobrania CA i instrukcji; właściwe endpointy są na HTTPS 8000 | `backend/launcher.py:355-361`, `backend/README.md:32` |
| Serwer wymienia certyfikat | Aplikacja powinna odrzucić niepasujący certyfikat | Certyfikat jest wystawiany przez lokalny CA i zawiera SAN dla domeny mDNS oraz adresu LAN; użytkownik porównuje fingerprint CA | `backend/launcher.py`, instrukcja w `backend/README.md:34-39` |
| Token lub dane w adresie URL | Tokenów, haseł i kodów nie wolno umieszczać w URL | Token Bearer jest w nagłówku, dane formularzy w body JSON; refresh token jest w body `/api/refresh` | `src/auth/session.ts:184-210`, `src/controllers/useAppController.ts:258-264,339-348` |
| Przekierowanie API na obcą domenę | Połączenie nie powinno ślepo podążać za redirectem | NBP i Google używają stałych klientów/adresów; klient NBP ma `follow_redirects=False`, WebView ma allowlistę | `backend/app/adapters/nbp_rates.py:34-38`, `backend/app/adapters/google_oidc.py:38-55` |
| Ruch z SDK i WebView | Biblioteka nie powinna wysyłać tokenów aplikacji do obcej domeny | WebView CAPTCHA ma CSP i allowlistę domen Cloudflare; WebView NBP dopuszcza tylko `nbp.pl` i `www.nbp.pl` | `src/views/components/TurnstileCaptcha.tsx:55-95`, `src/views/screens/ExchangeRatesScreen.tsx:296-315` |
| Publiczny site key CAPTCHA w paczce | Site key może być publiczny, ale sekret nie | Frontend ma tylko `TURNSTILE_SITE_KEY`; `TURNSTILE_SECRET_KEY` jest używany wyłącznie przez backend | `.env.example`, `backend/app/adapters/turnstile.py:27-45` |
| Błąd usługi zewnętrznej | Aplikacja nie powinna przejść w stan „zweryfikowany” | Awaria Cloudflare lub brak sekretu kończy się błędem 503; token nie jest akceptowany lokalnie | `backend/app/adapters/turnstile.py:26-53` |

## 1.3 Konfiguracja sieci

| Ustawienie | U nas teraz (plik:linia) | Docelowo | Uzasadnienie i źródło |
|---|---|---|---|
| Adres API | `API_URL=https://pecunianonolet.local:8000` (`.env.example:1`) | HTTPS z poprawnym certyfikatem | Hasła, tokeny i dane finansowe nie mogą iść po HTTP |
| Ruch bez szyfrowania | Tylko bootstrap CA na porcie 8001; API i integracje używają HTTPS | Brak HTTP dla danych aplikacji | `backend/launcher.py`, `backend/README.md:32-39` |
| Zaufane urzędy certyfikacji | Lokalny CA dla środowiska demonstracyjnego | Publicznie zaufany certyfikat w produkcji | `.local` nie otrzyma zwykłego certyfikatu publicznego |
| Certyfikaty dodane przez użytkownika | Wymagane świadome zainstalowanie lokalnego CA na telefonie | Tylko kontrolowane środowisko testowe | Rozwiązanie jest przeznaczone do LAN/MVP, nie do publicznego wdrożenia |
| Pinning | Brak klasycznego pinningu certyfikatu | Zaufanie systemowe + poprawna walidacja TLS dla MVP; pinning dopiero z planem rotacji | Pinning bez zapasowego pinu może odciąć wszystkich klientów po wymianie certyfikatu |
| Zapasowy pin i plan wymiany | Nie dotyczy obecnego lokalnego CA | Wymagany przed publicznym pinningiem | Wymiana certyfikatu nie może wymagać natychmiastowej aktualizacji aplikacji |
| Redirecty HTTP klientów | NBP ma `follow_redirects=False`; Google certyfikaty pobierane ze stałego URL; WebView ma allowlisty | Zachować | Redirect może skierować dane do nieoczekiwanej domeny |
| Cookies i storage WebView | Włączone dla Turnstile; WebView NBP ma DOM storage | Zachować i ograniczać domeny | Turnstile korzysta z mechanizmów przeglądarkowych; allowlista ogranicza nawigację |
| Logowanie ruchu | Aplikacja nie loguje body, haseł ani tokenów; backendowe security events nie zapisują sekretów | Nie logować Authorization, body i query z danymi wrażliwymi | `backend/app/security_events.py`, `backend/README.md:206` |
| Cache odpowiedzi API | Backend dodaje `Cache-Control: no-store` dla API | Zachować | Tokeny i dane finansowe nie powinny trafić do cache |
| mDNS | `_pecunianonolet._tcp.local.`, właściwość `scheme=https` | Używać tylko do discovery | mDNS nie jest mechanizmem poufności ani uwierzytelnienia |

## 1.4 Decyzje

1. **API działa po HTTPS.** Aplikacja mobilna używa `API_URL=https://pecunianonolet.local:8000`, a launcher tworzy lokalny certyfikat dla domeny mDNS i adresu LAN. HTTP na porcie 8001 służy wyłącznie do pierwszej instalacji publicznego pliku CA.

2. **Token sesji jest wysyłany w nagłówku, nie w adresie.** `authenticatedFetch` ustawia `Authorization: Bearer <access_token>`. Refresh token trafia do body żądania `/api/refresh`. Dzięki temu sekrety nie pojawiają się w URL, historii nawigacji ani typowych logach proxy.

3. **Zewnętrzne integracje mają stałe adresy i krótkie timeouty.** NBP używa stałego endpointu HTTPS bez automatycznych przekierowań. Google certyfikaty są pobierane wyłącznie z ustalonego adresu. Cloudflare token jest weryfikowany przez backend, a nie tylko przez UI.

4. **WebView ma ograniczoną nawigację.** WebView NBP dopuszcza wyłącznie `nbp.pl` i `www.nbp.pl`. WebView Turnstile dopuszcza `challenges.cloudflare.com`, jego subdomeny oraz `about:blank/about:srcdoc`, ponieważ są wymagane przez widget.

5. **mDNS nie jest zaufaniem.** Nazwa `pecunianonolet.local` pomaga znaleźć usługę w sieci LAN, ale nie daje żadnych uprawnień. Poufność i integralność zapewnia dopiero TLS, a uprawnienia - backendowa sesja i autoryzacja.

6. **Środowisko testowe jest jawnie odseparowane od produkcji.** Lokalny CA, domena `.local`, testowe klucze Turnstile i konfiguracja mDNS są przeznaczone do demonstracji na zaufanej sieci. Produkcja wymaga publicznej domeny, publicznie zaufanego TLS, zarządzania sekretami i centralnego monitorowania.

7. **Zakres weryfikacji.** Kod i testy potwierdzają konfigurację transportu, allowlisty WebView, brak tokenów w URL oraz serwerową weryfikację CAPTCHA. Nie wykonano w tym dokumencie pełnego testu release na każdym modelu telefonu ani pomiaru ruchu wszystkich bibliotek w zewnętrznym proxy; taki test należy wykonać przed oddaniem buildu mobilnego.

