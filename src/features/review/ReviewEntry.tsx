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
  const posters = r.top.flatMap((t) => (t.posterPath ? [t.posterPath] : [])).slice(0, 3);
  return (
    <section className="relative flex min-h-80 items-center overflow-hidden rounded-banner bg-surface px-6 py-10 ring-1 ring-hairline review-glow sm:px-14">
      <div className="relative z-10 flex max-w-form flex-col gap-4">
        <p className="text-label font-semibold text-accent">Your year is ready</p>
        <h2 className="text-section leading-display font-extrabold tracking-display text-balance sm:text-page">
          Late Review {r.year}
        </h2>
        <p className="text-body leading-normal text-pretty text-fg/80">
          {n(Math.round(r.minutes / 60))} hours, {r.top[0].title} on top
          {r.binge ? ` and a day with ${r.binge.episodes} episodes` : ""}.
        </p>
        <Link href="/late-review" className={buttonStyles("primary", "md", "mt-2 w-fit")}>
          <Play size={14} fill="currentColor" aria-hidden />
          Play your year
        </Link>
      </div>
      <div aria-hidden className="absolute top-1/2 right-14 hidden h-60 w-96 -translate-y-1/2 lg:block">
        {posters.map((p, i) => (
          <div
            key={p}
            className={`absolute top-0 aspect-poster w-40 overflow-hidden rounded-poster shadow-2xl ${
              ["left-1/2 z-10 -translate-x-1/2", "left-0 -rotate-6 opacity-70", "right-0 rotate-6 opacity-70"][i]
            }`}
          >
            <TmdbImage src={img(p, "w342")!} lowSrc={img(p, "w92")!} alt="" sizes="160px" />
          </div>
        ))}
      </div>
    </section>
  );
}
