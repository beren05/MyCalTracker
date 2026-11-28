import { AddLogger } from "./add-food";

export const maxDuration = 60;

/**
 * The food logger, drawn as a bottom sheet. It reads nothing from the request
 * on the server (date and meal come from the URL in the browser, recent foods
 * load client-side), so the whole route is prerendered and prefetched, and the
 * logger never suspends: tapping "אוכל" shows the sheet and text box immediately.
 */
export default function AddPage() {
  return (
    <main className="sheet-in mx-auto mt-3 flex w-full max-w-md flex-1 flex-col gap-4 rounded-t-[28px] border border-b-0 border-border bg-surface px-4 pt-2 pb-8">
      <span aria-hidden className="h-1.5 w-10 self-center rounded-full bg-border" />
      <AddLogger />
    </main>
  );
}
