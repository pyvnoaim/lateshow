import Image from "next/image";
import type { ReactNode } from "react";
import { TmdbImage } from "@/components/TmdbImage";
import { buttonStyles } from "@/components/ui/button";
import { img } from "@/lib/tmdb";
import type { LateReview } from "./data";
import { MONTHS, dayName, monthStory, seasonLine, slowSeason } from "./review";

const n = (x: number) => x.toLocaleString("en-US");
const hours = (min: number) => Math.round(min / 60);

const label = "text-label font-semibold text-accent lg:text-body";
const title = "text-review leading-display font-extrabold tracking-display text-balance lg:text-hero";
const line = "text-logo leading-snug font-semibold tracking-tight text-fg/85 text-balance lg:text-section";
const foot = "text-label leading-normal text-muted text-pretty lg:text-body";

/** A poster bled into the slide: across the top on a phone, down the left on a desktop, fading into black. */
function Bleed({ path }: { path: string | null }) {
  if (!path) return null;
  return (
    <div aria-hidden className="absolute inset-x-0 top-0 h-3/5 lg:inset-y-0 lg:right-auto lg:h-full lg:w-5/12">
      {/* wider than the phone, so the poster grows past its top edge and its own logo (often at the top) is cut off */}
      <div className="absolute -inset-x-1/8 inset-y-0 overflow-hidden lg:inset-x-0">
        <TmdbImage
          src={img(path, "w780")!}
          lowSrc={img(path, "w92")!}
          alt=""
          sizes="(min-width: 1024px) 42vw, 100vw"
          eager
        />
      </div>
      <div className="absolute inset-0 bg-linear-to-b from-transparent from-30% via-bg/90 via-75% to-bg lg:bg-linear-to-r lg:via-bg/60 lg:via-70%" />
      <div className="absolute inset-x-0 bottom-0 hidden h-1/3 bg-linear-to-t from-bg to-transparent lg:block" />
      <div className="absolute inset-x-0 top-0 h-36 bg-linear-to-b from-bg to-transparent" />
    </div>
  );
}

/** Text at the foot of a phone slide, beside the poster on a desktop. */
function Beside({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex h-full flex-col justify-end px-6 pb-14 lg:grid lg:grid-cols-12 lg:items-center lg:px-12 lg:pb-0">
      <div className="flex flex-col gap-6 lg:col-span-6 lg:col-start-6 lg:gap-8">{children}</div>
    </div>
  );
}

function Heading({ kicker, children, sub }: { kicker: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 lg:gap-3">
      <p className={label}>{kicker}</p>
      <h1 className={title}>{children}</h1>
      {sub && <p className={line}>{sub}</p>}
    </div>
  );
}

function ColdOpen({ r }: { r: LateReview }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-7 px-8 text-center review-glow">
      <Image src="/icon.svg" alt="" width={104} height={104} unoptimized className="lg:size-32" />
      <div className="flex flex-col items-center gap-1">
        <p className="text-logo font-semibold text-muted lg:text-section">Late Review</p>
        <h1 className="text-giant-sm leading-display font-extrabold tracking-display nums lg:text-giant">{r.year}</h1>
      </div>
      <p className="text-body leading-relaxed text-balance text-fg/80 lg:text-logo">
        {n(r.plays)} episodes and films across {n(r.nights)} nights.
        <br />
        Here&apos;s how your year played.
      </p>
      <button type="button" data-story="next" className={buttonStyles("primary", "md", "mt-4")}>
        Roll it
      </button>
    </div>
  );
}

function Time({ r }: { r: LateReview }) {
  const h = hours(r.minutes);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-6 pb-14 text-center lg:pb-0">
      <p className={label}>Time on screen</p>
      <div className="flex flex-col items-center gap-3 lg:flex-row lg:items-baseline lg:gap-5">
        <h1 className="text-giant-sm leading-display font-extrabold tracking-display nums lg:text-giant">{n(h)}</h1>
        <span className="text-section font-bold tracking-tight lg:text-choice">hours</span>
      </div>
      {h >= 24 && (
        <p className={`${line} mt-4`}>
          That&apos;s {n(Math.floor(h / 24))} whole {h >= 48 ? "days" : "day"},
          <br className="lg:hidden" /> around the clock.
        </p>
      )}
      <p className={`${foot} nums`}>
        {n(r.episodes)} episodes · {n(r.films)} films · {n(r.shows)} shows
      </p>
    </div>
  );
}

function Show({ r }: { r: LateReview }) {
  const top = r.top[0];
  const s = r.show!;
  const slow = slowSeason(s);
  return (
    <>
      <Bleed path={top.posterPath} />
      <Beside>
        <Heading
          kicker="Your show of the year"
          sub={
            <>
              {seasonLine(s, top.seasons)} {slow?.line}
            </>
          }
        >
          {top.title}
        </Heading>
        {s.seasons.length > 1 && (
          <figure
            className="flex flex-col gap-2"
            aria-label={`Seasons ${s.seasons[0].season} to ${s.seasons.at(-1)!.season}, ${dayName(s.from)} to ${dayName(s.to)}`}
          >
            <div className="flex h-7 gap-1 lg:h-9">
              {s.seasons.map((x) => (
                <span
                  key={x.season}
                  className="min-w-0 import-bar rounded-sm"
                  data-state={x === s.seasons.at(-1) ? "now" : x.season === slow?.season ? undefined : "lit"}
                  style={{ flex: `${Math.max(Date.parse(x.to) - Date.parse(x.from), 86_400_000)} 1 0` }}
                />
              ))}
            </div>
            <div className="flex justify-between text-caption text-muted nums">
              <span>{dayName(s.from)}</span>
              <span>
                Seasons {s.seasons[0].season} to {s.seasons.at(-1)!.season}
              </span>
              <span>{dayName(s.to)}</span>
            </div>
          </figure>
        )}
        <p className={`${foot} nums`}>
          {n(top.episodes)} episodes, {n(hours(top.minutes))} hours.
          {s.peak.episodes >= 5 && (
            <>
              <br />
              {n(s.peak.episodes)} of them on {dayName(s.peak.date)}.
            </>
          )}
        </p>
      </Beside>
    </>
  );
}

function Top({ r }: { r: LateReview }) {
  const most = r.top[0].episodes;
  const together = r.top.reduce((a, t) => a + t.episodes, 0);
  return (
    <div className="flex min-h-full flex-col gap-6 px-6 pt-4 pb-14 lg:grid lg:grid-cols-12 lg:items-center lg:gap-12 lg:px-36 lg:pb-0">
      <div className="flex flex-col gap-3 lg:col-span-5">
        <p className={label}>The regulars</p>
        <h1 className="text-section leading-display font-extrabold tracking-display text-balance lg:text-review">
          {r.top.length === 1 ? "One show made your year" : `${r.top.length} shows made your year`}
        </h1>
        <p className={`${foot} hidden lg:block`}>
          Together {n(together)} episodes.
          {together * 2 > r.episodes && " More than half of everything you watched."}
        </p>
      </div>
      <ol className="flex flex-col gap-3 lg:col-span-7 lg:gap-4">
        {r.top.map((t, i) => (
          <li key={t.tmdbId} className="flex items-center gap-4">
            <span className={`w-6 text-logo font-extrabold nums ${i === 0 ? "text-accent" : "text-muted"}`}>
              {i + 1}
            </span>
            <div className="relative aspect-poster w-10 shrink-0 overflow-hidden rounded-thumb bg-surface lg:w-16">
              {t.posterPath && (
                <TmdbImage
                  src={img(t.posterPath, "w185")!}
                  lowSrc={img(t.posterPath, "w92")!}
                  alt=""
                  sizes="64px"
                  eager
                />
              )}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <span className="truncate text-body font-bold tracking-tight lg:text-logo">{t.title}</span>
                <span className="hidden shrink-0 text-small text-muted nums lg:inline">
                  {n(t.episodes)} episodes · {n(hours(t.minutes))} h
                </span>
              </div>
              <span className="text-caption text-muted nums lg:hidden">
                {n(t.episodes)} episodes · {n(hours(t.minutes))} h
              </span>
              <span className="h-1 overflow-hidden rounded-full bg-hairline">
                <span
                  className="block h-full import-bar rounded-full"
                  data-state={i === 0 ? "now" : "lit"}
                  style={{ width: `${(t.episodes / most) * 100}%` }}
                />
              </span>
            </div>
          </li>
        ))}
      </ol>
      <p className={`${foot} mt-auto lg:hidden`}>
        Together {n(together)} episodes.
        {together * 2 > r.episodes && (
          <>
            <br />
            More than half of everything you watched.
          </>
        )}
      </p>
    </div>
  );
}

function Months({ r, upTo }: { r: LateReview; upTo: number }) {
  const story = monthStory(r.months, upTo);
  const most = Math.max(...r.months, 1);
  return (
    <div className="flex h-full flex-col gap-10 px-6 pt-4 pb-14 lg:grid lg:grid-cols-12 lg:items-end lg:gap-16 lg:px-36 lg:pt-0 lg:pb-16">
      <div className="lg:col-span-5 lg:self-center">
        <Heading
          kicker="Month by month"
          sub={
            <>
              {story.line}
              {story.low && (
                <>
                  <br />
                  {story.low}
                </>
              )}
            </>
          }
        >
          {story.title}
        </Heading>
      </div>
      <figure
        className="flex min-h-0 flex-1 flex-col gap-2 pt-8 lg:col-span-7 lg:h-full lg:max-h-hero"
        aria-label={r.months.map((m, i) => `${MONTHS[i]} ${m}`).join(", ")}
      >
        <div className="grid min-h-0 flex-1 grid-cols-12 items-end gap-1.5 lg:gap-3">
          {r.months.map((m, i) =>
            i > upTo ? (
              <span key={i} className="h-3 rounded-sm border border-dashed border-fg/25" />
            ) : (
              <span
                key={i}
                className="relative import-bar rounded-t-md"
                data-state={i === story.peak ? "now" : "lit"}
                style={{ height: `${Math.max((m / most) * 100, 1)}%` }}
              >
                {i === story.peak && (
                  <span className="absolute -top-7 left-1/2 -translate-x-1/2 text-caption font-bold nums">{m}</span>
                )}
              </span>
            ),
          )}
        </div>
        <div className="grid grid-cols-12 gap-1.5 text-center text-badge text-muted lg:gap-3 lg:text-caption">
          {MONTHS.map((m, i) => (
            <span key={m} className={i === story.peak ? "font-bold text-fg" : undefined}>
              <span className="lg:hidden">{m[0]}</span>
              <span className="hidden lg:inline">{m.slice(0, 3)}</span>
            </span>
          ))}
        </div>
      </figure>
    </div>
  );
}

function Binge({ r }: { r: LateReview }) {
  const b = r.binge!;
  const h = Math.floor(b.minutes / 60);
  return (
    <>
      <Bleed path={b.posterPath} />
      <Beside>
        <Heading
          kicker="The binge"
          sub={
            <>
              {n(b.episodes)} episodes of {b.title} in one day.
              <br className="lg:hidden" /> Season {b.season}, {b.from} to {b.to}.
            </>
          }
        >
          {dayName(b.date)}
        </Heading>
        <figure className="flex flex-col gap-2" aria-label={`${b.episodes} episodes back to back`}>
          <div className="flex h-7 gap-1 lg:h-9">
            {Array.from({ length: b.episodes }, (_, i) => (
              <span
                key={i}
                className="min-w-0 flex-1 import-bar rounded-sm"
                data-state={i === b.episodes - 1 ? "now" : "lit"}
              />
            ))}
          </div>
          <div className="flex justify-between text-caption text-muted nums">
            <span>Episode {b.from}</span>
            {b.minutes > 0 && (
              <span>
                {h} h {b.minutes % 60} min
              </span>
            )}
            <span>Episode {b.to}</span>
          </div>
        </figure>
        {r.streak.days >= 3 && (
          <p className={foot}>
            Longest streak: {r.streak.days} days in a row,
            <br className="lg:hidden" /> {dayName(r.streak.from)} to {dayName(r.streak.to)}.
          </p>
        )}
      </Beside>
    </>
  );
}

function Late({ r }: { r: LateReview }) {
  const lanes = r.top.filter((t) => t.since && t.since < r.year).sort((a, b) => a.since! - b.since!);
  const first = lanes.reduce((a, t) => (t.since! < a.since! ? t : a));
  const from = Math.floor(Math.min(...lanes.map((t) => t.since!)) / 5) * 5;
  const at = (y: number) => `${((y - from) / (r.year - from)) * 100}%`;
  return (
    <div className="flex min-h-full flex-col justify-between gap-6 px-6 pt-4 pb-14 lg:grid lg:grid-cols-12 lg:items-center lg:gap-16 lg:px-36 lg:pb-0">
      <div className="lg:col-span-5">
        <Heading
          kicker="Late to the party"
          sub={
            <>
              {first.title} came out in {first.since}.
              <br />
              You got there in {r.year}.
            </>
          }
        >
          {r.year - first.since!} years late
        </Heading>
      </div>
      <figure
        className="flex flex-col gap-3 lg:col-span-7 lg:gap-7"
        aria-label={lanes.map((t) => `${t.title} ${t.since}`).join(", ")}
      >
        {lanes.map((t) => (
          <div key={t.tmdbId} className="flex flex-col gap-2">
            <div className="flex justify-between gap-3 text-label lg:text-body">
              <span className={`truncate font-bold ${t === first ? "text-fg" : "text-fg/80"}`}>{t.title}</span>
              <span className="shrink-0 text-muted nums">
                {t.since} · {r.year - t.since!} years
              </span>
            </div>
            <div className="relative h-3.5">
              <span className="absolute inset-x-0 top-1/2 h-px bg-hairline" />
              <span
                className="absolute inset-y-0.5 right-0 rounded-full bg-linear-to-r from-accent/15 to-accent/60"
                style={{ left: at(t.since!) }}
              />
              <span
                className="absolute top-0 size-3.5 -translate-x-1/2 rounded-full border-2 border-accent/70 bg-bg"
                style={{ left: at(t.since!) }}
              />
              <span
                className="absolute top-0 right-0 size-3.5 translate-x-1/2 import-bar rounded-full"
                data-state="now"
              />
            </div>
          </div>
        ))}
        <div className="flex justify-between text-caption text-muted nums">
          <span>{from}</span>
          <span>You, {r.year}</span>
        </div>
      </figure>
      <p className={`${foot} lg:hidden`}>The name was never a joke.</p>
    </div>
  );
}

/** The picture you share: 9:16, the show of the year on top, the year in numbers, the top five. */
export function ShareCard({ r, handle, className = "" }: { r: LateReview; handle: string; className?: string }) {
  const top = r.top[0];
  return (
    <div
      className={`relative flex aspect-9/16 flex-col overflow-hidden rounded-banner bg-bg shadow-2xl ring-1 ring-hairline ${className}`}
    >
      <div aria-hidden className="absolute inset-0 overflow-hidden">
        {top.posterPath && (
          <TmdbImage
            src={img(top.posterPath, "w500")!}
            lowSrc={img(top.posterPath, "w92")!}
            alt=""
            sizes="360px"
            eager
          />
        )}
        <div className="absolute inset-0 bg-linear-to-b from-bg/70 via-transparent via-50% to-bg to-85%" />
      </div>
      <div className="relative flex items-center justify-between p-4">
        <span className="flex items-center gap-2 text-caption font-bold">
          <Image src="/icon.svg" alt="" width={20} height={20} unoptimized />
          Late Review {r.year}
        </span>
        <span className="text-caption text-fg/75">@{handle}</span>
      </div>
      <div className="relative mt-auto flex flex-col gap-3.5 p-4">
        <div className="flex flex-col">
          <span className="text-caption font-semibold text-accent">My show of the year</span>
          {top.logo ? (
            <Image
              src={img(top.logo.path, "w500")!}
              alt={top.title}
              width={Math.round(64 * top.logo.aspectRatio)}
              height={64}
              className="mt-1.5 h-auto max-h-16 w-auto max-w-4/5 object-contain object-left-bottom drop-shadow-lg"
            />
          ) : (
            <span className="text-section leading-display font-extrabold tracking-display">{top.title}</span>
          )}
        </div>
        <div className="flex justify-between gap-3">
          {[
            [n(hours(r.minutes)), "hours"],
            [n(r.episodes), "episodes"],
            [n(r.streak.days), "days in a row"],
          ].map(([v, l]) => (
            <div key={l} className="flex flex-col">
              <span className="text-logo font-extrabold tracking-tight nums">{v}</span>
              <span className="text-badge whitespace-nowrap text-muted">{l}</span>
            </div>
          ))}
        </div>
        <div className="flex gap-1.5">
          {r.top.map((t) => (
            <div key={t.tmdbId} className="relative aspect-poster min-w-0 flex-1 overflow-hidden rounded-md bg-surface">
              {t.posterPath && (
                <TmdbImage
                  src={img(t.posterPath, "w185")!}
                  lowSrc={img(t.posterPath, "w92")!}
                  alt={t.title}
                  sizes="64px"
                  eager
                />
              )}
            </div>
          ))}
        </div>
        <span className="text-badge text-muted">lateshow.pyvno.xyz</span>
      </div>
    </div>
  );
}

function Share({ r, handle }: { r: LateReview; handle: string }) {
  return (
    <div className="flex h-full flex-col gap-4 px-6 pt-2 pb-14 review-glow lg:grid lg:grid-cols-12 lg:items-center lg:gap-16 lg:px-36 lg:pb-0">
      <div className="flex flex-col gap-1 lg:col-span-7 lg:gap-4">
        <p className={label}>That&apos;s a wrap on {r.year}</p>
        <h1 className="text-section leading-tight font-extrabold tracking-display text-balance lg:text-hero lg:leading-display">
          Next season starts January 1
        </h1>
        <div className="mt-6 hidden gap-3 lg:flex">
          <ShareButtons />
        </div>
      </div>
      <div className="flex min-h-0 flex-1 items-center justify-center lg:col-span-5 lg:h-full lg:py-6">
        <ShareCard r={r} handle={handle} className="h-full max-h-full" />
      </div>
      <div className="grid grid-cols-2 gap-2.5 lg:hidden">
        <ShareButtons />
      </div>
    </div>
  );
}

function ShareButtons() {
  return (
    <>
      <button type="button" data-story="share" className={buttonStyles("primary")}>
        Share
      </button>
      <button type="button" data-story="restart" className={buttonStyles("glass")}>
        Rewatch
      </button>
    </>
  );
}

/** The story's slides, in order. A slide its data can't fill (no binge, nothing older than this year) is left out. */
export function reviewSlides(r: LateReview, handle: string, now = new Date()) {
  const upTo = now.getFullYear() === r.year ? now.getMonth() : 11;
  const slides: { key: string; node: ReactNode }[] = [
    { key: "open", node: <ColdOpen r={r} /> },
    { key: "time", node: <Time r={r} /> },
  ];
  if (r.show) slides.push({ key: "show", node: <Show r={r} /> });
  slides.push({ key: "top", node: <Top r={r} /> }, { key: "months", node: <Months r={r} upTo={upTo} /> });
  if (r.binge) slides.push({ key: "binge", node: <Binge r={r} /> });
  if (r.top.some((t) => t.since && t.since < r.year)) slides.push({ key: "late", node: <Late r={r} /> });
  slides.push({ key: "share", node: <Share r={r} handle={handle} /> });
  return slides;
}
