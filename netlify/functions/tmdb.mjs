// Netlify Function: proxy na TMDB API.
// Klíč se bere z env proměnné TMDB_API_KEY (nastavte v Netlify → Site settings → Environment variables).
// Funguje s v3 klíčem i v4 Read Access Tokenem.

const ALLOWED = /^\/(configuration|search\/(movie|multi)|movie\/\d+(\/watch\/providers|\/release_dates)?|tv\/\d+(\/watch\/providers|\/season\/\d+\/watch\/providers)?)$/;

export default async (req) => {
  const url = new URL(req.url);
  const path = url.searchParams.get("path") || "";

  if (!ALLOWED.test(path)) {
    return Response.json({ error: "Nepovolená cesta." }, { status: 400 });
  }

  const key = Netlify.env.get("TMDB_API_KEY") || process.env.TMDB_API_KEY;
  if (!key) {
    return Response.json({ error: "Chybí TMDB_API_KEY v env proměnných." }, { status: 500 });
  }

  const target = new URL("https://api.themoviedb.org/3" + path);
  url.searchParams.forEach((v, k) => {
    if (k !== "path") target.searchParams.set(k, v);
  });

  const headers = { Accept: "application/json" };
  if (key.startsWith("eyJ")) {
    headers.Authorization = "Bearer " + key; // v4 token
  } else {
    target.searchParams.set("api_key", key); // v3 klíč
  }

  const upstream = await fetch(target.toString(), { headers });
  const body = await upstream.text();

  return new Response(body, {
    status: upstream.status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, max-age=3600", // hodinová cache, ať šetříme dotazy
    },
  });
};

export const config = { path: "/api/tmdb" };
