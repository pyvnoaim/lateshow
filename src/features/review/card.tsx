import { ImageResponse } from "next/og";
import { getSession } from "@/lib/auth";
import { img } from "@/lib/tmdb";
import { getLateReview } from "./data";

const W = 1080;
const H = 1920;
const n = (x: number) => x.toLocaleString("en-US");

/**
 * The share picture, 1080 × 1920 (a story): the same card as the last slide. Yours only, it reads your session.
 * Colors are --color-bg, --color-fg, --color-muted and --color-accent from globals.css.
 */
export async function lateReviewCard() {
  const session = await getSession();
  const r = session && (await getLateReview(session.user.id));
  if (!session || !r) return new Response("Not found", { status: 404 });
  const top = r.top[0];
  const handle = session.user.username ?? session.user.name;
  const stats: [string, string][] = [
    [n(Math.round(r.minutes / 60)), "hours"],
    [n(r.episodes), "episodes"],
    [n(r.streak.days), "days in a row"],
  ];
  return new ImageResponse(
    <div
      style={{ display: "flex", flexDirection: "column", width: W, height: H, background: "#000000", color: "#f5f5f7" }}
    >
      {top.posterPath && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={img(top.posterPath, "w780")!}
          alt=""
          width={W}
          height={1220}
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            width: W,
            height: 1220,
            objectFit: "cover",
            objectPosition: "top",
          }}
        />
      )}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: W,
          height: 1240, // Satori knows no inset
          display: "flex",
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0) 18%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.85) 80%, #000000 100%)",
        }}
      />
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          padding: "64px 72px",
          fontSize: 44,
          fontWeight: 700,
        }}
      >
        <span>Late Review {r.year}</span>
        <span style={{ color: "rgba(245,245,247,0.75)", fontWeight: 400 }}>@{handle}</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 56, marginTop: "auto", padding: "0 72px 72px" }}>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <span style={{ fontSize: 40, fontWeight: 600, color: "#b4c8ea" }}>Show of the year</span>
          <span style={{ fontSize: 150, fontWeight: 800, letterSpacing: "-0.05em", lineHeight: 1 }}>{top.title}</span>
        </div>
        <div style={{ display: "flex", gap: 32 }}>
          {stats.map(([v, l]) => (
            <div key={l} style={{ display: "flex", flexDirection: "column", flex: 1 }}>
              <span style={{ fontSize: 80, fontWeight: 800, letterSpacing: "-0.03em" }}>{v}</span>
              <span style={{ fontSize: 36, color: "#86868b" }}>{l}</span>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 20 }}>
          {r.top.map((t) =>
            t.posterPath ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={t.tmdbId}
                src={img(t.posterPath, "w342")!}
                alt=""
                width={172}
                height={258}
                style={{ width: 172, height: 258, objectFit: "cover", borderRadius: 18 }}
              />
            ) : null,
          )}
        </div>
        <span style={{ fontSize: 36, color: "#86868b" }}>lateshow.pyvno.xyz</span>
      </div>
    </div>,
    { width: W, height: H },
  );
}
