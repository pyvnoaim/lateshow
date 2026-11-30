"use client";

import { useState, useTransition } from "react";
import { buttonStyles } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { isoDay, monthGrid } from "@/features/titles/monthGrid";

/**
 * Under the title's buttons after you marked some of it: marking means "today", this moves it to the day you actually
 * watched or to no date ("A while ago": counts everywhere, stays off the heatmap and Recently watched). The line is
 * gone once nothing of the title is from the last day.
 */
export function WhenWatched({ redate }: { redate: (when: string | null) => Promise<void> }) {
  const [pending, start] = useTransition();
  const [picking, setPicking] = useState(false);
  const [failed, setFailed] = useState(false);
  const save = (when: string | null) =>
    start(async () => {
      setFailed(false);
      await redate(when).catch(() => setFailed(true));
    });

  return (
    <div
      className={`flex basis-full flex-wrap items-center gap-x-4 gap-y-2 text-small text-muted transition-opacity ${pending ? "opacity-50" : ""}`}
    >
      <span>{failed ? "Couldn't save that. Try again." : "Marked as today. Watched it earlier?"}</span>
      <button type="button" disabled={pending} onClick={() => save(null)} className={buttonStyles("text", "text")}>
        A while ago
      </button>
      {picking ? (
        <DayPicker onPick={save} onClose={() => setPicking(false)} />
      ) : (
        <button type="button" onClick={() => setPicking(true)} className={buttonStyles("text", "text")}>
          Pick a date
        </button>
      )}
    </div>
  );
}

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** A month of days in glass, one tap saves. Nothing after today (the server checks again), Esc closes. */
function DayPicker({ onPick, onClose }: { onPick: (day: string) => void; onClose: () => void }) {
  const now = new Date();
  const today = isoDay(now);
  const [month, setMonth] = useState(() => new Date(now.getFullYear(), now.getMonth(), 1));
  const atNow = month.getFullYear() === now.getFullYear() && month.getMonth() === now.getMonth();
  const step = (by: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + by, 1));

  return (
    <div onKeyDown={(e) => e.key === "Escape" && onClose()} className="basis-full">
      <div className="max-w-xs pop rounded-poster p-3 glass-deep">
        <div className="flex items-center justify-between pb-2 pl-2">
          <span className="text-label font-semibold text-fg nums" aria-live="polite">
            {month.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}
          </span>
          <div className="flex">
            <button
              type="button"
              onClick={() => step(-1)}
              disabled={month.getFullYear() <= 1900 && month.getMonth() === 0}
              data-tip="Previous month"
              aria-label="Previous month"
              className={buttonStyles("ghost", "iconSm")}
            >
              <ChevronLeft className="size-4" />
            </button>
            <button
              type="button"
              onClick={() => step(1)}
              disabled={atNow}
              data-tip="Next month"
              aria-label="Next month"
              className={buttonStyles("ghost", "iconSm")}
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1 text-center nums">
          {WEEKDAYS.map((d) => (
            <span key={d} className="pb-1 text-caption">
              {d}
            </span>
          ))}
          {monthGrid(month.getFullYear(), month.getMonth()).map((day, i) =>
            day ? (
              <button
                key={day}
                type="button"
                autoFocus={day === today}
                disabled={day > today}
                onClick={() => onPick(day)}
                aria-label={new Date(`${day}T12:00`).toLocaleDateString("en-GB", { dateStyle: "full" })}
                className={`glass-hover aspect-square press rounded-full text-small text-fg disabled:pointer-events-none disabled:text-muted/40 ${
                  day === today ? "ring-1 ring-fg/30 ring-inset" : ""
                }`}
              >
                {Number(day.slice(8))}
              </button>
            ) : (
              <span key={i} />
            ),
          )}
        </div>
      </div>
    </div>
  );
}
