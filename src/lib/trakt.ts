import "server-only";
import { env } from "./env";
import type { TraktLibrary } from "./library/importing";

/** A Trakt answer a person should read: no such user, a private profile, Trakt down */
export class TraktError extends Error {}

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`https://api.trakt.tv${path}`, {
    headers: {
      "content-type": "application/json",
      "trakt-api-version": "2",
      "trakt-api-key": env("trakt").TRAKT_CLIENT_ID,
      "user-agent": "Lateshow",
    },
    signal: AbortSignal.timeout(30_000),
  });
  if (res.status === 404) throw new TraktError("No Trakt profile by that name.");
  if (res.status === 401 || res.status === 403)
    throw new TraktError("That Trakt profile is private. Make it public in Trakt, import, then switch it back.");
  if (!res.ok) throw new TraktError("Trakt didn't answer. Try again in a bit.");
  return (await res.json()) as T;
}

/** Everything a public Trakt profile shows: watched films and shows (with episodes), ratings, watchlist. Unpaged = all. */
export async function getTraktLibrary(user: string): Promise<TraktLibrary> {
  const u = `/users/${encodeURIComponent(user)}`;
  const [movies, shows, ratings, watchlist] = await Promise.all([
    get<TraktLibrary["movies"]>(`${u}/watched/movies`),
    get<TraktLibrary["shows"]>(`${u}/watched/shows`),
    get<TraktLibrary["ratings"]>(`${u}/ratings`),
    get<TraktLibrary["watchlist"]>(`${u}/watchlist`),
  ]);
  return { movies, shows, ratings, watchlist };
}
