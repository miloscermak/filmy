# Kde to dávají?

Webová aplikace, která zjišťuje, kde se dá v Česku dívat na konkrétní film nebo seriál — na kterých streamovacích platformách (předplatné, zdarma, půjčení, koupě), případně jestli film běží v kinech.

## Jak to funguje

- **index.html** — celá aplikace v jednom souboru (HTML + CSS + vanilla JS, bez frameworků). Uživatel zadá název, vybere správný titul z výsledků (multi-search vrací filmy i seriály, každý kandidát má štítek Film/Seriál) a uvidí dostupnost v ČR. Detail seriálu ukazuje roky vysílání, sezóny, status, síť a případně datum dalšího dílu.
- **netlify/functions/tmdb.mjs** — Netlify Function na adrese `/api/tmdb`. Proxy na TMDB API, aby API klíč nebyl vidět v prohlížeči. Povoluje jen konkrétní cesty (search, detail filmu/seriálu, watch/providers, release_dates). Odpovědi cachuje na hodinu.
- **zadani-rozsireni-serialy.md** — původní zadání seriálového rozšíření (obě fáze jsou hotové).
- **netlify.toml** — konfigurace Netlify (publish `.`, functions v `netlify/functions`).

## Zdroje dat

- **TMDB** (themoviedb.org) — vyhledávání filmů, detaily, plakáty.
- Dostupnost na platformách pochází od **JustWatch** (přes TMDB endpoint `/watch/providers`), v patičce musí zůstat atribuce TMDB i JustWatch.
- Kina se odhadují z české kinopremiéry (endpoint `/release_dates`, ±30/90 dní) a odkazuje se na Kinobox.

## Nasazení

- Hostováno na **Netlify**, deploy automaticky z GitHubu.
- Vyžaduje env proměnnou **`TMDB_API_KEY`** (Netlify → Site configuration → Environment variables). Funguje v3 klíč i v4 Read Access Token (token se pozná podle prefixu `eyJ` a posílá se jako Bearer).
- Bez klíče funkce vrací 500, frontend to uživateli srozumitelně oznámí.

## Dosavadní vývoj

Časová osa (stav k srpnu 2026):

1. **Základ — filmy.** První verze: vyhledávání filmů přes TMDB `/search/movie`, výběr z kandidátů, detail s dostupností v ČR (streaming + odhad kin z kinopremiéry). Netlify proxy skrývá API klíč. Design „ticket" (jízdenka) s perforovaným dělítkem.
2. **Git + nasazení.** Založen git repozitář, vytvořeno CLAUDE.md a `.gitignore`, kód nahrán na GitHub ([miloscermak/filmy](https://github.com/miloscermak/filmy)) a napojen na Netlify (auto-deploy z `main`). Klíč `TMDB_API_KEY` je v Netlify env proměnných.
3. **Seriály (fáze 1).** Přechod z `/search/movie` na `/search/multi` — hledá filmy i seriály najednou, osoby se filtrují. Každý kandidát má štítek Film/Seriál. Detail seriálu: roky vysílání (u běžících „–dosud"), počet sezón se správným českým skloňováním, přeložený status, vysílací síť, žánry a blok „Nový díl už brzy" podle `next_episode_to_air`. Renderování dostupnosti vytaženo do sdílené funkce `providersHtml()` (počítá s fází 2).
4. **Poctivá poznámka o datech.** U dostupnosti (film i seriál) je nenápadná poznámka, že JustWatch nepodchytí všechny české služby — jmenovitě **Oneplay** (dřív Voyo). Když se nic nenajde, appka vždy nabídne odkaz „Hledat na JustWatch" (cesta `/cz/vyhledání?q=`, s diakritikou — proto percent-encoded).
5. **Seriály (fáze 2) — dostupnost po sezónách.** V detailu seriálu (pokud má víc než jednu sezónu a nějakou dostupnost) je tlačítko „Zobrazit dostupnost po sezónách". Po kliknutí se načte `/tv/{id}/season/{n}/watch/providers` pro každou sezónu a výsledek se zobrazí **po platformách**, ne jako tabulka — u každé služby rozsah sezón („Netflix — sezóny 1–3", „všechny sezóny"). Kompaktní i na mobilu. Načítá se až na kliknutí, aby seriál s 20 sezónami neposílal 20 dotazů pokaždé; výpadek jedné sezóny nepoloží zbytek.

## Známá omezení

- **Oneplay chybí v datech.** JustWatch má Oneplay podchycený (vlastní stránka poskytovatele, ~330 titulů), ale **neposílá ho do datového exportu, který od něj dostává TMDB** — a přes TMDB appka data čte. Tituly dostupné jen na Oneplay se proto nezobrazí. Není to chyba našeho kódu ani TMDB; oprava je na straně JustWatch (precedens: řecký provider Cinobo se po nahlášení JustWatchi objevil do pár dní). Zmírněno poznámkou + fallback odkazem (bod 4 výše).
- **Kina jsou jen odhad.** Odvozují se z české kinopremiéry (±30/90 dní), ne z reálného programu kin.

## Co dál

- **Ladění** (probíhá) — cílené vychytávání drobností v UI a chování.
- Případné vylepšení sezónního pohledu (např. filtr jen na předplatné) podle toho, jak se osvědčí v provozu.

## Zásady

- Žádné frameworky ani build krok — čisté HTML/CSS/JS, vše zůstává v jednom `index.html`.
- API klíč nikdy nepatří do frontendu ani do gitu — jen do Netlify env proměnných.
- Texty v UI jsou česky, kód a názvy proměnných anglicky, komentáře česky.
