"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { addEntries, deleteEntry, updateEntryValues } from "@/app/actions";
import { useToast } from "@/components/toast";
import type { FoodEntry, NewEntry } from "@/lib/types";

/**
 * Optimistic food diary. Adds, edits and deletions show up at once; the server
 * call runs in the background and the result is reconciled when fresh server
 * data arrives (matched by id; adds use client-made UUIDs, so a retry can't
 * duplicate). Failures roll back or stay visible with a retry, never silently.
 * Unsaved adds are kept in localStorage so closing the app doesn't lose them.
 */

type Status = "saving" | "saved" | "failed";
type Add = { entry: FoodEntry; payload: NewEntry & { id: string }; status: Status };
type Edit = { patch: EditValues; status: Status };
type Del = { status: "waiting" | "deleting" | "done" };

export type EditValues = Pick<
  FoodEntry,
  "name" | "serving_description" | "meal" | "calories" | "protein_g" | "carbs_g" | "fat_g" | "fiber_g"
>;

export type ShownEntry = FoodEntry & { pending?: "saving" | "failed" };

type Ctx = {
  add: (date: string, entries: NewEntry[]) => void;
  retryAdd: (id: string) => void;
  discardAdd: (id: string) => void;
  edit: (id: string, values: EditValues) => void;
  remove: (entry: Pick<FoodEntry, "id" | "name">) => void;
  merge: (date: string, server: FoodEntry[]) => ShownEntry[];
  reconcile: (serverIds: string[]) => void;
};

const PendingContext = createContext<Ctx | null>(null);
const STORAGE_KEY = "mycal.pending-adds.v1";
const UNDO_MS = 4500;

export function PendingEntriesProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [adds, setAdds] = useState<Record<string, Add>>({});
  const [edits, setEdits] = useState<Record<string, Edit>>({});
  const [dels, setDels] = useState<Record<string, Del>>({});
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const recent = useRef(new Map<string, number>());
  // Retry buttons call back into send/edit/remove; going through this ref keeps
  // those callbacks from referring to themselves (and always uses the latest).
  const api = useRef<{
    send: (date: string, batch: Add[]) => Promise<void>;
    edit: Ctx["edit"];
    remove: Ctx["remove"];
  } | null>(null);
  const addsRef = useRef(adds);
  useEffect(() => {
    addsRef.current = adds;
  }, [adds]);

  const send = useCallback(
    async (date: string, batch: Add[]) => {
      const ids = batch.map((a) => a.payload.id);
      let result: Awaited<ReturnType<typeof addEntries>>;
      try {
        result = await addEntries(date, batch.map((a) => a.payload));
      } catch {
        result = { error: "אין חיבור כרגע. הפריט נשמר במכשיר, נסו שוב." };
      }
      setAdds((cur) => {
        const next = { ...cur };
        for (const id of ids) if (next[id]) next[id] = { ...next[id], status: result?.error ? "failed" : "saved" };
        return next;
      });
      if (result?.error) {
        toast(result.error, "error", {
          label: "לנסות שוב",
          onClick: () => {
            setAdds((cur) => {
              const next = { ...cur };
              for (const id of ids) if (next[id]) next[id] = { ...next[id], status: "saving" };
              return next;
            });
            void api.current?.send(date, ids.map((id) => addsRef.current[id]).filter(Boolean));
          },
        });
      }
    },
    [toast],
  );

  // Restore unsaved adds from a previous session and retry them (idempotent by id).
  useEffect(() => {
    let stored: Add[] = [];
    try {
      stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    } catch {}
    if (!stored.length) return;
    const restored = Object.fromEntries(stored.map((a) => [a.payload.id, { ...a, status: "saving" as const }]));
    // Restoring external (localStorage) state on mount, then syncing it to the server.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAdds((cur) => ({ ...restored, ...cur }));
    const byDate = new Map<string, Add[]>();
    for (const a of Object.values(restored)) byDate.set(a.entry.log_date, [...(byDate.get(a.entry.log_date) ?? []), a]);
    for (const [date, batch] of byDate) void send(date, batch);
  }, [send]);

  // Persist what isn't confirmed yet.
  useEffect(() => {
    const unsaved = Object.values(adds).filter((a) => a.status !== "saved");
    try {
      if (unsaved.length) localStorage.setItem(STORAGE_KEY, JSON.stringify(unsaved));
      else localStorage.removeItem(STORAGE_KEY);
    } catch {}
  }, [adds]);

  const add = useCallback<Ctx["add"]>(
    (date, entries) => {
      // Ignore an identical add within 1.5 s: a double tap, not a second portion.
      const sig = date + JSON.stringify(entries.map((e) => [e.name, e.calories, e.meal]));
      const now = Date.now();
      if (now - (recent.current.get(sig) ?? 0) < 1500) return;
      recent.current.set(sig, now);

      const batch: Add[] = entries.map((e) => {
        const id = crypto.randomUUID();
        return {
          payload: { ...e, id },
          status: "saving",
          entry: {
            id,
            log_date: date,
            eaten_at: new Date().toISOString(),
            meal: e.meal,
            name: e.name,
            serving_description: e.serving_description ?? null,
            calories: e.calories,
            protein_g: e.protein_g,
            carbs_g: e.carbs_g,
            fat_g: e.fat_g,
            fiber_g: e.fiber_g,
            sugar_g: e.sugar_g ?? null,
            sodium_mg: e.sodium_mg ?? null,
            source: e.source,
            photo_path: e.photo_path ?? null,
            ai_confidence: e.ai_confidence ?? null,
          },
        };
      });
      setAdds((cur) => ({ ...cur, ...Object.fromEntries(batch.map((a) => [a.payload.id, a])) }));
      void send(date, batch);
    },
    [send],
  );

  const retryAdd = useCallback<Ctx["retryAdd"]>(
    (id) => {
      const a = addsRef.current[id];
      if (!a) return;
      setAdds((cur) => ({ ...cur, [id]: { ...a, status: "saving" } }));
      void send(a.entry.log_date, [a]);
    },
    [send],
  );

  const discardAdd = useCallback<Ctx["discardAdd"]>((id) => {
    setAdds((cur) => {
      const next = { ...cur };
      delete next[id];
      return next;
    });
  }, []);

  const edit = useCallback<Ctx["edit"]>(
    (id, values) => {
      setEdits((cur) => ({ ...cur, [id]: { patch: values, status: "saving" } }));
      const run = async () => {
        let result: Awaited<ReturnType<typeof updateEntryValues>>;
        try {
          result = await updateEntryValues(id, values);
        } catch {
          result = { error: "אין חיבור כרגע. השינוי לא נשמר." };
        }
        if (!result?.error) {
          setEdits((cur) => (cur[id] ? { ...cur, [id]: { ...cur[id], status: "saved" } } : cur));
          return;
        }
        // Roll back to the server values and offer a retry.
        setEdits((cur) => {
          const next = { ...cur };
          delete next[id];
          return next;
        });
        toast(result.error, "error", { label: "לנסות שוב", onClick: () => api.current?.edit(id, values) });
      };
      void run();
    },
    [toast],
  );

  const remove = useCallback<Ctx["remove"]>(
    ({ id, name }) => {
      setDels((cur) => ({ ...cur, [id]: { status: "waiting" } }));
      const undo = () => {
        clearTimeout(timers.current.get(id));
        timers.current.delete(id);
        setDels((cur) => {
          const next = { ...cur };
          delete next[id];
          return next;
        });
      };
      toast(`${name} נמחק`, "ok", { label: "ביטול", onClick: undo });
      timers.current.set(
        id,
        setTimeout(async () => {
          timers.current.delete(id);
          setDels((cur) => (cur[id] ? { ...cur, [id]: { status: "deleting" } } : cur));
          let result: Awaited<ReturnType<typeof deleteEntry>>;
          try {
            result = await deleteEntry(id);
          } catch {
            result = { error: "אין חיבור כרגע. הפריט לא נמחק." };
          }
          if (!result?.error) {
            setDels((cur) => (cur[id] ? { ...cur, [id]: { status: "done" } } : cur));
            return;
          }
          undo(); // the entry comes back
          toast(result.error, "error", { label: "לנסות שוב", onClick: () => api.current?.remove({ id, name }) });
        }, UNDO_MS),
      );
    },
    [toast],
  );

  useEffect(() => {
    api.current = { send, edit, remove };
  }, [send, edit, remove]);

  const merge = useCallback<Ctx["merge"]>(
    (date, server) => {
      const serverIds = new Set(server.map((e) => e.id));
      const shown: ShownEntry[] = server
        .filter((e) => !dels[e.id])
        .map((e) => (edits[e.id] ? { ...e, ...edits[e.id].patch } : e));
      for (const a of Object.values(adds)) {
        if (a.entry.log_date !== date || serverIds.has(a.entry.id) || dels[a.entry.id]) continue;
        shown.push({
          ...a.entry,
          ...(edits[a.entry.id]?.patch ?? {}),
          pending: a.status === "failed" ? "failed" : "saving",
        });
      }
      return shown;
    },
    [adds, edits, dels],
  );

  const reconcile = useCallback<Ctx["reconcile"]>((serverIds) => {
    const ids = new Set(serverIds);
    setAdds((cur) => {
      const drop = Object.keys(cur).filter((id) => cur[id].status === "saved" && ids.has(id));
      if (!drop.length) return cur;
      const next = { ...cur };
      for (const id of drop) delete next[id];
      return next;
    });
    setEdits((cur) => {
      const drop = Object.keys(cur).filter((id) => cur[id].status === "saved");
      if (!drop.length) return cur;
      const next = { ...cur };
      for (const id of drop) delete next[id];
      return next;
    });
    setDels((cur) => {
      const drop = Object.keys(cur).filter((id) => cur[id].status === "done" && !ids.has(id));
      if (!drop.length) return cur;
      const next = { ...cur };
      for (const id of drop) delete next[id];
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ add, retryAdd, discardAdd, edit, remove, merge, reconcile }),
    [add, retryAdd, discardAdd, edit, remove, merge, reconcile],
  );
  return <PendingContext value={value}>{children}</PendingContext>;
}

export function usePendingEntries() {
  const ctx = useContext(PendingContext);
  if (!ctx) throw new Error("usePendingEntries must be used inside PendingEntriesProvider");
  return ctx;
}

/** The day's entries as the user should see them: server data + unsaved changes. */
export function useDayEntries(date: string, server: FoodEntry[]) {
  const { merge, reconcile } = usePendingEntries();
  useEffect(() => {
    reconcile(server.map((e) => e.id));
  }, [server, reconcile]);
  return merge(date, server);
}
