import { Suspense } from "react";
import { Milo } from "@/components/milo";
import { Page } from "@/components/ui";
import { getCoachMessages } from "@/lib/data";
import { clearCoach } from "@/app/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { CoachChat } from "./coach-chat";
import { ChatPending } from "./composer";

/**
 * Deliberate legacy *full* prefetch (partialPrefetching: false + the bottom nav
 * keeping tabs prefetched), so this page opens with its data. That trips the
 * dev-only "dynamic data during prefetching" insight; `instant = false` opts this
 * route out of that validation only, it doesn't change runtime behavior.
 */
export const instant = false;

export const maxDuration = 120;

/**
 * The header and the composer render immediately; only the conversation waits
 * for the database (and in production the tab is prefetched with it anyway).
 */
export default function CoachPage() {
  return (
    <Page flush>
      {/* Floating header: sticks to the top of the scroll area while messages scroll under it.
          Solid surface, no backdrop blur (blur repaints and jitters on iOS while scrolling). */}
      <header className="sticky top-2 z-20 -mx-1 flex items-center justify-between gap-2 rounded-full border border-border bg-surface py-1 ps-2 pe-3 shadow-[0_1px_2px_rgba(41,46,43,0.05),0_8px_24px_rgba(41,46,43,0.08)]">
        <div className="flex items-center gap-2">
          <Milo size={36} className="shrink-0" />
          <h1 className="font-display text-lg font-medium">שיחה עם מילו</h1>
        </div>
        <form action={clearCoach}>
          <ConfirmButton message="למחוק את השיחה ולהתחיל שיחה חדשה?" className="min-h-11 px-1 text-sm text-muted">
            שיחה חדשה
          </ConfirmButton>
        </form>
      </header>
      <Suspense fallback={<ChatPending />}>
        <CoachLoader />
      </Suspense>
    </Page>
  );
}

async function CoachLoader() {
  const messages = await getCoachMessages();
  return <CoachChat key={messages[0]?.id ?? "empty"} initial={messages} />;
}
