# Kde to dávají?

Zadejte název filmu nebo seriálu, vyberte správný titul a zjistíte, kde ho můžete v Česku vidět. Přehled rozlišuje předplatné, sledování zdarma, sledování s reklamou, půjčení a koupi. U seriálů s více řadami jde nabídku rozkliknout po sezónách. U filmů aplikace ukazuje odhad podle data české kinopremiéry.

[Otevřít aplikaci](https://najdifilm.netlify.app/)

## Spuštění u sebe

Potřebujete Node.js, Netlify CLI a klíč nebo Read Access Token k TMDB.

1. V kořeni projektu vytvořte soubor `.env` a uložte do něj `TMDB_API_KEY`.

   ```dotenv
   TMDB_API_KEY=vas_klic_nebo_token
   ```

2. Ze stejné složky spusťte `netlify dev` a otevřete místní adresu, kterou vypíše.

## Kde co najdete

- [public/](public/) obsahuje HTML, CSS a JavaScript. Frontend nepotřebuje build.
- [tmdb.mjs](netlify/functions/tmdb.mjs) obsluhuje `/api/tmdb` a přidává serverový klíč k dotazům na TMDB.
- [CLAUDE.md](CLAUDE.md) popisuje architekturu, zdroje dat, výsledky auditu a otevřené body.

Údaje o streamování dodává JustWatch přes TMDB. Oneplay se zobrazuje u titulů, kde ho TMDB uvádí pro Česko.
