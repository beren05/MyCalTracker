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
