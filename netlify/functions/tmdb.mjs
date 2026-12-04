// Netlify Function: proxy na TMDB API.
// Klíč se bere z env proměnné TMDB_API_KEY (nastavte v Netlify → Site settings → Environment variables).
// Funguje s v3 klíčem i v4 Read Access Tokenem.

const ALLOWED = /^\/(configuration|search\/(movie|multi)|movie\/\d+(\/watch\/providers|\/release_dates)?|tv\/\d+(\/watch\/providers|\/season\/\d+\/watch\/providers)?)$/;
const SEARCH_PARAMS = ["query", "language", "include_adult", "page"];
const MOVIE_SEARCH_PARAMS = [...SEARCH_PARAMS, "primary_release_year", "region", "year"];

function errorResponse(status, message, headers = {}) {
  return Response.json({ error: message }, {
    status,
    headers: { "Cache-Control": "no-store", ...headers },
  });
}

export default async (req) => {
  if (req.method !== "GET") {
    return errorResponse(405, "Povolena je jen metoda GET.", { Allow: "GET" });
  }

  const url = new URL(req.url);
  const path = url.searchParams.get("path") || "";

  if (path !== path.trim() || !ALLOWED.test(path)) {
    return errorResponse(400, "Nepovolená cesta.");
  }

  const key = (globalThis.Netlify?.env?.get("TMDB_API_KEY") || process.env.TMDB_API_KEY || "").trim();
  if (!key) {
    return errorResponse(500, "Chybí TMDB_API_KEY v proměnných prostředí.");
  }

  const target = new URL(`https://api.themoviedb.org/3${path}`);
  let allowedParams = [];
  if (path === "/search/movie") allowedParams = MOVIE_SEARCH_PARAMS;
  else if (path === "/search/multi") allowedParams = SEARCH_PARAMS;
  else if (/^\/(movie|tv)\/\d+$|\/season\//.test(path)) allowedParams = ["language"];

  for (const name of allowedParams) {
    const value = url.searchParams.get(name);
    if (value !== null) target.searchParams.set(name, value);
  }

  const headers = { Accept: "application/json" };
  if (key.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${key}`;
  } else {
    target.searchParams.set("api_key", key);
  }

  const timeout = AbortSignal.timeout(8000);
  try {
    const upstream = await fetch(target, { headers, signal: timeout, redirect: "error" });
    if (!upstream.ok) {
      await upstream.body?.cancel();
      return errorResponse(upstream.status >= 500 ? 502 : upstream.status, "TMDB požadavek nevyřídilo.");
    }

    return Response.json(await upstream.json(), {
      headers: { "Cache-Control": "public, max-age=3600" },
    });
  } catch {
    return timeout.aborted
      ? errorResponse(504, "TMDB neodpovědělo včas.")
      : errorResponse(502, "TMDB je dočasně nedostupné.");
  }
};

export const config = { path: "/api/tmdb" };
