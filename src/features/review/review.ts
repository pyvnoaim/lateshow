import { watchDay } from "@/lib/library/importing";

/** One viewing of the year (a first watch or a rewatch), as `plays` gives it. */
export type Play = {
  mediaType: "movie" | "tv";
  tmdbId: number;
  season: number;
  episode: number;
  title: string;
  posterPath: string | null;
  minutes: number;
  watchedAt: Date | null;
  via: string | null;
  importId: string | null;
};

export type TopShow = {
  tmdbId: number;
  title: string;
  posterPath: string | null;
  episodes: number;
  minutes: number;
};

export type Review = {
  year: number;
  plays: number;
  episodes: number;
  films: number;
  shows: number;
  minutes: number;
  nights: number;
  top: TopShow[];
  /** the show of the year (top[0]) through the year: first and last day, each season's span, its busiest day */
  show: {
    from: string;
    to: string;
    days: number;
    seasons: { season: number; from: string; to: string }[];
    peak: { date: string; episodes: number };
  } | null;
  /** plays per month, Jan to Dec */
  months: number[];
  binge: {
    date: string;
    tmdbId: number;
    title: string;
    posterPath: string | null;
    season: number;
    from: number;
    to: number;
    episodes: number;
    minutes: number;
  } | null;
  streak: { days: number; from: string; to: string };
};

const DAY = 86_400_000;
const dayMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
export const daysBetween = (a: string, b: string) => Math.round((dayMs(b) - dayMs(a)) / DAY) + 1;

/**
 * Marked by hand in one go ("Mark season watched" on the title page): no import, no extension, and several rows with the
 * very same time. They count for hours and shows, but not for days: the day is when you clicked, not when you watched.
 * Imports put everything at noon too, so they're told apart by their import id.
 */
function batchTimes(plays: Play[]) {
  const n = new Map<number, number>();
  for (const p of plays) {
    if (p.importId || p.via || !p.watchedAt) continue;
    const t = p.watchedAt.getTime();
    n.set(t, (n.get(t) ?? 0) + 1);
  }
  return new Set([...n].filter(([, c]) => c >= 3).map(([t]) => t));
}

/** Late Review: the whole year read from its plays. Pure, the page adds TMDB facts (years, seasons) on top. */
export function buildReview(all: Play[], year: number): Review {
  const plays = all.filter((p) => p.watchedAt && watchDay(p.watchedAt.getTime())?.startsWith(`${year}-`));
  const batch = batchTimes(plays);
  const dated = plays
    .filter((p) => !batch.has(p.watchedAt!.getTime()))
    .map((p) => ({ ...p, day: watchDay(p.watchedAt!.getTime())! }));

  const films = plays.filter((p) => p.mediaType === "movie").length;
  const minutes = plays.reduce((s, p) => s + p.minutes, 0);

  // shows by episodes watched this year, then by time
  const byShow = new Map<number, TopShow>();
  for (const p of plays) {
    if (p.mediaType !== "tv") continue;
    const s = byShow.get(p.tmdbId) ?? {
      tmdbId: p.tmdbId,
      title: p.title,
      posterPath: p.posterPath,
      episodes: 0,
      minutes: 0,
    };
    s.episodes++;
    s.minutes += p.minutes;
    byShow.set(p.tmdbId, s);
  }
  const top = [...byShow.values()].sort((a, b) => b.episodes - a.episodes || b.minutes - a.minutes).slice(0, 5);

  const days = new Map<string, typeof dated>();
  for (const p of dated) days.set(p.day, [...(days.get(p.day) ?? []), p]);

  const months = Array.from({ length: 12 }, () => 0);
  for (const p of dated) months[Number(p.day.slice(5, 7)) - 1]++;

  let show: Review["show"] = null;
  const first = top[0] && dated.filter((p) => p.mediaType === "tv" && p.tmdbId === top[0].tmdbId);
  if (first?.length) {
    const sorted = first.map((p) => p.day).sort();
    const seasons = new Map<number, { season: number; from: string; to: string }>();
    const perDay = new Map<string, number>();
    for (const p of first) {
      const s = seasons.get(p.season) ?? { season: p.season, from: p.day, to: p.day };
      if (p.day < s.from) s.from = p.day;
      if (p.day > s.to) s.to = p.day;
      seasons.set(p.season, s);
      perDay.set(p.day, (perDay.get(p.day) ?? 0) + 1);
    }
    const [peakDay, peakN] = [...perDay].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0];
    show = {
      from: sorted[0],
      to: sorted.at(-1)!,
      days: daysBetween(sorted[0], sorted.at(-1)!),
      seasons: [...seasons.values()].sort((a, b) => a.season - b.season),
      peak: { date: peakDay, episodes: peakN },
    };
  }

  // the most episodes of one show in one season on one day, each episode once
  let binge: Review["binge"] = null;
  for (const [date, ps] of days) {
    const runs = new Map<string, Map<number, (typeof ps)[number]>>();
    for (const p of ps) {
      if (p.mediaType !== "tv") continue;
      const key = `${p.tmdbId}-${p.season}`;
      const eps = runs.get(key) ?? new Map();
      eps.set(p.episode, p);
      runs.set(key, eps);
    }
    for (const run of runs.values()) {
      if (binge && run.size <= binge.episodes) continue;
      const eps = [...run.values()].sort((a, b) => a.episode - b.episode);
      binge = {
        date,
        tmdbId: eps[0].tmdbId,
        title: eps[0].title,
        posterPath: eps[0].posterPath,
        season: eps[0].season,
        from: eps[0].episode,
        to: eps.at(-1)!.episode,
        episodes: eps.length,
        minutes: eps.reduce((s, p) => s + p.minutes, 0),
      };
    }
  }

  const sortedDays = [...days.keys()].sort();
  let streak = { days: 0, from: "", to: "" };
  let start = 0;
  sortedDays.forEach((d, i) => {
    if (i > 0 && dayMs(d) - dayMs(sortedDays[i - 1]) !== DAY) start = i;
    if (i - start + 1 > streak.days) streak = { days: i - start + 1, from: sortedDays[start], to: d };
  });

  return {
    year,
    plays: plays.length,
    episodes: plays.length - films,
    films,
    shows: byShow.size,
    minutes,
    nights: days.size,
    top,
    show,
    months,
    binge: binge && binge.episodes >= 3 ? binge : null,
    streak,
  };
}

/** The year Late Review looks back on: in December this one, in January the one before. Null the rest of the year. */
export function reviewYear(now: Date): number | null {
  const m = now.getMonth();
  if (m === 11) return now.getFullYear();
  if (m === 0) return now.getFullYear() - 1;
  return null;
}

const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
export const words = (n: number) => WORDS[n] ?? String(n);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
/** "July 28" */
export const dayName = (d: string) => `${MONTHS[Number(d.slice(5, 7)) - 1]} ${Number(d.slice(8, 10))}`;

/**
 * The show of the year in one line: "All eight seasons in 67 days.", "Two seasons in 9 days.", "Season 3 in one day."
 * `total` is how many seasons the show has (TMDB, specials not counted), null when unknown. Specials (season 0) aren't
 * a season here either.
 */
export function seasonLine(show: NonNullable<Review["show"]>, total: number | null) {
  const seasons = show.seasons.filter((s) => s.season > 0);
  const n = seasons.length;
  const span = show.days === 1 ? "one day" : `${show.days} days`;
  if (n <= 1) return seasons[0] ? `Season ${seasons[0].season} in ${span}.` : `Specials in ${span}.`;
  if (total === n) return `All ${words(n)} seasons in ${span}.`;
  return `${cap(words(n))} seasons in ${span}.`;
}

/** The season that took most of the time, when one clearly did: "Season 5 took 36 of them." */
export function slowSeason(show: NonNullable<Review["show"]>) {
  if (show.seasons.length < 3) return null;
  const [slow] = show.seasons
    .map((s) => ({ season: s.season, days: daysBetween(s.from, s.to) }))
    .sort((a, b) => b.days - a.days);
  return slow.days * 2 >= show.days
    ? { season: slow.season, line: `Season ${slow.season} took ${slow.days} of them.` }
    : null;
}

/** Peak month and, when one nearly went dark, the quietest: only months that are over (or this one). */
export function monthStory(months: number[], upTo: number) {
  const past = months.slice(0, upTo + 1).map((n, i) => ({ n, i }));
  const peak = past.reduce((a, b) => (b.n > a.n ? b : a));
  const low = past.slice(0, upTo).reduce((a, b) => (b.n < a.n ? b : a), past[0]);
  return {
    peak: peak.i,
    title: `${MONTHS[peak.i]} was your peak`,
    line: `${peak.n} plays in one month.`,
    low:
      low.i !== peak.i && low.n * 3 < peak.n
        ? low.n === 0
          ? `${MONTHS[low.i]} went dark.`
          : `${MONTHS[low.i]} almost went dark with ${low.n}.`
        : null,
  };
}
