# Raport: backend i API - Pecunia non olet

## 1.1 Mapa endpointów

Identyfikator użytkownika jest pobierany z aktywnej sesji i tokenu Bearer. Nie jest przyjmowany jako parametr, który mógłby wskazać innego użytkownika. Endpointy odczytujące dane finansowe i profilowe filtrują dane po `user.id`, a endpointy analityczne mają osobną kontrolę roli `analyst`.

| Endpoint | Metoda | Kto może wywołać | Czyje dane / działanie | Skąd ID użytkownika | Problem | Decyzja i źródło |
|---|---|---|---|---|---|---|
| `/api/register` | POST | Każdy, z limitem i CAPTCHA | Tworzy własne konto `user` i rachunki startowe | E-mail z body tylko do rejestracji; ID nadaje baza | Automatyczna rejestracja i nadużycia | Turnstile, rate limit i walidacja: `backend/app/routes/auth.py:41-82` |
| `/api/login` | POST | Każdy, z limitem | Uwierzytelnia podany e-mail i wydaje lokalną sesję | E-mail służy do wyszukania konta; sesja jest wiązana z rekordem użytkownika | Brute force | Argon2, dummy hash i limity: `backend/app/routes/auth.py:85-130` |
| `/api/refresh` | POST | Posiadacz ważnego refresh tokenu | Rotuje własną rodzinę sesji | Z refresh tokenu po hashu w bazie | Replay starego tokenu | Rotacja i unieważnienie rodziny: `backend/app/routes/auth.py:137-170`, `backend/app/sessions.py` |
| `/api/me` | GET | Zalogowany użytkownik | Własny profil i rola | Z `current_session` | Nie ufać roli zapisanej lokalnie | Bearer + rekord sesji: `backend/app/authorization.py`, `backend/app/routes/auth.py:282-284` |
| `/api/accounts` | GET | Zalogowany `user` | Własne rachunki i salda | `user.id` z sesji | BOLA przy podmianie ID | Serwer filtruje po użytkowniku: `backend/app/routes/finance.py:98-121` |
| `/api/transactions` | GET | Zalogowany `user` | Własna historia transakcji | `user.id` z sesji | Nadmiar danych w historii | Zapytanie jest ograniczone do właściciela: `backend/app/routes/finance.py:124-145` |
| `/api/transactions/{transaction_id}` | GET | Zalogowany `user` | Własna transakcja | `user.id` z sesji + ID obiektu | BOLA po podmianie ID | Odczyt wymaga właściciela: `backend/app/routes/finance.py:148-161` |
| `/api/transfers` | POST | Zalogowany `user` | Przelew z własnego rachunku do odbiorcy | Źródłowy rachunek jest sprawdzany względem `user.id` | Podmiana rachunku lub wielokrotne wykonanie | Walidacja właściciela, transakcja i idempotencja: `backend/app/routes/transfers.py`, `backend/app/services/transfers.py` |
| `/api/exchange-rates` | GET | Zalogowany `user` | Aktualna tabela kursów | Sesja | Niedostępny dostawca NBP | Stały adapter NBP i limit świeżości: `backend/app/routes/exchange.py:131-143` |
| `/api/exchange/quote` | POST | Zalogowany `user` | Wycena własnych rachunków | Kontrola obu rachunków po `user.id` | Podmiana rachunku lub kursu | Backend pobiera kurs i zapisuje dokładne dane: `backend/app/routes/exchange.py:145-168` |
| `/api/exchange/execute` | POST | Zalogowany `user` | Realizuje własną wycenę | Sesja + właściciel wyceny | Replay i podwójne księgowanie | Jednorazowe użycie wyceny i `Idempotency-Key`: `backend/app/routes/exchange.py:171-194`, `backend/app/services/exchanges.py` |
| `/api/profile/photo` | PUT/GET/DELETE | Zalogowany `user` | Własne zdjęcie profilowe | `user.id` z sesji | Dostęp do zdjęcia innego konta | Ograniczenie właściciela i walidacja obrazu: `backend/app/routes/profile_photos.py` |
| `/api/profile/photo/recipient` | GET | Zalogowany `user` | Zdjęcie dozwolonego kontrahenta przelewu | ID odbiorcy wynika z autoryzowanego kontekstu | Próba pobrania dowolnego zdjęcia | Sprawdzenie relacji odbiorcy: `backend/app/routes/profile_photos.py:194-218` |
| `/api/sessions` | GET | Zalogowany użytkownik | Własne sesje | `session.user.id` | Ujawnienie cudzych sesji | Filtr po użytkowniku: `backend/app/routes/sessions.py:29-55` |
| `/api/sessions/{session_id}` | DELETE | Zalogowany użytkownik | Usuwa własną wskazaną sesję | ID sesji + właściciel w bazie | Wylogowanie innego użytkownika | Kontrola własności: `backend/app/routes/sessions.py:57-83` |
| `/api/sessions/revoke-others` | POST | Zalogowany użytkownik | Unieważnia inne własne sesje | Bieżąca sesja | Brak kontroli zakresu unieważnienia | Operacja ograniczona do `user.id`: `backend/app/routes/sessions.py:86-105` |
| `/api/mfa/*` | GET/POST | Zalogowany użytkownik | Włącza, potwierdza i wyłącza własne TOTP | Sesja i `user.id` | Obejście drugiego składnika | Świeża sesja, kod, lockout i atomowa transakcja: `backend/app/routes/mfa.py` |
| `/api/auth/google/*` | POST/GET | Logowanie publiczne lub zalogowany użytkownik zależnie od ścieżki | Logowanie albo jawne połączenie własnego Google | Nonce związany z sesją/użytkownikiem | Podmiana issuer, audience lub e-maila | OIDC, nonce, issuer/subject i świeżość: `backend/app/routes/google_auth.py` |
| `/api/passkeys` | GET/POST/DELETE | Zalogowany użytkownik lub publiczne options/authentication | Własne passkeys i własna sesja | Challenge i sesja | Replay lub credential innego użytkownika | WebAuthn challenge, RP ID, origin, UV i właściciel: `backend/app/routes/passkeys.py` |
| `/api/analytics/overview` | GET | Tylko `analyst` | Statystyki systemowe | Rola z bazy, nie z UI | Eskalacja user → analyst | `Depends(require_roles("analyst"))`: `backend/app/routes/analytics.py:18,94-128` |
| `/api/analytics/users` | GET | Tylko `analyst` | Stronicowana lista użytkowników | Rola z aktywnej sesji | Ujawnienie danych zwykłemu userowi | Kontrola roli i limity parametrów: `backend/app/routes/analytics.py:131-174` |
| `/api/analytics/transactions` | GET | Tylko `analyst` | Stronicowana analiza transakcji | Rola z aktywnej sesji | Dostęp usera do danych finansowych innych kont | Backendowa kontrola roli: `backend/app/routes/analytics.py:176-232` |
| `/api/analytics/audit-events` | GET | Tylko `analyst` | Odczyt zdarzeń audytowych | Rola z aktywnej sesji | Wyciek szczegółów audytu | Endpoint read-only, kontrola roli: `backend/app/routes/analytics.py:234-296` |

Endpointy diagnostyczne (`/health`, strona lokalna, plik CA i dokumenty powiązania aplikacji) nie zwracają danych użytkowników. W profilu produkcyjnym publiczna dokumentacja i pliki lokalne są wyłączane albo ograniczane przez konfigurację.

## 1.2 Macierz autoryzacji

Testy wykonuje się na dwóch kontach: A i B. Oczekiwany kod dla cudzych obiektów to `404` albo `403` zależnie od kontraktu endpointu; nie powinny zostać zwrócone dane konta B.

| Scenariusz | Oczekiwany wynik | Implementacja / dowód |
|---|---|---|
| Bez tokenu → `/api/accounts` | `401` | `current_session` wymaga `HTTPBearer`: `backend/app/authorization.py:37-64` |
| Token zmieniony → dowolny chroniony endpoint | `401` | Token jest porównywany przez hash z aktywną sesją |
| Token A → `/api/accounts` | `200`, tylko rachunki A | `finance.py` filtruje po `user.id` |
| Token A → transakcja B po podmianie `transaction_id` | `404`, bez danych B | Zapytanie łączy ID obiektu z właścicielem |
| Token A → przelew z rachunku B | `403`/`404`, brak księgowania | `transfers.py` sprawdza właściciela rachunku w transakcji |
| Token A → zdjęcie B | `404`/`403` | `profile_photos.py` nie udostępnia dowolnego pliku |
| Token A → sesja B przez `/api/sessions/{id}` | `404`/`403` | Usuwana jest tylko sesja należąca do bieżącego użytkownika |
| Token user → `/api/analytics/users` | `403` | `require_roles("analyst")` |
| Token analyst → `/api/analytics/users` | `200`, dane zgodne z zakresem analityki | Router analityczny jest read-only |
| Token user + body `{ "role": "analyst" }` | Pole odrzucone albo zignorowane; rola się nie zmienia | Rola wynika z tabeli `user_roles`, nie z body ani UI |
| Token A + ponowiony przelew/wycena | Brak podwójnego księgowania | Idempotencja i zużycie wyceny w `services/transfers.py` i `services/exchanges.py` |
| Pięć błędnych kodów MFA | Blokada i `Retry-After` | `backend/app/services/mfa.py`, `backend/app/totp.py` |
| 100 logowań w krótkim czasie | Odpowiedzi ograniczone rate limitingiem | `backend/app/rate_limits.py`, routery auth/MFA/Google |
| Błędne dane wejściowe | `422`/`400` bez stack trace, SQL i sekretów | Schematy Pydantic oraz obsługa błędów w `backend/app/main.py` |
| Swagger / stare endpointy w produkcji | Dokumentacja publiczna wyłączona | `Settings(app_env="production")` i `backend/app/main.py` |
| Sekret w repozytorium lub paczce | Brak `MFA_ENCRYPTION_KEY`, sekretu Turnstile i tokenów sesji | Sekrety backendu są w `.env`; frontend zawiera tylko wartości publiczne |

