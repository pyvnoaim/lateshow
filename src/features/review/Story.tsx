"use client";

import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { buttonStyles } from "@/components/ui/button";

const HOLD_MS = 250; // a press longer than this pauses instead of moving on

/**
 * Late Review as a story: one slide at a time, each for --duration-slide (its dash's fill is the clock, like the hero).
 * Phone: tap the right side for next, the left for back, hold to pause. Desktop: arrows or the arrow keys, Space pauses.
 * Esc closes. Buttons inside a slide say what they do with data-story (next, share, restart).
 */
export function Story({ year, slides }: { year: number; slides: { key: string; node: ReactNode }[] }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [sharing, setSharing] = useState(false);
  const down = useRef<number | null>(null);
  const last = slides.length - 1;

  const go = (to: number) => setIndex(Math.max(0, Math.min(last, to)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") setIndex((i) => Math.min(last, i + 1));
      else if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
      else if (e.key === "Escape") router.push("/");
      else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      } else return;
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [last, router]);

  // drawn ahead once the share slide is up: iOS only opens the share sheet while the tap is fresh
  const card = useRef<Promise<Blob> | null>(null);
  useEffect(() => {
    if (index !== last || card.current) return;
    card.current = fetch("/late-review/card").then((r) => {
      if (!r.ok) throw new Error(`card ${r.status}`);
      return r.blob();
    });
    card.current.catch(() => (card.current = null)); // a failed draw tries again on the next tap
  }, [index, last]);

  async function share() {
    if (sharing || !card.current) return;
    setSharing(true);
    try {
      const blob = await card.current;
      const file = new File([blob], `late-review-${year}.png`, { type: "image/png" });
      try {
        if (!navigator.canShare?.({ files: [file] })) throw new Error("no share");
        await navigator.share({ files: [file], title: `Late Review ${year}` });
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return; // closed the share sheet
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = file.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      }
    } catch {
      card.current = null; // the card couldn't be drawn: nothing to share, the next tap asks again
    } finally {
      setSharing(false);
    }
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if ((e.target as Element).closest("button, a")) return;
    down.current = e.timeStamp;
    setPaused(true);
  };
  const onPointerUp = (e: React.PointerEvent) => {
    if (down.current === null) return;
    const held = e.timeStamp - down.current;
    down.current = null;
    setPaused(false);
    if (held > HOLD_MS) return;
    const { left, width } = e.currentTarget.getBoundingClientRect();
    go(e.clientX - left < width * 0.3 ? index - 1 : index + 1);
  };
  const onClick = (e: React.MouseEvent) => {
    const action = (e.target as Element).closest<HTMLElement>("[data-story]")?.dataset.story;
    if (action === "next") go(index + 1);
    else if (action === "restart") go(0);
    else if (action === "share") void share();
  };

  return (
    <div className="fixed inset-0 flex flex-col overflow-hidden bg-bg select-none">
      <header className="relative z-10 flex flex-col gap-2.5 px-4 pt-3.5 lg:px-12 lg:pt-6">
        <div className="flex gap-1 lg:gap-1.5">
          {slides.map((s, i) => (
            <span key={s.key} className="relative h-0.75 flex-1 overflow-hidden rounded-full bg-fg/25">
              {i < index && <span className="absolute inset-0 rounded-full bg-fg" />}
              {i === index && (
                <span
                  key={`${s.key}-${index}`}
                  onAnimationEnd={() => index < last && go(index + 1)}
                  className={`absolute inset-0 fill-bar rounded-full bg-fg ${paused || index === last ? "paused" : ""}`}
                />
              )}
            </span>
          ))}
        </div>
        <div className="flex items-center justify-between">
          <span className={`text-caption font-semibold text-fg/70 lg:text-label ${index === 0 ? "invisible" : ""}`}>
            Late Review {year}
          </span>
          <Link
            href="/"
            aria-label="Close"
            data-tip="Close"
            data-tip-key="Esc"
            className={buttonStyles("glass", "icon")}
          >
            <X size={16} strokeWidth={2.4} aria-hidden />
          </Link>
        </div>
      </header>

      <main
        className="relative min-h-0 flex-1 touch-manipulation"
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => {
          down.current = null;
          setPaused(false);
        }}
        onClick={onClick}
        aria-live="polite"
      >
        <div key={slides[index].key} className="absolute inset-0 rise">
          {slides[index].node}
        </div>
      </main>

      {/* bottom right stays free: the layout puts Privacy and Impressum there */}
      <footer className="relative z-10 hidden px-12 pb-6 lg:block">
        <span className="text-caption text-muted">← → to move · Space pauses · Esc closes</span>
      </footer>
      <button
        type="button"
        aria-label="Back"
        data-tip="Back"
        data-tip-key="←"
        disabled={index === 0}
        onClick={() => go(index - 1)}
        className={buttonStyles("glass", "icon", "absolute top-1/2 left-6 z-10 -translate-y-1/2 max-lg:hidden")}
      >
        <ChevronLeft size={18} strokeWidth={2.4} aria-hidden />
      </button>
      <button
        type="button"
        aria-label="Next"
        data-tip="Next"
        data-tip-key="→"
        disabled={index === last}
        onClick={() => go(index + 1)}
        className={buttonStyles("glass", "icon", "absolute top-1/2 right-6 z-10 -translate-y-1/2 max-lg:hidden")}
      >
        <ChevronRight size={18} strokeWidth={2.4} aria-hidden />
      </button>
    </div>
  );
}
