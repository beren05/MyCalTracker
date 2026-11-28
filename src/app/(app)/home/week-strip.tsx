"use client";

import Link from "next/link";
import { useState } from "react";
import type { DaySummary } from "@/lib/data";
import { dayOfMonth, formatDayLong, weekdayLetter } from "@/lib/dates";

/**
 * Seven days, oldest on the right (Hebrew reading order). A small dot marks a
 * logged day; days aren't graded. Each day is fully prefetched, and a tapped
 * day is highlighted at once (before its data arrives), so switching days
 * responds immediately.
 */
export function WeekStrip({ week, date, today }: { week: DaySummary[]; date: string; today: string }) {
  // The day just tapped, until the page for it arrives (then `date` catches up).
  const [tapped, setTapped] = useState<{ day: string; from: string } | null>(null);
  const selectedDay = tapped && tapped.from === date ? tapped.day : date;

  return (
    <nav aria-label="ימי השבוע" className="fade-in grid grid-cols-7 gap-1">
      {week.map((day) => {
        const selected = day.date === selectedDay;
        const loggedDay = day.entries > 0;
        return (
          <Link
            key={day.date}
            href={day.date === today ? "/" : `/?d=${day.date}`}
            prefetch
            onClick={() => setTapped({ day: day.date, from: date })}
            aria-current={day.date === date ? "date" : undefined}
            aria-label={`${formatDayLong(day.date)}${loggedDay ? ", נרשם" : ""}`}
            className={`flex h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl transition-colors duration-150 ${
              selected ? "bg-accent text-accent-foreground" : "text-foreground active:bg-surface-2"
            }`}
          >
            <span className={`text-xs ${selected ? "" : "text-muted"}`}>{weekdayLetter(day.date)}</span>
            <span className="font-num text-base font-medium tabular-nums">{dayOfMonth(day.date)}</span>
            <span
              aria-hidden
              className={`h-1 w-1 rounded-full ${loggedDay ? (selected ? "bg-accent-foreground" : "bg-sage") : "bg-transparent"}`}
            />
          </Link>
        );
      })}
    </nav>
  );
}
