import "server-only";
import { cache } from "react";
import { getYearPlays } from "@/lib/library/queries";
import { getLanguage } from "@/lib/region";
import { getTitle, pickLogo } from "@/lib/tmdb";
import { buildReview, reviewYear, type Review, type TopShow } from "./review";

/** Fewer plays, or fewer nights with a known day, and there's no story to tell yet. */
const MIN_PLAYS = 30;
const MIN_NIGHTS = 5;

export type LateReview = Omit<Review, "top"> & {
  top: (TopShow & {
    since: number | null;
    seasons: number | null;
    backdropPath: string | null;
    logo: ReturnType<typeof pickLogo>;
  })[];
};

/**
 * This user's Late Review for the year it looks back on (December and January), with what TMDB knows about the top
 * five: the year each started and how many seasons it has. Null outside those months, with too little watched, or with
 * no show at all (a year of films has no show of the year). Once per request: Home and the page share it.
 */
export const getLateReview = cache(async (userId: string): Promise<LateReview | null> => {
  const now = new Date();
  const year = reviewYear(now);
  if (year === null) return null;
  const review = buildReview(await getYearPlays(userId, year), year);
  if (review.plays < MIN_PLAYS || review.nights < MIN_NIGHTS || review.top.length === 0) return null;
  const lang = await getLanguage();
  const titles = await Promise.all(review.top.map((t) => getTitle("tv", String(t.tmdbId), lang).catch(() => null)));
  return {
    ...review,
    top: review.top.map((t, i) => ({
      ...t,
      since: Number(titles[i]?.first_air_date?.slice(0, 4)) || null,
      seasons: titles[i]?.number_of_seasons ?? null,
      backdropPath: titles[i]?.backdrop_path ?? null,
      logo: titles[i] ? pickLogo(titles[i], lang) : null,
    })),
  };
});
