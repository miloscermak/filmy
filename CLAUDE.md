# Kde to dávají?

Webová aplikace, která zjišťuje, kde se dá v Česku dívat na konkrétní film — na kterých streamovacích platformách (předplatné, zdarma, půjčení, koupě), případně jestli běží v kinech.

## Jak to funguje

- **index.html** — celá aplikace v jednom souboru (HTML + CSS + vanilla JS, bez frameworků). Uživatel zadá název filmu, vybere správný titul z výsledků a uvidí dostupnost v ČR.
- **netlify/functions/tmdb.mjs** — Netlify Function na adrese `/api/tmdb`. Proxy na TMDB API, aby API klíč nebyl vidět v prohlížeči. Povoluje jen konkrétní cesty (search, detail filmu, watch/providers, release_dates). Odpovědi cachuje na hodinu.
- **netlify.toml** — konfigurace Netlify (publish `.`, functions v `netlify/functions`).

## Zdroje dat

- **TMDB** (themoviedb.org) — vyhledávání filmů, detaily, plakáty.
- Dostupnost na platformách pochází od **JustWatch** (přes TMDB endpoint `/watch/providers`), v patičce musí zůstat atribuce TMDB i JustWatch.
- Kina se odhadují z české kinopremiéry (endpoint `/release_dates`, ±30/90 dní) a odkazuje se na Kinobox.

## Nasazení

- Hostováno na **Netlify**, deploy automaticky z GitHubu.
- Vyžaduje env proměnnou **`TMDB_API_KEY`** (Netlify → Site configuration → Environment variables). Funguje v3 klíč i v4 Read Access Token (token se pozná podle prefixu `eyJ` a posílá se jako Bearer).
- Bez klíče funkce vrací 500, frontend to uživateli srozumitelně oznámí.

## Zásady

- Žádné frameworky ani build krok — čisté HTML/CSS/JS, vše zůstává v jednom `index.html`.
- API klíč nikdy nepatří do frontendu ani do gitu — jen do Netlify env proměnných.
- Texty v UI jsou česky, kód a názvy proměnných anglicky, komentáře česky.
