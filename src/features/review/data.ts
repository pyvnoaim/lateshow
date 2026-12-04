import "server-only";
import { getYearPlays } from "@/lib/library/queries";
import { getLanguage } from "@/lib/region";
import { getTitle } from "@/lib/tmdb";
import { buildReview, reviewYear, type Review, type TopShow } from "./review";

/** Fewer plays than this and there's no story to tell yet. */
const MIN_PLAYS = 30;

export type LateReview = Omit<Review, "top"> & {
  top: (TopShow & { since: number | null; seasons: number | null })[];
};

/**
 * This user's Late Review for the year it looks back on (December and January), with what TMDB knows about the top
 * five: the year each started and how many seasons it has. Null outside those months or with too little watched.
 */
export async function getLateReview(userId: string, now = new Date()): Promise<LateReview | null> {
  const year = reviewYear(now);
  if (year === null) return null;
  const review = buildReview(await getYearPlays(userId, year), year);
  if (review.plays < MIN_PLAYS) return null;
  const lang = await getLanguage();
  const titles = await Promise.all(review.top.map((t) => getTitle("tv", String(t.tmdbId), lang).catch(() => null)));
  return {
    ...review,
    top: review.top.map((t, i) => ({
      ...t,
      since: Number(titles[i]?.first_air_date?.slice(0, 4)) || null,
      seasons: titles[i]?.number_of_seasons ?? null,
    })),
  };
}
