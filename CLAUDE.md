# Kde to dávají?

Webová aplikace, která zjišťuje, kde se dá v Česku dívat na konkrétní film nebo seriál — na kterých streamovacích platformách (předplatné, zdarma, půjčení, koupě), případně jestli film běží v kinech.

Návod ke spuštění je v [README.md](README.md).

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

## Audit 4. prosince 2026

### Co se opravilo

- **Hledání a detail.** Při souběžných dotazech rozhoduje poslední hledání nebo výběr titulu. Pokud selže dostupnost nebo údaje o kinopremiéře, detail se zobrazí s hláškou o výpadku. Filmy i seriály používají společný detail. Text z API se bezpečně vykresluje jako text a cesty k obrázkům se ověřují.
- **Sezóny.** Rozpis je dostupný i u seriálu bez nabídky v souhrnu TMDB. Načítá nejvýš pět řad současně. Při výpadku zůstanou načtené výsledky vidět a tlačítko zopakuje jen chybějící dotazy. Nové hledání nebo návrat na výsledky rozpracované dotazy zruší.
- **Kina a odkazy.** Budoucí kinopremiéra má vlastní hlášku. V odhadovaném období má běžná distribuce přednost před omezenou. Detail odkazuje na český přehled TMDB a nabízí hledání na JustWatch a ČSFD. U filmů navíc odkazuje na Kinobox.
- **Přístupnost a údržba.** Hledání používá formulář s pojmenovaným polem. Stav se oznamuje čtečce obrazovky. Po otevření detailu se fokus přesune na nadpis, po návratu na vybraný výsledek. Frontend má lepší kontrast, respektuje omezení pohybu a používá samostatné soubory pro HTML, CSS a JavaScript. Patička obsahuje oficiální logo TMDB a uvádí zdroj údajů o dostupnosti JustWatch.
- **Proxy a nasazení.** `/api/tmdb` přijímá `GET`, předává povolené parametry a čeká na TMDB nejvýš osm sekund. Úspěšné odpovědi ukládá na hodinu, chyby mají `no-store`. Nasazení používá `public/` jako kořen webu. Netlify v době auditu ještě obsluhovalo `CLAUDE.md` a zdroj proxy přes veřejné URL, protože předchozí konfigurace publikovala kořen repozitáře.

### Co se ověřilo

- **Oneplay už funguje.** Produkční `/api/tmdb` v české nabídce vrátil Oneplay u Vln, u Metody Markovič: Hojer a u její první řady. Oneplay se zobrazuje mezi službami s předplatným. Zastaralé varování o chybějící službě je z kódu pryč. [Vlny v API](https://najdifilm.netlify.app/api/tmdb?path=%2Fmovie%2F1251621%2Fwatch%2Fproviders) · [První řada Hojera v API](https://najdifilm.netlify.app/api/tmdb?path=%2Ftv%2F244510%2Fseason%2F1%2Fwatch%2Fproviders)
- **Chrome s testovacími daty.** Prošly souběžné dotazy, detail filmu i seriálu, chybějící a částečná dostupnost, opakované načtení řady, fokus a zobrazení při šířce 320 px.
- **Proxy s testovacími daty.** Prošla kontrola metod, cest, předávaných parametrů, autentizace v3 i v4, cache, výpadků a časového limitu. `netlify build --offline` funkci úspěšně sestavil. Netlify Dev obsloužil frontend a `/api/tmdb`, pro dokumentaci a zdroj proxy vrátil 404. Nepovolená cesta v API vrátila 400 a chybějící klíč 500.

### K revizi

- **Program kin.** Aplikace upozorňuje na českou kinopremiéru od 30 dní před termínem do 90 dní po něm. Pro skutečný program kin by potřebovala další zdroj. Kinobox při automatické kontrole vracel HTTP 403 na vyhledávání i na existujícím detailu, takže odkaz na hledání zůstává neověřený.
- **Rozsah výsledků.** Hledání ukazuje nejvýš deset titulů z první stránky TMDB. Zvážit další výsledky a rozpis dostupnosti pro seriály s jednou řadou. Rozpis teď vynechává speciály vedené v TMDB jako sezóna 0.
- **Provoz proxy.** Veřejná funkce má časový limit na jeden dotaz. Limit počtu dotazů na návštěvníka zatím chybí.

## Zásady

- Čisté HTML, CSS a JavaScript, bez frameworku a buildu frontendu.
- Klíč patří do proměnných prostředí Netlify nebo do místního `.env`, který Git ignoruje.
- Texty v UI jsou česky, kód a názvy proměnných anglicky, komentáře česky.
