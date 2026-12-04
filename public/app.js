"use strict";

const searchForm = document.getElementById("search");
const queryInput = document.getElementById("query");
const statusLine = document.getElementById("status");
const resultsBox = document.getElementById("results");
const candidatesBox = document.getElementById("candidates");
const detailBox = document.getElementById("detail");

const IMAGE_BASE = "https://image.tmdb.org/t/p/";
const PROVIDER_GROUPS = [
  ["flatrate", "Předplatné"],
  ["free", "Zdarma"],
  ["ads", "Zdarma s reklamou"],
  ["rent", "Půjčení"],
  ["buy", "Koupě"],
];
const TV_STATUS = new Map([
  ["Returning Series", "vysílá se"],
  ["Ended", "ukončený"],
  ["Canceled", "zrušený"],
  ["In Production", "připravuje se"],
  ["Planned", "ohlášený"],
  ["Pilot", "pilot"],
]);
const CZECH_DATE = new Intl.DateTimeFormat("cs-CZ", { timeZone: "UTC" });
const PRAGUE_DAY = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague" });
const DAY_MS = 86_400_000;
const SEASON_BATCH_SIZE = 5;
let activeRequest;

function startRequest() {
  activeRequest?.abort();
  activeRequest = new AbortController();
  return activeRequest.signal;
}

async function tmdb(path, signal, params = {}) {
  const query = new URLSearchParams({ path, ...params });
  const response = await fetch(`/api/tmdb?${query}`, { signal });
  if (!response.ok) {
    const error = new Error(`HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

function escapeHtml(value) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, (character) => entities[character]);
}

function imageHtml(path, size, { lazy = false } = {}) {
  if (typeof path !== "string" || !/^\/[a-z0-9_-]+\.[a-z0-9]+$/i.test(path)) return "";
  return `<img src="${IMAGE_BASE}${size}${path}" alt=""${lazy ? ' loading="lazy"' : ""}>`;
}

function posterHtml(path, size, options) {
  return imageHtml(path, size, options) || '<span class="noposter" aria-hidden="true">🎬</span>';
}

function parseDay(value) {
  const day = typeof value === "string" ? value.slice(0, 10) : "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const date = new Date(day);
  return Number.isFinite(+date) && date.toISOString().startsWith(day) ? date : null;
}

function year(date) {
  return parseDay(date)?.getUTCFullYear();
}

function setStatus(message, loading = false) {
  statusLine.classList.toggle("is-loading", loading);
  statusLine.textContent = message;
}

function showError(error) {
  if (error.status === 429) {
    setStatus("Příliš mnoho dotazů. Zkuste to za chvíli.");
  } else if ([401, 403, 500].includes(error.status)) {
    setStatus("Služba má potíže s přístupem k TMDB. Zkuste to později.");
  } else {
    setStatus("Data z TMDB se nepodařilo načíst. Zkuste to znovu.");
  }
}

function normalize(item, mediaType) {
  const isTv = mediaType === "tv";
  const originalTitle = isTv ? item.original_name : item.original_title;
  return {
    id: item.id,
    mediaType,
    title: (isTv ? item.name : item.title) || originalTitle || "Neznámý titul",
    originalTitle,
    date: isTv ? item.first_air_date : item.release_date,
    overview: item.overview,
    posterPath: item.poster_path,
  };
}

searchForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const query = queryInput.value.trim();
  if (!query) {
    setStatus("Zadejte název filmu nebo seriálu.");
    queryInput.focus();
    return;
  }

  const signal = startRequest();
  detailBox.hidden = true;
  resultsBox.hidden = true;
  setStatus(`Hledám „${query}“…`, true);

  try {
    const data = await tmdb("/search/multi", signal, { query, language: "cs-CZ", include_adult: "false" });
    if (signal.aborted) return;

    const titles = data.results
      .filter((item) => item.media_type === "movie" || item.media_type === "tv")
      .slice(0, 10)
      .map((item) => normalize(item, item.media_type));
    if (!titles.length) {
      setStatus("Nic jsme nenašli. Zkuste jiný zápis nebo původní název.");
      return;
    }

    renderCandidates(titles);
    setStatus(titles.length === 1 ? "Našel se jeden titul." : `Nalezeno titulů: ${titles.length}.`);
  } catch (error) {
    if (!signal.aborted) showError(error);
  }
});

function renderCandidates(titles) {
  candidatesBox.replaceChildren();
  for (const title of titles) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "candidate";
    const original = title.originalTitle && title.originalTitle !== title.title
      ? `<span class="c-orig">${escapeHtml(title.originalTitle)}</span>` : "";
    const badge = title.mediaType === "tv"
      ? '<span class="c-badge tv">Seriál</span>' : '<span class="c-badge movie">Film</span>';
    button.innerHTML = `
      ${posterHtml(title.posterPath, "w92", { lazy: true })}
      <span class="c-text">
        <span class="c-title">${escapeHtml(title.title)}</span>
        ${original}
        <span class="c-meta">${badge}${year(title.date) ?? "rok neznámý"}</span>
        <span class="c-overview">${escapeHtml(title.overview || "Bez popisu.")}</span>
      </span>`;
    button.addEventListener("click", () => showDetail(title, button));
    candidatesBox.append(button);
  }
  resultsBox.hidden = false;
}

async function showDetail(candidate, trigger) {
  const signal = startRequest();
  const path = `/${candidate.mediaType}/${candidate.id}`;
  const isTv = candidate.mediaType === "tv";
  setStatus("Zjišťuji dostupnost v Česku…", true);

  try {
    const [item, providers, releases] = await Promise.all([
      tmdb(path, signal, { language: "cs-CZ" }),
      tmdb(`${path}/watch/providers`, signal).catch(() => null),
      isTv ? null : tmdb(`${path}/release_dates`, signal).catch(() => null),
    ]);
    if (signal.aborted) return;

    renderDetail(item, candidate.mediaType, providers, releases, signal, trigger);
    resultsBox.hidden = true;
    detailBox.hidden = false;
    setStatus("");
    const heading = detailBox.querySelector("h2");
    heading.focus({ preventScroll: true });
    heading.scrollIntoView({ block: "nearest" });
  } catch (error) {
    if (!signal.aborted) showError(error);
  }
}

function titleMetadata(item, title, isTv) {
  const from = year(title.date);
  const metadata = [];
  if (isTv) {
    const to = item.status === "Returning Series" && from
      ? "dosud" : year(item.last_air_date);
    metadata.push(from && to && from !== to ? `${from}–${to}` : from ?? to ?? "rok neznámý");
    if (item.number_of_seasons) {
      const count = item.number_of_seasons;
      const label = count === 1 ? "sezóna" : count <= 4 ? "sezóny" : "sezón";
      metadata.push(`${count} ${label}`);
    }
    metadata.push(TV_STATUS.get(item.status));
    metadata.push(item.networks?.slice(0, 2).map((network) => network.name).join(", "));
  } else {
    metadata.push(from ?? "rok neznámý");
    if (item.runtime) metadata.push(`${item.runtime} min`);
  }
  metadata.push(item.genres?.map((genre) => genre.name).join(", "));
  return metadata.filter(Boolean).join(" · ");
}

function cinemaNote(releases, today) {
  if (!releases?.results) return '<p class="notice">Údaje o české kinopremiéře se nepodařilo načíst.</p>';

  let nearest;
  for (const country of releases.results) {
    if (country.iso_3166_1 !== "CZ") continue;
    for (const release of country.release_dates ?? []) {
      if (release.type !== 2 && release.type !== 3) continue;
      const date = parseDay(release.release_date);
      if (!date) continue;
      const days = (today - date) / DAY_MS;
      if (days < -30 || days > 90) continue;

      // Přednost má běžná distribuce a v rámci stejného typu datum nejblíž dnešku.
      if (!nearest || release.type > nearest.type ||
          (release.type === nearest.type && Math.abs(days) < Math.abs(nearest.days))) {
        nearest = { date, days, type: release.type };
      }
    }
  }
  if (!nearest) return "";

  const message = nearest.days < 0 ? "Kinopremiéra se blíží." : "Film může být v kinech.";
  return `<p class="notice"><strong>${message}</strong> Česká kinopremiéra podle TMDB je ${CZECH_DATE.format(nearest.date)}.</p>`;
}

function episodeNote(episode, today) {
  const date = parseDay(episode?.air_date);
  if (!date || date < today) return "";
  return `<p class="notice"><strong>Další epizoda</strong> má podle TMDB vyjít ${CZECH_DATE.format(date)}.</p>`;
}

function externalLink(url, label) {
  return `<a href="${escapeHtml(url)}" target="_blank" rel="noopener">${label} ↗</a>`;
}

function providersHtml(cz) {
  return PROVIDER_GROUPS.map(([key, label]) => {
    const providers = cz?.[key];
    if (!providers?.length) return "";
    const items = providers.map((provider) => `
      <span class="provider">${imageHtml(provider.logo_path, "w92")}${escapeHtml(provider.provider_name)}</span>
    `).join("");
    return `<div class="avail-group"><h3>${label}</h3><div class="providers">${items}</div></div>`;
  }).join("");
}

function renderDetail(item, mediaType, providers, releases, signal, trigger) {
  const title = normalize(item, mediaType);
  const isTv = mediaType === "tv";
  const cz = providers?.results?.CZ;
  const today = parseDay(PRAGUE_DAY.format(new Date()));
  const notes = isTv ? episodeNote(item.next_episode_to_air, today) : cinemaNote(releases, today);
  const original = title.originalTitle && title.originalTitle !== title.title
    ? `<p class="t-orig">${escapeHtml(title.originalTitle)}</p>` : "";
  const overview = title.overview ? `<p class="t-overview">${escapeHtml(title.overview)}</p>` : "";
  const availability = providersHtml(cz) || (providers?.results
    ? '<p class="notice-text">Souhrn TMDB teď žádnou nabídku v Česku neuvádí.</p>'
    : '<p class="notice-text">Dostupnost v Česku se nepodařilo načíst. Můžete ji ověřit na JustWatch.</p>');

  // Sezóna 0 obsahuje speciály. Ostatní sezóny mají vlastní údaje o dostupnosti.
  const seasonNumbers = [...new Set((item.seasons ?? []).map((season) => season.season_number))]
    .filter((number) => Number.isInteger(number) && number > 0)
    .sort((a, b) => a - b);
  const seasonSection = isTv && seasonNumbers.length > 1 ? `
    <section class="avail-group" aria-label="Dostupnost po sezónách">
      <button class="ghost" type="button" id="seasonsbtn" aria-controls="seasons">Zobrazit dostupnost po sezónách</button>
      <p class="notice-text" id="seasonstatus" role="status"></p>
      <div class="seasons" id="seasons" tabindex="-1"></div>
    </section>` : "";

  const encodedTitle = encodeURIComponent(title.title);
  const links = [
    externalLink(`https://www.themoviedb.org/${mediaType}/${encodeURIComponent(title.id)}/watch?locale=CZ`, "Dostupnost na TMDB"),
    externalLink(`https://www.justwatch.com/cz/vyhled%C3%A1n%C3%AD?q=${encodedTitle}`, "Hledat na JustWatch"),
    externalLink(`https://www.csfd.cz/hledat/?q=${encodedTitle}`, "Hledat na ČSFD"),
  ];
  if (!isTv) links.push(externalLink(`https://www.kinobox.cz/hledat?q=${encodedTitle}`, "Hledat na Kinoboxu"));

  detailBox.innerHTML = `
    <article class="ticket">
      <div class="ticket-head">
        ${posterHtml(title.posterPath, "w185")}
        <div class="t-text">
          <h2 tabindex="-1">${escapeHtml(title.title)}</h2>
          ${original}
          <p class="t-meta">${escapeHtml(titleMetadata(item, title, isTv))}</p>
          ${overview}
        </div>
      </div>
      <div class="perf"></div>
      <div class="ticket-body">
        ${notes}
        ${availability}
        ${seasonSection}
        <div class="extlinks">${links.join("")}</div>
        <button class="ghost back-btn" type="button" id="backbtn">← Zpět na výsledky</button>
      </div>
    </article>`;

  detailBox.querySelector("#backbtn").addEventListener("click", () => {
    activeRequest.abort();
    detailBox.hidden = true;
    resultsBox.hidden = false;
    trigger.focus();
  });
  if (seasonSection) wireSeasons(title.id, seasonNumbers, signal);
}

function seasonRanges(numbers) {
  const ranges = [];
  let start = numbers[0];
  let end = start;

  for (const number of numbers.slice(1)) {
    if (number === end + 1) {
      end = number;
    } else {
      ranges.push(start === end ? start : `${start}–${end}`);
      start = end = number;
    }
  }
  ranges.push(start === end ? start : `${start}–${end}`);
  return ranges.join(", ");
}

function seasonsHtml(seasonData, seasonNumbers) {
  const groups = new Map(PROVIDER_GROUPS.map(([key]) => [key, new Map()]));
  for (const number of seasonNumbers) {
    const cz = seasonData.get(number)?.CZ;
    for (const [key, providers] of groups) {
      for (const provider of cz?.[key] ?? []) {
        if (!providers.has(provider.provider_id)) {
          providers.set(provider.provider_id, { ...provider, seasons: new Set() });
        }
        providers.get(provider.provider_id).seasons.add(number);
      }
    }
  }

  return PROVIDER_GROUPS.map(([key, label]) => {
    const providers = [...groups.get(key).values()].sort((a, b) => b.seasons.size - a.seasons.size);
    if (!providers.length) return "";

    const rows = providers.map((provider) => {
      const count = provider.seasons.size;
      const list = count === seasonNumbers.length ? "všechny sezóny"
        : `${count === 1 ? "sezóna" : "sezóny"} ${seasonRanges([...provider.seasons])}`;
      return `<div class="season-row">
        ${imageHtml(provider.logo_path, "w92")}
        <span class="s-name">${escapeHtml(provider.provider_name)}</span>
        <span class="s-list">${list}</span>
      </div>`;
    }).join("");
    return `<div class="season-avail"><h3>${label}</h3><div class="season-rows">${rows}</div></div>`;
  }).join("");
}

function wireSeasons(showId, seasonNumbers, signal) {
  const button = detailBox.querySelector("#seasonsbtn");
  const status = detailBox.querySelector("#seasonstatus");
  const container = detailBox.querySelector("#seasons");
  const seasonData = new Map();

  button.addEventListener("click", async () => {
    button.disabled = true;
    status.textContent = "Načítám dostupnost po sezónách…";

    const pending = seasonNumbers.filter((number) => !seasonData.has(number));
    for (let i = 0; i < pending.length; i += SEASON_BATCH_SIZE) {
      const batch = pending.slice(i, i + SEASON_BATCH_SIZE);
      const responses = await Promise.allSettled(batch.map((number) =>
        tmdb(`/tv/${showId}/season/${number}/watch/providers`, signal)
      ));
      if (signal.aborted) return;
      responses.forEach((response, index) => {
        if (response.status === "fulfilled" && response.value?.results) {
          seasonData.set(batch[index], response.value.results);
        }
      });
    }

    const missing = seasonNumbers.filter((number) => !seasonData.has(number));
    container.innerHTML = seasonsHtml(seasonData, seasonNumbers);
    if (missing.length) {
      status.textContent = seasonData.size
        ? `Nepodařilo se načíst tyto sezóny: ${seasonRanges(missing)}.`
        : "Dostupnost po sezónách se nepodařilo načíst.";
      button.textContent = "Zkusit načíst znovu";
      button.disabled = false;
      return;
    }

    status.textContent = container.hasChildNodes() ? "Dostupnost po sezónách" : "V datech TMDB není žádná nabídka po sezónách.";
    button.hidden = true;
    container.focus({ preventScroll: true });
  });
}
