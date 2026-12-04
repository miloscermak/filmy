# Kde to dávají?

Webová aplikace, která zjišťuje, kde se dá v Česku dívat na konkrétní film nebo seriál — na kterých streamovacích platformách (předplatné, zdarma, půjčení, koupě), případně jestli film běží v kinech.

## Jak to funguje

- **public/** — HTML, CSS a vanilla JavaScript. Hledání vrací filmy i seriály. Detail ukazuje dostupnost v Česku a u seriálu také roky vysílání, sezóny, status, síť a případně datum dalšího dílu.
- **netlify/functions/tmdb.mjs** — Netlify Function na adrese `/api/tmdb`. Proxy přidává klíč, povoluje jen vybrané cesty a parametry a ukládá úspěšné odpovědi na hodinu do cache.
- **zadani-rozsireni-serialy.md** — původní zadání seriálového rozšíření (obě fáze jsou hotové).
- **netlify.toml** — Netlify publikuje pouze `public/`. Funkce načítá z `netlify/functions`.

## Zdroje dat

- **TMDB** (themoviedb.org) — vyhledávání filmů a seriálů, detaily, plakáty.
- Dostupnost na platformách pochází od **JustWatch** (přes TMDB endpoint `/watch/providers`), v patičce musí zůstat atribuce TMDB i JustWatch.
- Odhad pro kina vychází z českých dat v `/release_dates`. Detail odkazuje také na Kinobox.

## Nasazení

- Aplikace běží na [najdifilm.netlify.app](https://najdifilm.netlify.app/) a nasazuje se z GitHubu.
- Vyžaduje env proměnnou **`TMDB_API_KEY`** (Netlify → Site configuration → Environment variables). Funguje v3 klíč i v4 Read Access Token (token se pozná podle prefixu `eyJ` a posílá se jako Bearer).
- Bez klíče funkce vrací 500, frontend to uživateli srozumitelně oznámí.
- Pro místní spuštění nastavte `TMDB_API_KEY` v prostředí nebo v souboru `.env` a spusťte `netlify dev` z kořene projektu.

## Dosavadní vývoj

Původní etapy vývoje

1. **Základ — filmy.** První verze: vyhledávání filmů přes TMDB `/search/movie`, výběr z kandidátů, detail s dostupností v ČR (streaming + odhad kin z kinopremiéry). Netlify proxy skrývá API klíč. Design „ticket" (jízdenka) s perforovaným dělítkem.
2. **Git + nasazení.** Založen git repozitář, vytvořeno CLAUDE.md a `.gitignore`, kód nahrán na GitHub ([miloscermak/filmy](https://github.com/miloscermak/filmy)) a napojen na Netlify (auto-deploy z `main`). Klíč `TMDB_API_KEY` je v Netlify env proměnných.
3. **Seriály (fáze 1).** Přechod z `/search/movie` na `/search/multi` — hledá filmy i seriály najednou, osoby se filtrují. Každý kandidát má štítek Film/Seriál. Detail seriálu: roky vysílání (u běžících „–dosud"), počet sezón se správným českým skloňováním, přeložený status, vysílací síť, žánry a blok „Nový díl už brzy" podle `next_episode_to_air`. Renderování dostupnosti vytaženo do sdílené funkce `providersHtml()` (počítá s fází 2).
4. **Odkazy pro ruční ověření.** Detail nabízí český přehled dostupnosti na TMDB a hledání na JustWatch i v případě, že TMDB žádné služby nevrátí.
5. **Seriály (fáze 2) — dostupnost po sezónách.** U seriálů s více řadami se po kliknutí načte `/tv/{id}/season/{n}/watch/providers`, nejvýše pět dotazů naráz. Výsledek se zobrazuje po platformách a typech nabídky. Pokud některé dotazy selžou, zobrazí se načtené sezóny a tlačítko zopakuje jen neúspěšné dotazy.

## Známá omezení

- **Pokrytí služeb.** Nabídka závisí na datech TMDB a JustWatch. Dne 4. prosince 2026 česká odpověď API obsahovala Oneplay u Vln, u seriálu Metoda Markovič: Hojer i u jeho první řady. Aplikace jej zobrazuje ve stejné skupině jako ostatní služby s předplatným.
- **Kina jsou jen odhad.** Upozornění se zobrazuje od 30 dní před českou kinopremiérou do 90 dní po ní. Skutečný program kin aplikace nemá k dispozici.

## Co dál

- **Ladění** (probíhá) — cílené vychytávání drobností v UI a chování.
- Případné vylepšení sezónního pohledu (např. filtr jen na předplatné) podle toho, jak se osvědčí v provozu.

## Zásady

- Čisté HTML, CSS a JavaScript, bez frameworku a buildu frontendu.
- API klíč nikdy nepatří do frontendu ani do gitu — jen do Netlify env proměnných.
- Texty v UI jsou česky, kód a názvy proměnných anglicky, komentáře česky.
