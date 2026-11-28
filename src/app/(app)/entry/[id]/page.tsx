import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Page, Skeleton } from "@/components/ui";
import { createClient } from "@/lib/supabase/server";
import { getEntry } from "@/lib/data";
import { formatDayLong } from "@/lib/dates";
import { EditEntryForm } from "./edit-form";

/**
 * Deliberate legacy *full* prefetch (partialPrefetching: false + the bottom nav
 * keeping tabs prefetched), so this page opens with its data. That trips the
 * dev-only "dynamic data during prefetching" insight; `instant = false` opts this
 * route out of that validation only, it doesn't change runtime behavior.
 */
export const instant = false;

export default function EntryPage({ params, searchParams }: PageProps<"/entry/[id]">) {
  return (
    <Page>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <EntryLoader params={params} searchParams={searchParams} />
      </Suspense>
    </Page>
  );
}

async function EntryLoader({ params, searchParams }: PageProps<"/entry/[id]">) {
  const [{ id }, { back }] = await Promise.all([params, searchParams]);
  const entry = await getEntry(id);
  if (!entry) notFound();

  let photoUrl: string | null = null;
  if (entry.photo_path) {
    const supabase = await createClient();
    const { data } = await supabase.storage
      .from("food-photos")
      .createSignedUrl(entry.photo_path, 60 * 10);
    photoUrl = data?.signedUrl ?? null;
  }

  const backHref = typeof back === "string" && back.startsWith("/") ? back : "/";

  return (
    <>
      <header>
        <h1 className="text-xl font-bold">עריכת פריט</h1>
        <p className="text-xs text-muted">{formatDayLong(entry.log_date)}</p>
      </header>
      {photoUrl && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl} alt="" className="max-h-64 w-full rounded-2xl object-cover" />
      )}
      <EditEntryForm entry={entry} backHref={backHref} />
    </>
  );
}
