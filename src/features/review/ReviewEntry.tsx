import { Play } from "lucide-react";
import Link from "next/link";
import { TmdbImage } from "@/components/TmdbImage";
import { buttonStyles } from "@/components/ui/button";
import { getSession } from "@/lib/auth";
import { img } from "@/lib/tmdb";
import { getLateReview } from "./data";

const n = (x: number) => x.toLocaleString("en-US");

/** On Home in December and January, once there's a year to tell: the way into Late Review. */
export async function ReviewEntry() {
  const session = await getSession();
  if (!session) return null;
  const r = await getLateReview(session.user.id);
  if (!r) return null;
  const show = r.top[0];
  return (
    <section className="relative flex min-h-96 items-end overflow-hidden rounded-banner px-6 pt-48 pb-10 sm:min-h-112 sm:items-center sm:px-14 sm:py-10">
      {/* the show of the year fills the card and fades into the night behind the words (on phones above them) */}
      {show.backdropPath && (
        <div aria-hidden className="absolute inset-0 overflow-hidden max-sm:bottom-auto max-sm:h-3/5">
          <TmdbImage
            src={img(show.backdropPath, "w1280")!}
            lowSrc={img(show.backdropPath, "w300")!}
            alt=""
            sizes="(max-width: 1280px) 100vw, 1280px"
          />
          <div className="absolute inset-0 bg-linear-to-t from-bg via-bg/40 to-bg/0 sm:bg-linear-to-r sm:from-bg sm:via-bg/70" />
        </div>
      )}
      <div className="relative z-10 flex max-w-form rise flex-col gap-4">
        <p className="text-label font-semibold text-accent">Your year is ready</p>
        <h2 className="text-section leading-display font-extrabold tracking-display text-balance sm:text-page">
          Late Review {r.year}
        </h2>
        <p className="text-body leading-normal text-pretty text-fg/80">
          {n(Math.round(r.minutes / 60))} hours, {show.title} on top
          {r.binge ? ` and a day with ${r.binge.episodes} episodes` : ""}.
        </p>
        <Link href="/late-review" className={buttonStyles("primary", "md", "mt-2 w-fit")}>
          <Play size={14} fill="currentColor" aria-hidden />
          Play your year
        </Link>
      </div>
    </section>
  );
}
