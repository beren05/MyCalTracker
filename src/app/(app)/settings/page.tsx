import Link from "next/link";
import { ChevronLeft, UserRoundPen } from "lucide-react";
import { Suspense } from "react";
import { Card, Page, Skeleton } from "@/components/ui";
import { getProfile, getUserEmail } from "@/lib/data";
import { todayIn } from "@/lib/dates";
import { signOut } from "@/app/login/actions";
import { ProfileForm } from "./profile-form";

/**
 * Deliberate legacy *full* prefetch (partialPrefetching: false + the bottom nav
 * keeping tabs prefetched), so this page opens with its data. That trips the
 * dev-only "dynamic data during prefetching" insight; `instant = false` opts this
 * route out of that validation only, it doesn't change runtime behavior.
 */
export const instant = false;

export default function SettingsPage() {
  return (
    <Page>
      <h1 className="font-display text-2xl font-medium">פרופיל</h1>
      <Suspense fallback={<><Skeleton className="h-96" /><Skeleton className="h-40" /></>}>
        <Settings />
      </Suspense>
    </Page>
  );
}

async function Settings() {
  const [profile, email] = await Promise.all([getProfile(), getUserEmail()]);

  return (
    <>
      <Link
        href="/onboarding?mode=edit"
        className="flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 transition-colors active:bg-surface-2"
      >
        <UserRoundPen size={22} className="shrink-0 text-accent" aria-hidden />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[16px] font-medium">עריכת הפרטים האישיים</span>
          <span className="text-sm text-muted">שם, גיל, גובה ומשקל, מטרה, פעילות, העדפות תזונה ויעדים</span>
        </span>
        <ChevronLeft size={18} className="shrink-0 text-faint" aria-hidden />
      </Link>

      <Card>
        <ProfileForm profile={profile} today={todayIn(profile.timezone)} />
      </Card>

      <Card className="flex items-center justify-between">
        <div className="min-w-0">
          <p className="text-sm text-muted">מחובר/ת בתור</p>
          <p className="truncate font-medium" dir="ltr">
            {email}
          </p>
        </div>
        <form action={signOut}>
          <button className="h-11 rounded-xl border border-border px-4 text-sm text-danger">התנתקות</button>
        </form>
      </Card>
    </>
  );
}
