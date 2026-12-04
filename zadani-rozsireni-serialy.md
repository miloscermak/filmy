# Zadání: Rozšíření aplikace „Kde to dávají?" o seriály (TV shows)

Jde o původní zadání. Obě fáze jsou hotové, aktuální strukturu a chování popisuje [CLAUDE.md](CLAUDE.md).

## Kontext projektu

Aplikace „Kde to dávají?" je statická webová aplikace nasazená na Netlify, která zjišťuje dostupnost filmů v České republice. Uživatel zadá název, z nabídky podobných titulů vybere ten správný a aplikace zobrazí, na kterých platformách je titul v ČR dostupný (předplatné / zdarma / půjčení / koupě), případně upozorní, že film pravděpodobně běží v kinech.

### Stávající struktura projektu

```
/index.html                        — celá klientská aplikace (HTML + CSS + vanilla JS v jednom souboru)
/netlify.toml                      — konfigurace Netlify
/netlify/functions/tmdb.mjs        — serverová proxy funkce na TMDB API
```

### Stávající architektura

- Klient **nikdy nevolá TMDB přímo**. Volá vlastní endpoint `/api/tmdb?path=<cesta>&<další parametry>`.
- Proxy funkce `tmdb.mjs` ověří cestu proti whitelistu (regex `ALLOWED`), přidá klíč z env proměnné `TMDB_API_KEY` (umí v3 klíč jako query parametr i v4 token jako Bearer hlavičku — detekce podle prefixu `eyJ`) a přepošle dotaz na `https://api.themoviedb.org/3`.
- Odpovědi mají `Cache-Control: public, max-age=3600`.
- Klientská funkce `tmdb(path, params)` v index.html je jediné místo, odkud se dotazy posílají.
- Vyhledávání používá `language=cs-CZ`, obrázky se skládají z `https://image.tmdb.org/t/p/` + velikost + path.

**Tuto architekturu zachovej.** Nezaváděj build step, framework ani další závislosti — aplikace zůstává jeden HTML soubor + jedna funkce.

---

## Cíl úprav (fáze 1)

Aplikace má nově hledat **filmy i seriály najednou** a u seriálů zobrazit dostupnost v ČR plus seriálová specifika (status, vysílací síť, počet sezón).

### 1. Proxy funkce: rozšíření whitelistu

V `netlify/functions/tmdb.mjs` rozšiř regex `ALLOWED` tak, aby povoloval i:

- `/search/multi`
- `/tv/{id}` (číselné id)
- `/tv/{id}/watch/providers`

Výsledný regex tedy pokrývá: `configuration`, `search/movie`, `search/multi`, `movie/{id}`, `movie/{id}/watch/providers`, `movie/{id}/release_dates`, `tv/{id}`, `tv/{id}/watch/providers`. Ponech cestu `search/movie` v whitelistu kvůli zpětné kompatibilitě, i když ji klient přestane používat.

### 2. Vyhledávání: přechod na multi-search

V `index.html` změň vyhledávací dotaz z `/search/movie` na `/search/multi` (parametry `query`, `language=cs-CZ`, `include_adult=false`; parametr `region` u multi-search nefunguje, klidně ho vynech).

Zpracování výsledků:

- Ber jen položky s `media_type === "movie"` nebo `media_type === "tv"`. Položky `person` zahoď.
- Sjednoť si data do jednotného tvaru, protože TMDB má u filmů `title` / `original_title` / `release_date` a u seriálů `name` / `original_name` / `first_air_date`. Doporučený tvar: `{ id, mediaType, title, originalTitle, date, overview, posterPath }`.
- Zobrazuj max. 10 kandidátů.

### 3. Výběr kandidátů: rozlišení typu

Každá karta kandidáta nově dostane **štítek typu**: „Film" nebo „Seriál". Vizuálně: malý badge v metadatovém řádku (font IBM Plex Mono, jako stávající `.c-meta`), barevně odlišený — film modrý (`--cobalt`), seriál červený (`--tomato`), obojí jako text s tenkým rámečkem, ne plná výplň. Musí to fungovat na světlém podkladu karty.

Důvod, proč je to důležité: existují tituly, které jsou film i seriál současně (Fargo, M*A*S*H, Westworld). Uživatel musí na první pohled poznat, co vybírá.

### 4. Detail seriálu

Po kliknutí na seriálového kandidáta:

1. Načti paralelně (`Promise.all`):
   - `/tv/{id}?language=cs-CZ` — detail
   - `/tv/{id}/watch/providers` — dostupnost
2. Z detailu použij: `name`, `original_name`, `first_air_date`, `last_air_date`, `status`, `number_of_seasons`, `number_of_episodes`, `networks` (pole objektů s `name`), `genres`, `overview`, `poster_path`, `next_episode_to_air` (objekt s `air_date`, může být `null`).
3. **Nevolat** `/release_dates` a **nezobrazovat** kinoblok — ten je jen pro filmy.

Metadatový řádek seriálu (obdoba filmového „rok · minuty · žánry"):

```
2014–2020 · 5 sezón · ukončený · FX · Krimi, Drama
```

- Roky: `first_air_date`–`last_air_date` (jen roky). Pokud seriál stále běží (`status === "Returning Series"`), zobraz `2014–dosud`.
- Počet sezón: skloňuj správně česky — 1 sezóna, 2–4 sezóny, 5+ sezón.
- Status přelož: `Returning Series` → „vysílá se", `Ended` → „ukončený", `Canceled` → „zrušený", `In Production` → „připravuje se", `Planned` → „ohlášený", `Pilot` → „pilot". Neznámý status nezobrazuj.
- Sítě: názvy z `networks` oddělené čárkou (max. 2, ať se řádek nerozpadne).

**Blok „další díl":** pokud `next_episode_to_air` není null, zobraz upozornění ve stylu stávajícího `.cinema-note` (červený levý proužek): „**Nový díl už brzy.** Další epizoda vyjde 12. 3. 2026." Datum formátuj přes `toLocaleDateString("cs-CZ")`.

### 5. Dostupnost seriálu

Struktura odpovědi `/tv/{id}/watch/providers` je identická s filmovou (`results.CZ` se skupinami `flatrate`, `free`, `ads`, `rent`, `buy` a odkazem `link` na JustWatch). Použij stávající renderovací logiku — ideálně ji vytáhni do sdílené funkce, ať se kód neduplikuje.

Text pro případ, kdy není nic dostupné (seriálová varianta): „Podle dostupných dat seriál momentálně není v Česku na žádné streamovací platformě. Může běžet v televizi, být k dostání na DVD, nebo se na streaming teprve chystá."

Externí odkazy pod dostupností: JustWatch (z `link`), ČSFD (`https://www.csfd.cz/hledat/?q=`), u seriálů **bez** odkazu na Kinobox.

### 6. Drobné úpravy textů

- Placeholder vyhledávání změň na: „Např. Vlny, Fargo, Bref…"
- Lede v hlavičce: doplň „…nebo seriálu" — „Zadejte název filmu nebo seriálu, vyberte ten správný a zjistěte, na kterých streamovacích platformách (nebo v kinech) ho v Česku uvidíte."
- Status line po hledání: „Nalezeno titulů: N. Vyberte ten správný."

### 7. Co neměnit

- Design (barvy, fonty, „ticket" karta s perforovaným dělítkem) zůstává.
- Filmová větev (detail, kina, release_dates heuristika) zůstává funkčně beze změny.
- Escapování přes stávající funkci `esc()` — všechna data z API musí procházet přes ni.
- Žádný localStorage, žádné externí JS knihovny.

---

## Fáze 2 (zatím NEIMPLEMENTOVAT, jen počítej s rozšiřitelností)

Dostupnost po jednotlivých sezónách: endpoint `/tv/{id}/season/{season_number}/watch/providers` vrací stejnou strukturu pro konkrétní sezónu. Plán je zobrazit tabulku „sezóna × platforma", protože platformy často mají jen část sezón. Při refaktoringu renderování dostupnosti do sdílené funkce ber v úvahu, že ji fáze 2 bude volat opakovaně pro víc sezón.

---

## Testovací checklist

Po implementaci ověř (ručně v prohlížeči proti nasazené funkci, nebo přes `netlify dev`):

1. **„Fargo"** — ve výsledcích musí být film (1996) se štítkem Film i seriál (2014) se štítkem Seriál; detail seriálu ukazuje status „ukončený", síť FX a dostupnost CZ.
2. **„Vlny"** — český film, ověř, že filmová větev funguje beze změny (kinoblok/providers).
3. **„Twin Peaks"** — seriál se dvěma érami; ověř správné roky a skloňování sezón.
4. **Běžící seriál** (např. aktuální titul se `status: Returning Series`) — roky „–dosud", případně blok „další díl".
5. **Neexistující název** („xyzabc123") — hláška o nenalezení.
6. **Osoby ve výsledcích** — hledej jméno herce (např. „Brad Pitt") a ověř, že se osoby nezobrazují; pokud po odfiltrování nezbude nic, zobraz standardní hlášku o nenalezení.
7. Proxy odmítne nepovolenou cestu: `/api/tmdb?path=/person/123` → HTTP 400.
