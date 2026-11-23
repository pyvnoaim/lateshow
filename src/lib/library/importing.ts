/**
 * Import from Letterboxd (export ZIP), IMDb (ratings / watchlist CSV), Netflix (viewing history CSV) and Prime Video (the
 * CSV of the community "Watch History Exporter for Amazon Prime Video" script). Pure, runs in the browser (reading the
 * files) and on the server (matching to TMDB). Only these rows ever leave the browser, never the file.
 */

export type ImportRow = {
  title: string;
  year?: number;
  /** IMDb's id (tt1234567): matches exactly. Letterboxd has none, so it matches by title and year. */
  imdbId?: string;
  type: "movie" | "tv";
  list: "watched" | "watchlist";
  /** YYYY-MM-DD, when you watched it (or added it) */
  date?: string;
  /** your score out of 10 (IMDb as is, Letterboxd stars doubled), becomes a rating via `fromScore` */
  score?: number;
  /**
   * The site's own ids for this title ("prime:amzn1.dv.gti…", a show has one per season): once you confirmed a match,
   * Lateshow remembers it and the next import skips the search.
   */
  refs?: string[];
  /** Netflix, Prime Video: the episodes you watched of this series (season unknown when the file names none) */
  episodes?: NetflixEpisode[];
  /** a film, from a sync: the real time you watched it (ms), kept instead of noon on `date` */
  at?: number;
  /** a film, from a sync: the site says you finished this viewing, so a repeat counts as a rewatch */
  finished?: true;
};

/** Where an import came from: shown with it in Settings, so it can be removed as a whole */
export type ImportSource = "Prime Video" | "Letterboxd" | "IMDb" | "Netflix" | "Crunchyroll" | "Trakt";

/**
 * One watched episode as a site names it. `episode`: its number when the site gives one. `airDate` (Crunchyroll):
 * when it first aired, the surest way to place anime whose seasons TMDB splits differently. `absolute`: its number
 * counted through all seasons. `undated`: watched, but the day isn't known (a season marked watched in one go).
 */
export type NetflixEpisode = {
  season?: number;
  episode?: number;
  name: string;
  date?: string;
  airDate?: string;
  absolute?: number;
  undated?: true;
  /** from a sync: the real time you watched it (ms), kept instead of noon on `date` */
  at?: number;
  /** the site says you finished this viewing (not just started it), so a repeat of an episode counts as a rewatch */
  finished?: true;
};

/** Reads CSV: quoted fields, "" inside quotes, commas and newlines in titles, CRLF, a leading BOM. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const endField = () => {
    row.push(field);
    field = "";
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };
  const s = text.startsWith("\uFEFF") ? text.slice(1) : text;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") endField();
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && s[i + 1] === "\n") i++;
      endRow();
    } else field += c;
  }
  if (field || row.length) endRow();
  return rows.filter((r) => r.some((f) => f.trim()));
}

/** CSV text to objects keyed by the header row. */
function records(text: string): Record<string, string>[] {
  const [head, ...rest] = parseCsv(text);
  if (!head) return [];
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h.trim(), (r[i] ?? "").trim()])));
}

const day = (s: string | undefined) => (s && /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : undefined);
/**
 * The day a watch counts for, in your own time zone (the extension reads in your browser): until 5 in the morning it's
 * still the evening before, so an episode that ran past midnight lands on the night you watched.
 */
export function watchDay(ms: number | undefined): string | undefined {
  if (!ms || Number.isNaN(ms)) return undefined;
  const d = new Date(ms - 5 * 3_600_000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const year = (s: string | undefined) => (s && /^\d{4}$/.test(s) ? Number(s) : undefined);

// IMDb's "Title Type": films become movies, series become series, single episodes can't be placed.
const IMDB_MOVIE = /^(movie|tv ?movie|short|video|tv special)$/i;
const IMDB_SERIES = /^(tv ?series|tv ?mini ?series)$/i;

/**
 * Turns the files of an export into rows. Files are recognised by their columns, so names don't matter.
 * `skipped`: rows that can't become a Lateshow title (IMDb episodes, a watched series without its episodes).
 */
export function readExport(files: { name: string; text: string }[]): {
  rows: ImportRow[];
  skipped: number;
  source: ImportSource;
} {
  const rows: ImportRow[] = [];
  let skipped = 0;
  let source: ImportSource | undefined; // the first file that's recognised names it
  // Letterboxd: the diary has the real watch dates, watched.csv everything (dated when logged). Diary first wins.
  const lb = (f: { name: string }) => f.name.replace(/^.*\//, "").toLowerCase();
  const FILES = ["diary.csv", "watched.csv", "ratings.csv", "watchlist.csv"];
  const order = (f: { name: string }) => FILES.indexOf(lb(f));
  for (const file of [...files].sort((a, b) => order(a) - order(b))) {
    const recs = records(file.text);
    const cols = recs[0] ? Object.keys(recs[0]) : [];
    if (cols.includes("Date Watched") && cols.includes("Episode Title")) {
      const read = readPrime(recs);
      rows.push(...read.rows);
      skipped += read.skipped;
      source ??= "Prime Video";
    } else if (cols.includes("Letterboxd URI")) {
      source ??= "Letterboxd";
      const name = lb(file);
      if (!FILES.includes(name)) continue; // reviews, likes, lists
      for (const r of recs) {
        if (!r.Name) continue;
        rows.push({
          title: r.Name,
          year: year(r.Year),
          type: "movie",
          list: name === "watchlist.csv" ? "watchlist" : "watched",
          date: day(r["Watched Date"]) ?? day(r.Date),
          score: Number(r.Rating) * 2 || undefined,
        });
      }
    } else if (cols.includes("Title") && cols.includes("Date") && !cols.includes("Const")) {
      const read = readNetflix(recs);
      rows.push(...read.rows);
      skipped += read.skipped;
      source ??= "Netflix";
    } else if (cols.includes("Const")) {
      source ??= "IMDb";
      // ratings.csv has "Date Rated" (rated means watched), a list export (watchlist) has "Created"
      const rated = cols.includes("Your Rating");
      for (const r of recs) {
        const kind = r["Title Type"] ?? "";
        const type = IMDB_MOVIE.test(kind) ? "movie" : IMDB_SERIES.test(kind) ? "tv" : null;
        if (!type || !/^tt\d+$/.test(r.Const) || (rated && type === "tv")) {
          skipped++;
          continue;
        }
        rows.push({
          title: r.Title,
          year: year(r.Year),
          imdbId: r.Const,
          type,
          list: rated ? "watched" : "watchlist",
          date: day(r["Date Rated"]) ?? day(r.Created),
          score: Number(r["Your Rating"]) || undefined,
        });
      }
    }
  }
  // one row per title and list (a rewatch in the diary is one watched film). The first row wins, a later one
  // (ratings.csv) can still bring the score.
  const seen = new Map<string, ImportRow>();
  const unique = rows.filter((r) => {
    const key = `${r.list}|${r.imdbId ?? `${norm(r.title)}|${r.year ?? ""}`}`;
    const first = seen.get(key);
    if (first) {
      first.score ??= r.score;
      return false;
    }
    seen.set(key, r);
    return true;
  });
  return { rows: unique, skipped, source: source ?? "Letterboxd" };
}

// "Season 2", "Part 2", "Series 2", "Staffel 2", "2nd Season", "Limited Series" (= 1)
function seasonOf(label: string, series: string): number | undefined {
  const n = seasonNumber(label, series);
  // "Season 2024" (a yearly show) isn't a season number the import can place: left to the name, which finds it
  return n !== undefined && n <= 500 ? n : undefined;
}
function seasonNumber(label: string, series: string): number | undefined {
  const m =
    /^(?:season|series|part|staffel|volume|book|collection) (\d+)$/i.exec(label) ??
    /^(\d+)(?:st|nd|rd|th) season$/i.exec(label);
  if (m) return Number(m[1]);
  if (/^(limited series|miniseries|mini-series)$/i.test(label)) return 1;
  // Stranger Things: "Stranger Things 4: Chapter One"
  const rest = label.toLowerCase().startsWith(`${series.toLowerCase()} `) ? label.slice(series.length + 1) : "";
  return /^\d+$/.test(rest) ? Number(rest) : undefined;
}

/**
 * Netflix only gives "Series: Season 1: Episode name" or a film's title, and the day. A title with colons is a series
 * when one of its rows has two colons or names a season, or its first part comes up 3 times or more (else "Hotel Transylvania 3: Summer
 * Vacation" is a film). Dates are M/D/YY in US exports, D/M/YYYY or D.M.YY elsewhere: a first part over 12 decides.
 */
function readNetflix(recs: Record<string, string>[]): { rows: ImportRow[]; skipped: number } {
  const parsed = recs.map((r) => {
    const parts = r.Title.split(": ");
    // "The Office (U.S.)": TMDB knows it as "The Office", the episodes pick the right one
    const series = parts[0].replace(/\s*\((?:U\.S\.|U\.K\.|US|UK)\)$/, "").trim();
    const season = parts.length > 2 ? seasonOf(parts[1].trim(), series) : undefined;
    const name = parts
      .slice(season === undefined ? 1 : 2)
      .join(": ")
      .trim();
    return { title: r.Title.trim(), series, season, name, deep: parts.length > 2, rawDate: r.Date };
  });
  const dayFirst = parsed.some((p) => Number(p.rawDate.split(/[/.]/)[0]) > 12 || p.rawDate.includes("."));
  const date = (s: string) => {
    const [a, b, c] = s.split(/[/.]/).map(Number);
    if (!a || !b || !c) return undefined;
    const [m, d] = dayFirst ? [b, a] : [a, b];
    const y = c < 100 ? 2000 + c : c;
    return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  };
  const count = new Map<string, number>();
  const labelled = new Set<string>();
  for (const p of parsed) {
    if (p.name) count.set(p.series, (count.get(p.series) ?? 0) + 1);
    if (p.season !== undefined || p.deep) labelled.add(p.series);
  }
  const shows = new Map<string, ImportRow>();
  const films: ImportRow[] = [];
  let skipped = 0;
  // the file is newest first: walking it backwards keeps the first time you saw each episode
  for (const p of parsed.reverse()) {
    if (!p.title) continue;
    if (!p.series) {
      skipped++; // Netflix sometimes leaves the series name out (" : Episode 3")
      continue;
    }
    const isShow = p.name && (labelled.has(p.series) || (count.get(p.series) ?? 0) >= 3);
    if (!isShow) {
      films.push({ title: p.title, type: "movie", list: "watched", date: date(p.rawDate) });
      continue;
    }
    let show = shows.get(p.series);
    if (!show) shows.set(p.series, (show = { title: p.series, type: "tv", list: "watched", episodes: [] }));
    show.date = date(p.rawDate); // latest day, the row shows when you last watched
    const eps = show.episodes!;
    if (!eps.some((e) => e.season === p.season && norm(e.name) === norm(p.name)))
      eps.push({ season: p.season, name: p.name, date: date(p.rawDate) });
  }
  return { rows: [...shows.values(), ...films], skipped };
}

/**
 * Prime Video (the exporter script's CSV, newest first): "Series"/"Movie" rows with an exact time. A series title
 * carries its season ("The Boys - Season 1", "Lost - Staffel 1 [dt./OV]", "Hawaii Five-0, Season 8", "Lucifer:
 * Staffel 6", "Breadwinners Season 2", "House of David, S1", "South Park" none), the episode its number ("Episode 5: \"Good for the Soul\"", "Folge 3: ...").
 */
/**
 * A Prime Video title as TMDB names it: no dub or edition tags ("[dt./OV]", "(Uncut)", "(Theatrical Version)",
 * "(TV)"), a "(2016)" becomes the year, an article moved to the end comes back ("WHEEL OF TIME, THE").
 */
export function primeTitle(raw: string): { title: string; year?: number } {
  let title = raw.replace(/\s*\[[^\]]*\]\s*$/, "").trim();
  let year: number | undefined;
  for (let m; (m = /\s*\(([^()]*)\)$/.exec(title));) {
    if (/^\d{4}$/.test(m[1])) year ??= Number(m[1]);
    title = title.slice(0, m.index).trim();
  }
  const moved = /^(.*), (the|a|an|der|die|das)$/i.exec(title);
  if (moved) title = `${moved[2]} ${moved[1]}`;
  return { title, year };
}

// a finished viewing this soon after the first listing of it is that viewing, finished later (started Monday,
// finished Thursday), not a rewatch. Further apart they are two viewings
const RESUMED_MS = 14 * 86_400_000;
type Viewing = { date?: string; at?: number; finished?: true };
/**
 * A finished, newest viewing of something this read already has from another day: moves `first` to it when it's the
 * same viewing finished later (true), else it's a viewing of its own for the caller to add (false).
 */
function finishedLater(first: Viewing, date: string | undefined, at: number | undefined) {
  if (!at || !first.at || at - first.at >= RESUMED_MS) return false;
  Object.assign(first, { date, at, finished: true });
  return true;
}

function readPrime(recs: Record<string, string>[]): { rows: ImportRow[]; skipped: number } {
  let skipped = 0;
  const shows = new Map<string, ImportRow>();
  const films = new Map<string, ImportRow>();
  // walking it backwards keeps the first time you saw each episode or film
  for (const r of recs.toReversed()) {
    // a trailer Prime counts as watched ("Episode 0: Trailer Staffel 4") isn't a title
    if (/\btrailer\b/i.test(`${r.Title} ${r["Episode Title"]}`)) {
      skipped++;
      continue;
    }
    const { title, year } = primeTitle(r.Title);
    if (!title) continue;
    const date = day(r["Date Watched"]);
    const gti = r["Global Title Identifier"]?.trim();
    const ref = gti ? `prime:${gti}` : undefined;
    const at = Number(r.At) || undefined;
    if (r.Type !== "Series") {
      if (!films.has(norm(title)))
        films.set(norm(title), {
          title,
          year,
          type: "movie",
          list: "watched",
          date,
          ...(at && { at }),
          ...(ref && { refs: [ref] }),
        });
      continue;
    }
    const s = /^(.*?)[\s,:-]*\b(?:(?:season|staffel|series)\s+|s)(\d+)$/i.exec(title);
    // the tags can sit before the season too: "FROM (TV) - Season 1", "WHEEL OF TIME, THE (2021) - Season 2"
    const named = primeTitle(s ? s[1] : title);
    const series = named.title;
    if (!series) {
      skipped++; // the show's name left out ("Season 1")
      continue;
    }
    const season = s ? Number(s[2]) : undefined;
    const e = /^(?:episode|folge|ep\.?) (\d+)(?::\s*(.*))?$/i.exec(r["Episode Title"]);
    const episode = e ? Number(e[1]) : undefined;
    const name = (e ? e[2] : r["Episode Title"])?.replace(/^"(.*)"$/, "$1").trim() || `Episode ${episode}`;
    let show = shows.get(norm(series));
    if (!show)
      shows.set(
        norm(series),
        (show = { title: series, year: named.year ?? year, type: "tv", list: "watched", episodes: [] }),
      );
    show.date = date; // latest day
    if (ref && !show.refs?.includes(ref)) show.refs = [...(show.refs ?? []), ref]; // a season's id
    // each episode once, the first time. A later viewing you finished comes along too: it may be a rewatch
    const first = show.episodes!.find(
      (x) => x.season === season && x.episode === episode && norm(x.name) === norm(name),
    );
    if (!first || (r.Finished && first.date !== date && !finishedLater(first, date, at)))
      show.episodes!.push({
        season,
        episode,
        name,
        date,
        ...(at && { at }),
        ...(r.Finished && { finished: true as const }),
      });
  }
  return { rows: [...shows.values(), ...films.values()], skipped };
}

/** One entry of Crunchyroll's watch history API (content/v2/<account>/watch-history), the parts that matter */
export type CrunchyrollEntry = {
  id: string;
  date_played?: string;
  fully_watched?: boolean;
  panel?: {
    type?: string; // "episode", "movie"
    title?: string;
    episode_metadata?: {
      series_id?: string;
      series_title?: string;
      season_number?: number;
      episode_number?: number | null;
      sequence_number?: number;
      episode_air_date?: string;
      identifier?: string; // "GP5HJ84P7|S00352501|E3", the same for every dub of an episode
    };
    movie_metadata?: { movie_listing_title?: string };
  };
};

// this many episodes of one show in the very same second: a season marked watched in one go, not watched like that
const BULK = 5;

/**
 * Crunchyroll's watch history into rows: only what you watched to the end, every dub of an episode once (each
 * language is its own entry), the first time you watched it. A season marked watched in one go has no real day, its
 * episodes come in undated ("A while ago") instead of piling hours onto one heatmap day. Entries without details
 * (`panel`) are counted as skipped (the extension fills them in before).
 */
export function readCrunchyrollHistory(
  entries: CrunchyrollEntry[],
  rewatches = true,
): { rows: ImportRow[]; skipped: number } {
  const done = entries.filter((e) => e.fully_watched);
  const meta = (e: CrunchyrollEntry) => e.panel?.episode_metadata;
  const key = (e: CrunchyrollEntry) =>
    meta(e)?.identifier ?? `${meta(e)?.series_id}|${meta(e)?.season_number}|${meta(e)?.episode_number}`;
  const stamps = new Map<string, Set<string>>();
  for (const e of done) {
    const m = meta(e);
    if (!m?.series_id || !e.date_played) continue;
    const k = `${m.series_id}|${e.date_played}`;
    (stamps.get(k) ?? stamps.set(k, new Set()).get(k)!).add(key(e));
  }
  const shows = new Map<string, ImportRow>();
  const seen = new Set<string>(); // episodes you have, across dubs
  const films = new Map<string, ImportRow>();
  let skipped = 0;
  const sorted = done.toSorted((a, b) => (a.date_played ?? "").localeCompare(b.date_played ?? ""));
  // every entry here is one you watched to the end, so an episode's newest viewing on another day may be a rewatch
  const last = new Map<string, CrunchyrollEntry>();
  for (const e of sorted) if (meta(e)) last.set(key(e), e);
  const firstOf = new Map<string, NetflixEpisode>();
  const done1 = rewatches ? { finished: true as const } : {};
  // oldest first: the first time you watched each one wins
  for (const e of sorted) {
    const ms = e.date_played ? Date.parse(e.date_played) : undefined;
    const date = watchDay(ms);
    const at = ms ? { at: ms } : {};
    if (e.panel?.type === "movie") {
      const title = e.panel.movie_metadata?.movie_listing_title ?? e.panel.title;
      if (title && !films.has(norm(title)))
        films.set(norm(title), { title, type: "movie", list: "watched", date, ...at, ...done1 });
      continue;
    }
    const m = meta(e);
    if (!m?.series_id || !m.series_title) {
      skipped++;
      continue;
    }
    let show = shows.get(m.series_id);
    if (!show)
      shows.set(
        m.series_id,
        (show = {
          title: m.series_title,
          type: "tv",
          list: "watched",
          refs: [`crunchyroll:${m.series_id}`],
          episodes: [],
        }),
      );
    const undated = (stamps.get(`${m.series_id}|${e.date_played}`)?.size ?? 0) >= BULK;
    // another dub of one you have, unless it's its newest viewing on another day
    const first = firstOf.get(key(e));
    if (seen.has(key(e))) {
      if (!rewatches || undated || last.get(key(e)) !== e || !first || first.date === date) continue;
      if (finishedLater(first, date, ms)) {
        show.date = date;
        continue;
      }
    }
    seen.add(key(e));
    if (!undated) show.date = date; // latest day
    const episode: NetflixEpisode = {
      season: m.season_number,
      episode: m.episode_number ?? undefined,
      name: e.panel?.title || `Episode ${m.episode_number ?? ""}`.trim(),
      ...(undated ? { undated: true as const } : { date, ...at, ...done1 }),
      airDate: day(m.episode_air_date),
      ...(Number.isInteger(m.sequence_number) && { absolute: m.sequence_number }),
    };
    show.episodes!.push(episode);
    if (!undated && !firstOf.has(key(e))) firstOf.set(key(e), episode);
  }
  return { rows: [...shows.values(), ...films.values()], skipped };
}

/** One entry of Netflix's viewing activity (its AUI API, aui › viewingActivity), the parts that matter */
export type NetflixViewed = {
  movieID?: number;
  date?: number; // ms
  title?: string;
  episodeTitle?: string;
  seasonDescriptor?: string; // "Season 5", "Part 2", "Limited Series"
  series?: number; // a show's id, none for a film
  seriesTitle?: string;
  /** from Netflix's metadata (the extension looks each title up): its real numbers, and whether you finished it */
  season?: number;
  episode?: number;
  finished?: boolean;
};

/**
 * Netflix's viewing activity as the extension reads it (newest first) into rows: a show with the episodes you
 * watched (by name per season, Netflix gives no episode numbers), each the first time you saw it, a film once.
 * The day is your own (`watchDay`), Netflix's ids come along as refs so a confirmed match is remembered.
 */
export function readNetflixHistory(items: NetflixViewed[], rewatches = true): { rows: ImportRow[]; skipped: number } {
  const shows = new Map<number, ImportRow>();
  const films = new Map<number, ImportRow>();
  let skipped = 0;
  // Netflix knows where you stopped last, so "finished" only speaks for a title's newest viewing
  const newest = new Map<number, number>();
  for (const v of items) if (v.movieID) newest.set(v.movieID, Math.max(newest.get(v.movieID) ?? 0, v.date ?? 0));
  for (const v of items.toReversed()) {
    const date = watchDay(v.date);
    const at = v.date ? { at: v.date } : {};
    // `rewatches` off (a first read of everything): each title once, the first time, as before
    const finished = rewatches && v.finished === true && v.movieID && v.date === newest.get(v.movieID);
    // Netflix sometimes sends a name of only spaces: such an entry can't be matched, it's counted as skipped
    const seriesTitle = v.seriesTitle?.trim();
    const title = v.title?.trim();
    // Netflix lists what you only started too: what its metadata says you didn't finish stays out
    if (v.finished === false) {
      skipped++;
      continue;
    }
    if (v.series && seriesTitle) {
      let show = shows.get(v.series);
      if (!show)
        shows.set(
          v.series,
          (show = { title: seriesTitle, type: "tv", list: "watched", refs: [`netflix:${v.series}`], episodes: [] }),
        );
      show.date = date; // latest day
      const season = v.season ?? (v.seasonDescriptor ? seasonOf(v.seasonDescriptor, seriesTitle) : undefined);
      const name = v.episodeTitle?.trim() || title || "";
      const same = (e: { season?: number; episode?: number; name: string }) =>
        e.season === season && (v.episode !== undefined ? e.episode === v.episode : norm(e.name) === norm(name));
      // each episode once, the first time. A later viewing you finished comes along too: it may be a rewatch
      const first = show.episodes!.find(same);
      if (name && (!first || (finished && first.date !== date && !finishedLater(first, date, v.date))))
        show.episodes!.push({
          season,
          ...(v.episode !== undefined && { episode: v.episode }),
          name,
          date,
          ...at,
          ...(finished && { finished: true as const }),
        });
    } else if (v.movieID && title && !v.series) {
      const first = films.get(v.movieID);
      // a film once, and its newest viewing again if you finished it on another day (-id: a key of its own)
      if (!first || (finished && first.date !== date && !finishedLater(first, date, v.date)))
        films.set(first ? -v.movieID : v.movieID, {
          title,
          type: "movie",
          list: "watched",
          date,
          ...at,
          ...(finished && { finished: true as const }),
          refs: [`netflix:${v.movieID}`],
        });
    } else skipped++;
  }
  return { rows: [...shows.values(), ...films.values()], skipped };
}

/** One entry of Crunchyroll's watchlist (content/v2/discover/<account>/watchlist): the next episode of a series on
 * it, or a film */
export type CrunchyrollWatchlistItem = {
  panel?: {
    type?: string; // "episode", "movie"
    title?: string;
    episode_metadata?: { series_id?: string; series_title?: string };
    movie_metadata?: { movie_listing_title?: string };
  };
};

/**
 * Crunchyroll's watchlist into watchlist rows: each series once (its id comes along, a confirmed match is remembered),
 * films by name. What you already watched doesn't land on your watchlist, the import sees to that.
 */
export function readCrunchyrollWatchlist(items: CrunchyrollWatchlistItem[]): ImportRow[] {
  const rows = new Map<string, ImportRow>();
  for (const { panel } of items) {
    const m = panel?.episode_metadata;
    if (panel?.type === "episode" && m?.series_id && m.series_title?.trim())
      rows.set(`s:${m.series_id}`, {
        title: m.series_title.trim(),
        type: "tv",
        list: "watchlist",
        refs: [`crunchyroll:${m.series_id}`],
      });
    const film = (panel?.movie_metadata?.movie_listing_title ?? panel?.title)?.trim();
    if (panel?.type === "movie" && film) rows.set(`f:${norm(film)}`, { title: film, type: "movie", list: "watchlist" });
  }
  return [...rows.values()];
}

/** Netflix's answer for `["mylist", {from, to}, ["title", "releaseYear", "summary"]]` (its Falcor pathEvaluator) */
export type NetflixListAnswer = {
  jsonGraph?: {
    mylist?: Record<string, { $type?: string; value?: unknown }>;
    videos?: Record<
      string,
      { title?: { value?: string }; releaseYear?: { value?: number }; summary?: { value?: { type?: string } } }
    >;
  };
};

/**
 * Netflix's My List into watchlist rows, in the list's order, each with its Netflix id. Past the list's end Netflix
 * answers empty slots, they're skipped. A film keeps its year, a show's `releaseYear` is its latest season's (both
 * One Pieces say 2026), so it's left out: the extension fills in the first season's from Netflix's metadata.
 */
export function readNetflixWatchlist(answer: NetflixListAnswer): ImportRow[] {
  const { mylist = {}, videos = {} } = answer.jsonGraph ?? {};
  const rows: ImportRow[] = [];
  for (const slot of Object.values(mylist)) {
    const id = Array.isArray(slot?.value) && slot.value[0] === "videos" ? String(slot.value[1]) : null;
    const v = id ? videos[id] : undefined;
    const title = v?.title?.value?.trim();
    const type = v?.summary?.value?.type;
    if (!title || (type !== "movie" && type !== "show")) continue;
    const year = type === "movie" ? v?.releaseYear?.value : undefined;
    rows.push({
      title,
      ...(year && { year }),
      type: type === "movie" ? "movie" : "tv",
      list: "watchlist",
      refs: [`netflix:${id}`],
    });
  }
  return rows;
}

/** One card of Prime Video's watchlist (its page data and /api/paginateCollection): a film or a series' season */
export type PrimeWatchlistCard = {
  displayTitle?: string;
  title?: string;
  entityType?: string; // "Movie", "TV Show"
  releaseYear?: string;
  titleID?: string;
};

/**
 * Prime Video's watchlist into watchlist rows: a series once however many of its seasons are on it ("Halo - Season 1",
 * "REACHER (TV) - SEASON 01", "Hunter x Hunter - Staffel 1" are the show), a film with its year. A series' year is
 * its season's, so it's left out.
 */
export function readPrimeWatchlist(cards: PrimeWatchlistCard[]): ImportRow[] {
  const rows = new Map<string, ImportRow>();
  for (const c of cards) {
    const raw = (c.displayTitle ?? c.title)?.trim();
    if (!raw) continue;
    if (c.entityType === "Movie") {
      const { title, year } = primeTitle(raw);
      const y = Number(c.releaseYear) || year;
      if (title)
        rows.set(`f:${norm(title)}`, {
          title,
          ...(y && { year: y }),
          type: "movie",
          list: "watchlist",
          ...(c.titleID && { refs: [`prime:${c.titleID}`] }),
        });
      continue;
    }
    const show = primeTitle(raw.replace(/\s*[-–:]?\s*\b(season|staffel)\s*\d+\s*$/i, "")).title;
    if (show && !rows.has(`s:${norm(show)}`))
      rows.set(`s:${norm(show)}`, { title: show, type: "tv", list: "watchlist" });
  }
  return [...rows.values()];
}

/** One title in Prime Video's own watch history data (the page's watch-history widget and its paging API). */
export type PrimeTitle = {
  titleType?: string; // "movie", "season", "episode"
  time?: number; // ms
  gti?: string;
  title?: { text?: string; href?: string };
  children?: PrimeTitle[];
};

/**
 * What a Prime season page (its JSON scripts, parsed) says about these episodes: `done` = finished (Prime's
 * FeatureFinished, or 85% and more, about where credits start), `started` = stopped earlier. Episodes the page says
 * nothing about are in neither (older viewings lose their progress, a changed page too): they stay as before.
 */
export function primeProgress(pages: unknown[], gtis: string[]) {
  const done = new Set<string>();
  const started = new Set<string>();
  type Playback = { playbackStatus?: string; progress?: number };
  type Actions = Record<string, { primaryActions?: { payload?: { playback?: Playback } }[] }>;
  for (const page of pages) {
    const body = (page as { init?: { preparations?: { body?: Record<string, unknown> } } })?.init?.preparations?.body;
    for (const part of ["atf", "btf"]) {
      const actions = (body?.[part] as { state?: { action?: Record<string, Actions> } })?.state?.action?.[part];
      for (const gti of gtis) {
        const p = actions?.[gti]?.primaryActions?.find((a) => a.payload?.playback)?.payload?.playback;
        if (!p) continue;
        if (p.playbackStatus === "FeatureFinished" || (p.progress ?? 0) >= 0.85) done.add(gti);
        else if (p.playbackStatus === "FeatureInProgress") started.add(gti);
      }
    }
  }
  for (const gti of done) started.delete(gti);
  return { done, started };
}

/**
 * Prime Video's watch history as the extension reads it (days newest first, each with its titles, a season with its
 * episodes as children) into rows, through the same reader as the exporter's CSV.
 */
/**
 * Only what you watched after `since` (ms), for "Read new": a season keeps just its newer episodes. Days come newest
 * first, so the reader can stop paging once a day is older.
 */
export function primeSince<D extends { titles?: PrimeTitle[] }>(days: D[], since: number): D[] {
  return days
    .map((d) => ({
      ...d,
      titles: (d.titles ?? []).flatMap((t) => {
        if (!t.children?.length) return (t.time ?? 0) > since ? [t] : [];
        const children = t.children.filter((e) => (e.time ?? t.time ?? 0) > since);
        return children.length ? [{ ...t, children }] : [];
      }),
    }))
    .filter((d) => d.titles.length);
}

/** `finished`: episode ids Prime says you finished (`primeProgress`), they may count as rewatches */
export function readPrimeHistory(
  days: { titles?: PrimeTitle[] }[],
  finished = new Set<string>(),
): { rows: ImportRow[]; skipped: number } {
  const at = (ms?: number) => watchDay(ms) ?? "";
  // Prime's progress is where you stopped last, so it only speaks for an episode's newest viewing
  const newest = new Map<string, number>();
  for (const e of days.flatMap((d) => (d.titles ?? []).flatMap((t) => t.children ?? [])))
    if (e.gti) newest.set(e.gti, Math.max(newest.get(e.gti) ?? 0, e.time ?? 0));
  const recs = days.flatMap((d) =>
    (d.titles ?? []).flatMap((t) =>
      t.children?.length
        ? t.children.map((e) => ({
            "Date Watched": at(e.time ?? t.time),
            Type: "Series",
            Title: t.title?.text ?? "",
            "Episode Title": e.title?.text ?? "",
            "Global Title Identifier": t.gti ?? "",
            Finished: e.gti && finished.has(e.gti) && (e.time ?? 0) === newest.get(e.gti) ? "1" : "",
            At: String(e.time ?? t.time ?? ""),
          }))
        : [
            {
              "Date Watched": at(t.time),
              Type: t.titleType === "movie" ? "Movie" : "Series",
              Title: t.title?.text ?? "",
              "Episode Title": "",
              "Global Title Identifier": t.gti ?? "",
              At: String(t.time ?? ""),
            },
          ],
    ),
  );
  return readPrime(recs);
}

type TraktIds = { trakt: number; imdb?: string | null };
type TraktTitle = { title: string; year?: number | null; ids: TraktIds };
/** What lib/trakt.ts reads from a public Trakt profile (Trakt's API answers, only the fields used) */
export type TraktLibrary = {
  movies: { last_watched_at?: string | null; movie: TraktTitle }[];
  shows: {
    last_watched_at?: string | null;
    show: TraktTitle;
    seasons?: { number: number; episodes: { number: number; last_watched_at?: string | null }[] }[];
  }[];
  ratings: { rating: number; type: string; movie?: TraktTitle; show?: TraktTitle }[];
  watchlist: { listed_at?: string | null; type: string; movie?: TraktTitle; show?: TraktTitle }[];
};

/**
 * A Trakt profile into rows: watched films, watched shows with every episode you watched (Trakt's numbers, placed by
 * number: the name "S1E5" is only there because a row needs one), ratings (Trakt's 1 to 10) on what you watched, and
 * the watchlist. IMDb ids match exactly, the rest by title and year. `skipped`: watchlist seasons and episodes.
 * ponytail: Trakt's episode numbers are TVDB's, anime TMDB splits differently misses some. Absolute numbers if it bites.
 */
export function readTrakt(lib: TraktLibrary): { rows: ImportRow[]; skipped: number } {
  const scores = new Map(lib.ratings.map((r) => [`${r.type}|${(r.movie ?? r.show)?.ids.trakt}`, r.rating]));
  const at = (s: string | null | undefined) => watchDay(s ? Date.parse(s) : undefined);
  const base = (t: TraktTitle, type: "movie" | "tv") => ({
    title: t.title,
    ...(t.year && { year: t.year }),
    ...(t.ids.imdb && /^tt\d{5,10}$/.test(t.ids.imdb) && { imdbId: t.ids.imdb }),
    type,
  });
  const rows: ImportRow[] = [];
  for (const m of lib.movies)
    rows.push({
      ...base(m.movie, "movie"),
      list: "watched",
      date: at(m.last_watched_at),
      score: scores.get(`movie|${m.movie.ids.trakt}`),
    });
  for (const s of lib.shows) {
    const episodes = (s.seasons ?? []).flatMap((season) =>
      season.episodes.map((e) => ({
        season: season.number,
        episode: e.number,
        name: `S${season.number}E${e.number}`,
        date: at(e.last_watched_at),
      })),
    );
    if (!episodes.length) continue;
    rows.push({
      ...base(s.show, "tv"),
      list: "watched",
      date: at(s.last_watched_at),
      score: scores.get(`show|${s.show.ids.trakt}`),
      episodes,
    });
  }
  let skipped = 0;
  for (const w of lib.watchlist) {
    const t = w.type === "movie" ? w.movie : w.type === "show" ? w.show : undefined;
    if (!t) {
      skipped++;
      continue;
    }
    rows.push({ ...base(t, w.type === "movie" ? "movie" : "tv"), list: "watchlist", date: at(w.listed_at) });
  }
  return { rows, skipped };
}

// brackets don't count: Netflix "The Freelancer (No. 145)" is TMDB "The Freelancer"
const loose = (s: string) => norm(s.replace(/\([^)]*\)/g, " "));

/**
 * Netflix episodes to TMDB numbers by name: in the season the file names, then in any season (Netflix "Part 2" can be
 * TMDB season 1). Then the number (Prime Video gives one, "Episode 5" names one) in that season. A name after an arc
 * label counts too. Unknown names are counted as missed.
 * ponytail: exact names only. Anime arcs ("Dragon's Judgement") and renamed episodes miss, fuzzy matching if it matters.
 */
export function placeEpisodes<A extends { season: number; episode: number; name: string; airDate?: string }>(
  episodes: NetflixEpisode[],
  aired: A[],
): { placed: (A & { date?: string; undated?: true; finished?: true; at?: number })[]; missed: number } {
  const names = new Map(aired.map((a) => [a, loose(a.name)])); // once, not per lookup
  // in airing order without specials: where an absolute number lands
  const regular = aired.filter((a) => a.season > 0).toSorted((x, y) => x.season - y.season || x.episode - y.episode);
  const placed: (A & { date?: string; undated?: true; finished?: true; at?: number })[] = [];
  let missed = 0;
  for (const e of episodes) {
    // the air date first, if exactly one episode aired that day (or, across time zones, within a day)
    const near = (days: number) =>
      e.airDate
        ? aired.filter(
            (a) => a.airDate && Math.abs(Date.parse(a.airDate) - Date.parse(e.airDate!)) <= days * 86_400_000,
          )
        : [];
    const dated = [near(0), near(1)].find((l) => l.length === 1)?.[0];
    const n = loose(e.name);
    // an arc instead of a season ("Dragon's Judgement: The Ten Commandments"): the name after it counts too
    const tail = e.season === undefined ? loose(e.name.split(": ").slice(1).join(": ")) : "";
    const same = (a: A) => names.get(a) === n || (!!tail && names.get(a) === tail);
    const num = e.episode ?? Number(/^episode (\d+)$/.exec(n)?.[1] ?? NaN);
    const hit =
      dated ??
      aired.find((a) => a.season === e.season && same(a)) ??
      aired.find(same) ??
      (e.season !== undefined ? aired.find((a) => a.season === e.season && a.episode === num) : undefined) ??
      (e.absolute ? regular[e.absolute - 1] : undefined);
    if (hit)
      placed.push({
        ...hit,
        date: e.date,
        ...(e.undated && { undated: true as const }),
        ...(e.at && { at: e.at }),
        ...(e.finished && { finished: true as const }),
      });
    else missed++;
  }
  return { placed, missed };
}

/** Lowercase, no accents, no punctuation: "Amélie" and "Amelie", "Se7en" and "Se7en." compare equal. */
export function norm(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export type Hit = { id: number; title: string; originalTitle?: string; year?: number };

/**
 * Which search hit is the title in the file: the one with the same title and year (±1, Letterboxd sometimes has the
 * festival year). One clear match: that hit. Several, or a year that fits none: up to 3 candidates to pick from.
 */
export function pickMatch<H extends Hit>(
  row: Pick<ImportRow, "title" | "year">,
  hits: H[],
): { match: H } | { candidates: H[] } {
  const t = norm(row.title);
  const same = hits.filter((h) => norm(h.title) === t || (h.originalTitle && norm(h.originalTitle) === t));
  const pool = same.length ? same : hits;
  if (row.year) {
    const exact = pool.filter((h) => h.year === row.year);
    if (exact.length === 1 && same.length) return { match: exact[0] };
    const near = pool.filter((h) => h.year && Math.abs(h.year - row.year!) <= 1);
    if (near.length === 1 && same.length) return { match: near[0] };
  } else if (same.length === 1) return { match: same[0] };
  return { candidates: pool.slice(0, 3) };
}

/**
 * How much of an import you watched each month, oldest first, every month in between included (an empty month is
 * a gap in the import screen's bars). Films count once, a series once per episode with its own day. Watchlist rows
 * and rows without a day are left out.
 */
export function watchMonths(rows: ImportRow[]): { month: string; count: number }[] {
  const counts = new Map<string, number>();
  const add = (d?: string) => d && counts.set(d.slice(0, 7), (counts.get(d.slice(0, 7)) ?? 0) + 1);
  for (const r of rows) {
    if (r.list !== "watched") continue;
    // an undated episode (a season marked at once) has no month of its own
    if (r.episodes) r.episodes.forEach((e) => !e.undated && add(e.date ?? r.date));
    else add(r.date);
  }
  const keys = [...counts.keys()].sort();
  if (!keys.length) return [];
  const out: { month: string; count: number }[] = [];
  let [y, m] = keys[0].split("-").map(Number);
  for (let key = keys[0]; key <= keys[keys.length - 1];) {
    out.push({ month: key, count: counts.get(key) ?? 0 });
    if (++m > 12) {
      m = 1;
      y++;
    }
    key = `${y}-${String(m).padStart(2, "0")}`;
  }
  return out;
}

// --- the extension's readers: a site whose data changed shape says so ("needs an update") instead of importing nothing

/** A site answered in a shape its reader doesn't know: the reader needs an update, not your sign-in */
export class Outdated extends Error {
  constructor(readonly detail: string) {
    super(`This reader needs an update (${detail}). Nothing was changed.`);
  }
}

/**
 * A read where not one entry could be read, from at least 5 (a few odd ones are normal: Crunchyroll's gone dubs,
 * Netflix's nameless entries): the site's entries changed shape.
 * ponytail: catches all of a site's entries breaking, not one field of some, the parser tests catch that.
 */
export function checkRead<R extends { rows: unknown[]; skipped: number }>(read: R): R {
  if (!read.rows.length && read.skipped >= 5) throw new Outdated(`none of ${read.skipped} entries could be read`);
  return read;
}

/** Prime's watch-history widget somewhere inside its page data (its place moves: props.widgets, init.preparations…) */
export function primeWidget(o: unknown, seen = new Set<object>()): PrimeWidget | null {
  if (!o || typeof o !== "object" || seen.has(o)) return null;
  seen.add(o);
  if ((o as PrimeWidget).widgetType === "watch-history") return o as PrimeWidget;
  for (const v of Object.values(o)) {
    const hit = primeWidget(v, seen);
    if (hit) return hit;
  }
  return null;
}
export type PrimeWidget = {
  widgetType?: string;
  content?: { content?: { titles?: { date?: string; titles?: PrimeTitle[] }[]; nextToken?: string } };
};

/** One page of Netflix's viewing activity out of its AUI answer */
export function netflixPage(answer: unknown): { vhSize?: number; viewedItems?: NetflixViewed[] } {
  const activity = (
    answer as {
      jsonGraph?: { aui?: { viewingActivity?: { value?: { vhSize?: number; viewedItems?: NetflixViewed[] } } } };
    } | null
  )?.jsonGraph?.aui?.viewingActivity;
  // no viewingActivity = Netflix moved it. One without a value is an empty history (a new profile)
  const value = activity?.value ?? {};
  if (!activity || (value.viewedItems && !Array.isArray(value.viewedItems)))
    throw new Outdated("Netflix's viewing activity has no list");
  return value;
}

/** One page of Crunchyroll's watch history */
export function crunchyrollPage(answer: unknown): { data: CrunchyrollEntry[]; meta?: { next_page?: string } } {
  const page = answer as { data?: unknown; meta?: { next_page?: string } } | null;
  if (!Array.isArray(page?.data)) throw new Outdated("Crunchyroll's watch history has no list");
  return page as { data: CrunchyrollEntry[]; meta?: { next_page?: string } };
}
