import { Suspense } from "react";
import { Page, Skeleton } from "@/components/ui";
import { getCoachMessages } from "@/lib/data";
import { clearCoach } from "@/app/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { CoachChat } from "./coach-chat";

export const maxDuration = 120;

export default function CoachPage() {
  return (
    <Page>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <CoachLoader />
      </Suspense>
    </Page>
  );
}

async function CoachLoader() {
  const messages = await getCoachMessages();
  return (
    <>
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-bold">מאמן AI</h1>
        {messages.length > 0 && (
          <form action={clearCoach}>
            <ConfirmButton message="למחוק את השיחה ולהתחיל שיחה חדשה?" className="-me-2 min-h-11 px-2 text-sm text-muted">
              שיחה חדשה
            </ConfirmButton>
          </form>
        )}
      </header>
      <CoachChat key={messages[0]?.id ?? "empty"} initial={messages} />
    </>
  );
}
