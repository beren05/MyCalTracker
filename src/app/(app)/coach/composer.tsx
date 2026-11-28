"use client";

import { useState, type FocusEventHandler, type KeyboardEventHandler } from "react";

/**
 * What's typed in the composer, shared between the loading placeholder and the
 * real chat, so text typed before the history arrives carries over.
 */
export const draft = { value: "" };

/**
 * The chat composer, docked 12px above the nav. The dock is sticky with a fade
 * in the page background, so messages slide under it cleanly while scrolling.
 */
export function Composer({
  value,
  onChange,
  onSubmit,
  onFocus,
  onKeyDown,
  canSend,
}: {
  value: string;
  onChange: (v: string) => void;
  onSubmit: () => void;
  onFocus?: FocusEventHandler<HTMLTextAreaElement>;
  onKeyDown?: KeyboardEventHandler<HTMLTextAreaElement>;
  canSend: boolean;
}) {
  return (
    <div className="sticky bottom-0 z-10 mt-auto -mx-4 bg-linear-to-t from-background from-60% to-transparent px-4 pt-6 pb-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit();
        }}
        className="flex gap-2 rounded-2xl border border-border bg-surface p-2 shadow-sm transition-colors focus-within:border-foreground"
      >
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onFocus={onFocus}
          onKeyDown={onKeyDown}
          rows={1}
          enterKeyHint="send"
          aria-label="הודעה למילו"
          placeholder="מה תרצו לשאול את מילו?"
          className="max-h-32 flex-1 resize-none bg-transparent px-2 py-2 outline-none"
        />
        <button
          disabled={!canSend}
          className="h-11 shrink-0 self-end rounded-xl bg-accent px-4 font-semibold text-accent-foreground transition-opacity disabled:opacity-40"
        >
          שליחה
        </button>
      </form>
    </div>
  );
}

/**
 * Shown while the conversation loads: quiet placeholder bubbles plus a working
 * composer (typing is kept in `draft`; sending waits for the history).
 */
export function ChatPending() {
  const [value, setValue] = useState(() => draft.value);
  return (
    <div className="flex flex-1 flex-col gap-3" aria-busy>
      <div aria-hidden className="flex flex-col gap-3 pt-2">
        <div className="skeleton h-14 w-3/4 self-end rounded-2xl" />
        <div className="skeleton h-10 w-1/2 self-start rounded-2xl" />
        <div className="skeleton h-20 w-4/5 self-end rounded-2xl" />
      </div>
      <Composer
        value={value}
        onChange={(v) => {
          draft.value = v;
          setValue(v);
        }}
        onSubmit={() => {}}
        canSend={false}
      />
    </div>
  );
}
