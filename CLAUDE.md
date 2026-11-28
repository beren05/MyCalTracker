@AGENTS.md

# MyCalTracker

Personal calorie / macro tracker (single user: the owner). Web app (PWA) used mainly on iPhone via "Add to Home Screen". No Mac is available, so no native iOS build.

## Stack
- Next.js 16 (App Router, `src/`), TypeScript, Tailwind CSS v4. Next 16 renamed `middleware` → `proxy` (`src/proxy.ts`).
- Supabase: Auth (Google + email/password), Postgres, Storage (food photos). Clients in `src/lib/supabase/`.
- AI (photo → nutrition, coach chat): Claude API, called **only from server code** (route handlers / server actions). API keys never reach the browser.
- Deploy: Vercel.

## UI rules
- Calm natural palette (Headspace × Brilliant): ivory background, white surfaces, stone fills/borders, charcoal text, `muted` #63675F for secondary text (the brief's #92968F is `faint`, decorative only — fails contrast as text). `accent` = forest #315C49, the only strong colour. `sage`/`peach` are quiet fills, never text. Macros: `pro` forest, `carb` olive, `fat` umber — always with a label. No XP, points, levels or confetti; targets are flexible ranges, never scores.
- Fonts: Assistant (body), Rubik (`font-display` headings, `font-num` + `tabular-nums` numbers). Icons: `lucide-react`. Motion: `motion/react`, always honouring `useReducedMotion`. Milo (`src/components/milo.tsx`) is small and quiet: blinks only.
- Hebrew UI, `dir="rtl"`, `lang="he"`. All user-facing strings in Hebrew.
- Dark mode supported (follows system via `prefers-color-scheme`; colors come from CSS variables in `globals.css`).
- Mobile-first: design for ~390px wide iPhone screens, respect safe-area insets.
- Use logical Tailwind utilities (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`) instead of left/right so RTL works.

## Database
- SQL migrations live in `supabase/migrations/` and are run manually in the Supabase SQL editor (in order: 0001 … 0005).
- Every table has RLS enabled with `user_id = auth.uid()` policies.

## Features (status)
1. Auth (Google + email) — done
2. Photo/text logging — done: `/add` is a bottom-sheet logger (describe/photo box + recent foods; search, barcode and manual entry are secondary views). Browser compresses + uploads to `food-photos/<uid>/`, `/api/analyze` sends it to Claude (`src/lib/ai.ts`, structured output), user edits items, then saves.
3. Manual entry — done: Open Food Facts (search-a-licious API, Hebrew products) + USDA (Latin queries; `USDA_API_KEY` optional), barcode by typing digits, manual form, recent foods. Camera barcode scanning not done (no BarcodeDetector in iOS Safari).
4. Daily dashboard + goals — done: `/` with `?d=` day navigation; goals + Mifflin-St Jeor calculator in `/settings`; `/progress` charts (calories, protein, weight) and workouts.
5. AI coach — done: `/coach`, streamed from `/api/coach`; context = profile, goals, today's log, 14-day history, workouts. History in `coach_messages`. Runs on `COACH_MODEL` (Sonnet); photo analysis on `MODEL` (Opus). The coach can propose diary entries via the `propose_food_log` tool (`src/lib/coach-log.ts`): the reply streams as NDJSON events, each proposal shows as a confirm card and is stored in `coach_messages.proposals`; nothing is saved until the user confirms (`logCoachProposal` in `actions.ts`). Home shows a daily AI feedback card (`src/lib/insight.ts`, today only, once something is logged), cached in `daily_insights` and regenerated only when its fingerprint (log, goals, part of day) changes.
6. Integrations — **paused**: the Settings UI, the Hevy sync button and the published shortcut were removed; the server side below is kept dormant (data already synced still shows). Restore the UI from git history (`src/app/(app)/settings/integrations.tsx`, `progress/progress-forms.tsx`, `public/MyCal.shortcut`).
   - Apple Health: iOS Shortcut POSTs to `/api/health` with `Authorization: Bearer <profiles.ingest_token>`; handled by the `ingest_health` SECURITY DEFINER function (no service-role key needed). Weight is app-only by design: the route ignores `weight_kg` from the Shortcut. The token-free shortcut is published at `public/MyCal.shortcut` (installed/run from Settings; it asks for the token once and keeps it in `mycal-token.txt`). Setup instructions are in `/settings`.
   - Hevy: API key stored in `profiles.hevy_api_key`, synced server-side on demand (`syncHevy` in `src/app/actions.ts`).

7. Navigation: 5 tabs — בית `/`, אוכל `/add`, צ׳אט `/coach` (Milo), התקדמות `/progress`, פרופיל `/settings`. Home: day ring (tap cycles left / eaten / macro split), tappable macro cards, water tracker (`daily_water`), meal timeline. (A Learn/lessons tab existed briefly and was removed.)
8. Optimistic UI: food adds/edits/deletes go through `PendingEntriesProvider` (`src/components/pending-entries.tsx`): shown at once, saved in the background with client-made UUIDs (`addEntries` treats a duplicate key as already saved), reconciled by id when fresh server data arrives, rolled back or kept with a retry on failure; unsaved adds persist in localStorage. Delete has a 4.5 s undo before the server call. Water debounces to one latest-wins save. Chat keeps unsent messages with "לשלוח שוב".

9. Onboarding — `/onboarding` (outside the tab layout), 9 steps in `src/app/onboarding/wizard.tsx`; schema + cookie in `src/lib/onboarding.ts`. State on `profiles` (migration 0005: `onboarding_completed`, `_completed_at`, `profile_setup_version`, resume `onboarding_step`/`onboarding_draft`, diet/allergies/meal prefs). `src/lib/supabase/proxy.ts` redirects signed-in users with `onboarding_completed = false` to `/onboarding` (DB is the truth; cookie `mc_onboarded` = user id caches "done"; lookup errors never block). `completeOnboarding` marks done only after the update succeeds; `?mode=edit` (Profile → "עריכת הפרטים האישיים") reuses the wizard without resetting completion. `suggestGoals` guardrails: sex optional (neutral constant), no deficit under 18, loss = min(15%, 500 kcal) and never below BMR, null when age/height/weight missing.

## Code map
- `src/app/(app)/` — signed-in pages with the bottom nav; `src/app/actions.ts` — server actions (call `refresh()` after mutations; no data caching is used).
- `src/lib/data.ts` — server-only data access (Supabase, RLS); `src/lib/dates.ts` — day math in the user's timezone (`profiles.timezone`), entries keyed by `food_entries.log_date`.
- With `cacheComponents`, anything reading cookies/searchParams/`usePathname` must sit inside `<Suspense>`.

## Commands
- `npm run dev` — dev server (http://localhost:3000)
- `npm run build` / `npm run lint`
