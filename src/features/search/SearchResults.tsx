import Link from "next/link";
import { PosterLink } from "@/components/PosterLink";
import { PosterGrid } from "@/components/ui/PosterGrid";
import { SegmentedTabs } from "@/components/ui/SegmentedTabs";
import { getRegion } from "@/lib/region";
import { getBrowseTitles, getServiceChoices, getTrending, searchTitles } from "@/lib/tmdb";
import { getMyServiceIds } from "@/lib/settings/queries";
import { ServicePicker } from "./ServicePicker";
import { buttonStyles } from "@/components/ui/button";
import {
  filterCards,
  GENRES,
  MAX_MORE,
  PER_STEP,
  readSearch,
  searchHref,
  serviceSlug,
  type SearchParams,
  type SearchState,
} from "./filters";

/**
 * /search: with a query, results narrowed by type and genre. Without one, browse a genre and/or a service's library:
 * popular titles you can stream in your country. State lives in the URL.
 */
export async function SearchResults({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const s = readSearch(await searchParams);
  const region = await getRegion();
  const [choices, mine] = await Promise.all([
    s.q ? [] : getServiceChoices(region.code).catch(() => []),
    s.q ? ([] as number[]) : getMyServiceIds(),
  ]);
  // one per slug (TMDB has "AllesKino" and "Alleskino"), yours first, then the country's most important
  const bySlug = new Map<string, (typeof choices)[number]>();
  for (const c of choices) {
    const had = bySlug.get(serviceSlug(c.name));
    if (had) had.ids = [...new Set([...had.ids, ...c.ids])];
    else bySlug.set(serviceSlug(c.name), { ...c, ids: [...c.ids] });
  }
  const services = [...bySlug.values()].toSorted(
    (a, b) => Number(b.ids.some((i) => mine.includes(i))) - Number(a.ids.some((i) => mine.includes(i))),
  );
  const service = services.find((c) => serviceSlug(c.name) === s.service) ?? null;
  const cards = s.q
    ? filterCards(await searchTitles(s.q, region.lang), s.type, s.genre)
    : await browseTitles(s, service?.ids ?? [], region.code, region.lang);
  const filtered = s.type !== "all" || s.genre !== null || service !== null;
  // a full page means TMDB likely has more: offer the next 24 (in the URL, so back and links keep it)
  const more = !s.q && cards.length === s.more * PER_STEP && s.more < MAX_MORE;

  return (
    <>
      <div className="flex flex-col gap-4">
        <h1 className="text-section font-bold">
          {s.q ? (
            <>Results for &ldquo;{s.q}&rdquo;</>
          ) : service ? (
            [s.genre?.label, service.name].filter(Boolean).join(" on ")
          ) : s.genre ? (
            s.genre.label
          ) : (
            "Browse"
          )}
        </h1>
        {!s.q && (
          <p className="text-body text-muted">
            {service
              ? `Popular on ${service.name} in ${region.name}.`
              : s.genre
                ? `Popular on a subscription in ${region.name}.`
                : "Trending this week. Pick a genre or a service, or type a title above."}
          </p>
        )}
        {!s.q && services.length > 0 && (
          <ServicePicker
            value={service ? serviceSlug(service.name) : "any"}
            options={[
              { value: "any", label: "Any service", href: searchHref(s, { service: null }) },
              ...services.map((c) => ({
                value: serviceSlug(c.name),
                label: c.name,
                href: searchHref(s, { service: serviceSlug(c.name) }),
              })),
            ]}
          />
        )}
        <Filters s={s} />
      </div>
      {cards.length === 0 ? (
        <p className="text-body text-muted">
          {s.q ? (
            <>
              Nothing found for &ldquo;{s.q}&rdquo;{filtered && " with these filters"}.
            </>
          ) : (
            "Nothing here right now."
          )}
          {filtered && (
            <>
              {" "}
              <Link
                href={searchHref(s, { type: "all", genre: null, service: null })}
                className="text-fg hover:underline"
              >
                Clear filters
              </Link>
            </>
          )}
        </p>
      ) : (
        <PosterGrid>
          {cards.map((c, i) => (
            <PosterLink key={`${c.media_type}-${c.id}`} card={c} index={i % PER_STEP} morph={false} eager={i < 12} />
          ))}
        </PosterGrid>
      )}
      {more && (
        <div className="flex justify-center">
          <Link href={searchHref(s, { more: s.more + 1 })} scroll={false} className={buttonStyles("glass", "md")}>
            Show more
          </Link>
        </div>
      )}
    </>
  );
}

function Filters({ s }: { s: SearchState }) {
  return (
    <div className="flex flex-col">
      <SegmentedTabs
        label="Movies or series"
        items={(
          [
            ["all", "All"],
            ["movie", "Movies"],
            ["tv", "Series"],
          ] as const
        ).map(([type, label]) => ({ key: type, label, active: s.type === type, href: searchHref(s, { type }) }))}
      />
      <SegmentedTabs
        label="Genre"
        swipe
        items={[
          { key: "any", label: "Any genre", active: s.genre === null, href: searchHref(s, { genre: null }) },
          ...GENRES.map((g) => ({
            key: g.slug,
            label: g.label,
            active: s.genre === g,
            href: searchHref(s, { genre: g }),
          })),
        ]}
      />
    </div>
  );
}

/**
 * The first `more` steps of 24 titles: trending, or popular in a genre and/or on a service. Such a page gives 20 movies and 20 series,
 * trending 20 in all (people included, filtered out), deduped (a title can sit on two pages while popularity moves).
 */
async function browseTitles(s: SearchState, services: number[], country: string, lang: string) {
  const want = s.more * PER_STEP;
  const genre = s.genre;
  const discover = genre !== null || services.length > 0;
  // 20 per kind and page, only the kinds this genre has (Horror has no series genre on TMDB)
  const kinds = (["movie", "tv"] as const).filter((k) => (s.type === "all" || s.type === k) && genre?.[k] !== null);
  // ponytail: trending keeps about 14 of its 20 once people and doubles are out, so count on 12
  const perPage = discover ? Math.max(kinds.length, 1) * 20 : 12;
  const pages = Math.ceil(want / perPage) + 1;
  const all = await Promise.all(
    Array.from({ length: pages }, (_, i) =>
      (discover
        ? getBrowseTitles(s.type, genre, country, services, i + 1, lang)
        : getTrending(s.type, i + 1, lang)
      ).catch(() => []),
    ),
  );
  const seen = new Set<string>();
  return all
    .flat()
    .filter((c) => {
      const k = `${c.media_type}-${c.id}`;
      return seen.has(k) ? false : (seen.add(k), true);
    })
    .slice(0, want);
}
