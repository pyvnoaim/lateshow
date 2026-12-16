import { describe, expect, it } from "vitest";
import { buildReview, monthStory, reviewYear, seasonLine, slowSeason, type Play } from "./review";

const play = (over: Partial<Play> & { at: string }): Play => ({
  mediaType: "tv",
  tmdbId: 1,
  season: 1,
  episode: 1,
  title: "House",
  posterPath: null,
  minutes: 40,
  via: null,
  importId: "imp",
  ...over,
  watchedAt: new Date(over.at),
});

describe("buildReview", () => {
  it("counts the year, its shows and its days", () => {
    const r = buildReview(
      [
        play({ at: "2026-07-28T20:00:00", episode: 1 }),
        play({ at: "2026-07-28T21:00:00", episode: 2 }),
        play({ at: "2026-07-29T20:00:00", episode: 3 }),
        play({ at: "2026-08-02T20:00:00", season: 2, episode: 1 }),
        play({ at: "2026-07-30T20:00:00", tmdbId: 2, title: "Suits" }),
        play({ at: "2026-07-31T20:00:00", mediaType: "movie", tmdbId: 9, title: "Heat", minutes: 170 }),
        play({ at: "2025-12-31T20:00:00", tmdbId: 3, title: "Last year" }),
      ],
      2026,
    );
    expect(r).toMatchObject({ plays: 6, episodes: 5, films: 1, shows: 2, minutes: 370, nights: 5 });
    expect(r.top.map((t) => [t.title, t.episodes])).toEqual([
      ["House", 4],
      ["Suits", 1],
    ]);
    expect(r.show).toMatchObject({
      from: "2026-07-28",
      to: "2026-08-02",
      days: 6,
      seasons: [
        { season: 1, from: "2026-07-28", to: "2026-07-29" },
        { season: 2, from: "2026-08-02", to: "2026-08-02" },
      ],
      peak: { date: "2026-07-28", episodes: 2 },
    });
    expect(r.streak).toEqual({ days: 4, from: "2026-07-28", to: "2026-07-31" });
    expect(r.months[6]).toBe(5);
    expect(r.binge).toBeNull(); // 2 in a day isn't a binge
  });

  it("finds the binge, and an episode after midnight belongs to the night before", () => {
    const eps = [1, 2, 3, 4].map((e, i) =>
      play({ at: `2026-04-24T${20 + i}:00:00`, tmdbId: 5, title: "The Mentalist", season: 3, episode: e }),
    );
    const late = play({ at: "2026-04-25T01:30:00", tmdbId: 5, title: "The Mentalist", season: 3, episode: 5 });
    const r = buildReview([...eps, late], 2026);
    expect(r.binge).toMatchObject({
      date: "2026-04-24",
      title: "The Mentalist",
      season: 3,
      from: 1,
      to: 5,
      episodes: 5,
    });
    expect(r.nights).toBe(1);
  });

  it("keeps a binge inside one season and counts a rewatched episode once", () => {
    const at = (h: number) => `2026-04-24T${h}:00:00`;
    const r = buildReview(
      [
        play({ at: at(18), season: 1, episode: 9 }),
        play({ at: at(19), season: 1, episode: 10 }),
        play({ at: at(20), season: 2, episode: 1 }),
        play({ at: at(21), season: 2, episode: 2 }),
        play({ at: at(22), season: 2, episode: 3 }),
        play({ at: at(23), season: 2, episode: 3 }),
      ],
      2026,
    );
    expect(r.binge).toMatchObject({ season: 2, from: 1, to: 3, episodes: 3 });
  });

  it("leaves a season marked by hand in one click out of the days, but keeps its hours", () => {
    const click = "2026-11-11T09:49:16";
    const marked = [1, 2, 3, 4].map((e) =>
      play({ at: click, tmdbId: 7, title: "Breaking Bad", episode: e, importId: null }),
    );
    const r = buildReview([...marked, play({ at: "2026-11-12T20:00:00" })], 2026);
    expect(r.minutes).toBe(200);
    expect(r.nights).toBe(1);
    expect(r.binge).toBeNull();
    expect(r.top[0].title).toBe("Breaking Bad");
    expect(r.show).toBeNull(); // its days are unknown
  });
});

describe("reviewYear", () => {
  it("is this year in December, last year in January, else none", () => {
    expect(reviewYear(new Date("2026-12-04"))).toBe(2026);
    expect(reviewYear(new Date("2027-01-20"))).toBe(2026);
    expect(reviewYear(new Date("2026-06-01"))).toBeNull();
  });
});

describe("copy", () => {
  const show = (seasons: [number, string, string][], days: number) => ({
    from: seasons[0][1],
    to: seasons.at(-1)![2],
    days,
    seasons: seasons.map(([season, from, to]) => ({ season, from, to })),
    peak: { date: seasons[0][1], episodes: 1 },
  });
  it("says all seasons only when it was all of them", () => {
    const s = show(
      [
        [1, "2026-07-28", "2026-08-02"],
        [2, "2026-08-02", "2026-08-09"],
        [3, "2026-08-16", "2026-09-21"],
      ],
      56,
    );
    expect(seasonLine(s, 3)).toBe("All three seasons in 56 days.");
    expect(seasonLine(s, 8)).toBe("Three seasons in 56 days.");
    expect(slowSeason(s)?.line).toBe("Season 3 took 37 of them.");
    expect(seasonLine(show([[3, "2026-04-24", "2026-04-24"]], 1), 8)).toBe("Season 3 in one day.");
    const withSpecials = show(
      [
        [0, "2026-07-01", "2026-07-01"],
        [1, "2026-07-02", "2026-07-05"],
        [2, "2026-07-06", "2026-07-09"],
      ],
      9,
    );
    expect(seasonLine(withSpecials, 2)).toBe("All two seasons in 9 days.");
  });
  it("tells the peak month and a dark one, never a month still to come", () => {
    const m = [75, 114, 21, 161, 174, 117, 101, 140, 138, 120, 57, 3];
    expect(monthStory(m, 11)).toEqual({
      peak: 4,
      title: "May was your peak",
      line: "174 plays in one month.",
      low: "March almost went dark with 21.",
    });
  });
  it("a month with nothing went dark, not almost", () => {
    expect(monthStory([2, 0, 8, 1], 3).low).toBe("February went dark.");
  });
});
