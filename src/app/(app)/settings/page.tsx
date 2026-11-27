import { headers } from "next/headers";
import { Suspense } from "react";
import { Card, Page, Skeleton } from "@/components/ui";
import { getProfile, getUserEmail } from "@/lib/data";
import { todayIn } from "@/lib/dates";
import { signOut } from "@/app/login/actions";
import { regenerateIngestToken } from "@/app/actions";
import { ConfirmButton } from "@/components/confirm-button";
import { ProfileForm } from "./profile-form";
import { HealthSetup, HevyForm } from "./integrations";

export default function SettingsPage() {
  return (
    <Page>
      <h1 className="text-xl font-bold">הגדרות</h1>
      <Suspense fallback={<><Skeleton className="h-96" /><Skeleton className="h-40" /></>}>
        <Settings />
      </Suspense>
    </Page>
  );
}

async function Settings() {
  const [profile, email, h] = await Promise.all([getProfile(), getUserEmail(), headers()]);
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto") ?? "https";
  const healthUrl = `${proto}://${host}/api/health`;

  return (
    <>
      <Card>
        <ProfileForm profile={profile} today={todayIn(profile.timezone)} />
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-semibold">Hevy</h2>
        <HevyForm hasKey={Boolean(profile.hevy_api_key)} lastSync={profile.hevy_last_sync} />
      </Card>

      <Card className="flex flex-col gap-3">
        <h2 className="font-semibold">Apple Health</h2>
        <HealthSetup url={healthUrl} token={profile.ingest_token} />
        <form action={regenerateIngestToken}>
          <ConfirmButton
            message="הטוקן הנוכחי יפסיק לעבוד. אחר כך מחקו את mycal-token.txt מתיקיית Shortcuts ב-iCloud Drive, וקיצור הדרך יבקש את הטוקן החדש. להמשיך?"
            className="min-h-11 text-sm text-muted underline"
          >
            יצירת טוקן חדש (מבטל את הקודם)
          </ConfirmButton>
        </form>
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
