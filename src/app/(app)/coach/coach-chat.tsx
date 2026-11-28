"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { CoachEvent } from "@/lib/coach-log";
import type { CoachMessage, FoodProposal } from "@/lib/types";
import { Composer, draft } from "./composer";
import { ProposalCard } from "./proposal-card";

const SUGGESTIONS = [
  "מה כדאי לי לאכול לארוחת ערב לפי מה שנשאר היום?",
  "איך הייתה התזונה שלי בשבוע האחרון?",
  "אני מספיק/ה חלבון ביחס לאימונים?",
  "תן/י לי רעיון לנשנוש עשיר בחלבון",
  "אכלתי עכשיו חביתה משתי ביצים עם סלט ופרוסת לחם, תרשום לי",
];

type Msg = Pick<CoachMessage, "role" | "content" | "proposals"> & {
  /** React key; for a reply still streaming, a temporary one. */
  id: string;
  /** Saved message id, needed to confirm its cards (null until the reply is saved). */
  dbId: string | null;
  /** A user message that never reached the server; kept so it can be resent. */
  failed?: boolean;
};

/** No response headers within this time: treat the send as failed (offer resend). */
const CONNECT_TIMEOUT_MS = 30_000;

export function CoachChat({ initial }: { initial: CoachMessage[] }) {
  const [messages, setMessages] = useState<Msg[]>(() =>
    initial.map((m) => ({ ...m, proposals: m.proposals ?? [], dbId: m.id })),
  );
  const [input, setInput] = useState(() => draft.value); // text typed while loading carries over
  const [streaming, setStreaming] = useState(false);
  const inFlight = useRef(false); // blocks a double send before state updates land
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  /** True while the user is at (or near) the bottom: new content keeps them there. */
  const stick = useRef(true);
  const scrollerRef = useRef<HTMLElement | null>(null);

  const toBottom = () => {
    const s = scrollerRef.current;
    if (s) s.scrollTop = s.scrollHeight;
  };

  // Stick to the bottom. The chat scrolls inside the app shell's content area
  // (not the window), so find that element and pin it instantly whenever the
  // conversation grows (new message, streamed text, cards) or the area shrinks
  // (keyboard opening) — unless the user scrolled up to read. Runs again each
  // time the tab is shown, since hidden pages are kept alive between visits.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let scroller: HTMLElement | null = root.parentElement;
    while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement;
    if (!scroller) return;
    scrollerRef.current = scroller;
    const s = scroller;
    const pin = () => {
      if (stick.current) s.scrollTop = s.scrollHeight;
    };
    stick.current = true;
    pin();
    const raf = requestAnimationFrame(pin); // after fonts/markdown settle
    const onScroll = () => {
      stick.current = s.scrollHeight - s.scrollTop - s.clientHeight < 120;
    };
    s.addEventListener("scroll", onScroll, { passive: true });
    const ro = new ResizeObserver(pin);
    ro.observe(root);
    ro.observe(s);
    return () => {
      cancelAnimationFrame(raf);
      s.removeEventListener("scroll", onScroll);
      ro.disconnect();
    };
  }, []);

  async function send(text: string) {
    const message = text.trim();
    if (!message || inFlight.current) return;
    inFlight.current = true;
    stick.current = true; // sending always brings the conversation back into view
    setInput("");
    draft.value = "";
    setStreaming(true);
    const userId = `u-${Date.now()}`;
    const assistantId = `a-${Date.now()}`;
    setMessages((m) => [
      ...m.filter((x) => !(x.failed && x.content === message)),
      { id: userId, role: "user", content: message, proposals: [], dbId: null },
      { id: assistantId, role: "assistant", content: "", proposals: [], dbId: null },
    ]);
    // Never reached the server: drop the empty reply, keep the message for a resend.
    const failSend = () =>
      setMessages((m) =>
        m.filter((x) => x.id !== assistantId).map((x) => (x.id === userId ? { ...x, failed: true } : x)),
      );
    const patch = (fn: (x: Msg) => Msg) =>
      setMessages((m) => m.map((x) => (x.id === assistantId ? fn(x) : x)));
    const append = (chunk: string) => patch((x) => ({ ...x, content: x.content + chunk }));
    const addProposal = (p: FoodProposal) => patch((x) => ({ ...x, proposals: [...x.proposals, p] }));
    const handle = (event: CoachEvent) => {
      if (event.type === "text") append(event.text);
      else if (event.type === "proposal") addProposal(event.proposal);
      else if (event.type === "done") patch((x) => ({ ...x, dbId: event.id }));
    };

    let reached = false;
    let ok = false;
    const ctrl = new AbortController();
    const connectTimer = setTimeout(() => ctrl.abort(), CONNECT_TIMEOUT_MS);
    try {
      if (typeof navigator !== "undefined" && navigator.onLine === false) throw new Error("offline");
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
        signal: ctrl.signal,
      });
      clearTimeout(connectTimer);
      if (res.status === 401) {
        failSend();
        router.push("/login");
        return;
      }
      if (!res.ok || !res.body) {
        failSend();
        return;
      }
      reached = true;
      // Newline-delimited JSON events: text chunks, food cards, then "done".
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (line) handle(JSON.parse(line) as CoachEvent);
        }
      }
      ok = true;
    } catch {
      clearTimeout(connectTimer);
      if (reached) append("\n\n⚠️ החיבור נקטע באמצע התשובה. אפשר לשאול שוב.");
      else failSend();
    } finally {
      inFlight.current = false;
      setStreaming(false);
      // New messages are in the DB now; drop the client-cached coach page.
      if (ok || reached) router.refresh();
    }
  }

  return (
    <div ref={rootRef} className="flex flex-1 flex-col gap-3">
      {messages.length === 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">
            מילו רואה את היעדים שלך, מה אכלת, המשקל והפעילות מהשבועיים האחרונים, ויכול גם לרשום ארוחות בשבילך.
          </p>
          {SUGGESTIONS.map((s, i) => (
            <button
              key={s}
              type="button"
              onClick={() => send(s)}
              className="rise min-h-11 rounded-xl border border-border bg-surface px-3 py-2 text-start text-sm transition-colors hover:border-foreground"
              style={{ "--i": i } as CSSProperties}
            >
              {s}
            </button>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3">
        {messages.map((m) => (
          <Fragment key={m.id}>
            {(m.content || m.proposals.length === 0) && (
              <div
                className={`rise max-w-[88%] rounded-2xl px-3.5 py-2.5 text-[15px] leading-relaxed ${
                  m.role === "user"
                    ? `self-start rounded-ss-md bg-accent text-accent-foreground ${m.failed ? "opacity-60" : ""}`
                    : "self-end rounded-se-md border border-border bg-surface"
                }`}
              >
                {m.content ? (
                  m.role === "assistant" ? (
                    <Markdown text={m.content} />
                  ) : (
                    <p className="whitespace-pre-wrap">{m.content}</p>
                  )
                ) : (
                  <span className="flex gap-1 py-1.5 text-muted" aria-label="חושב">
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                    <span className="typing-dot" />
                  </span>
                )}
              </div>
            )}
            {m.failed && (
              <p role="alert" className="-mt-1 flex items-center gap-2 self-start text-sm text-danger">
                לא נשלח.
                <button
                  type="button"
                  onClick={() => send(m.content)}
                  className="min-h-11 px-1 font-semibold text-accent underline underline-offset-4"
                >
                  לשלוח שוב
                </button>
              </p>
            )}
            {m.proposals.map((p, i) => (
              <ProposalCard key={i} messageId={m.dbId} index={i} proposal={p} />
            ))}
          </Fragment>
        ))}
      </div>

      <Composer
        value={input}
        onChange={(v) => {
          draft.value = v;
          setInput(v);
        }}
        onSubmit={() => void send(input)}
        onFocus={() => {
          // The keyboard shrinks the scroll area; the resize observer keeps the
          // bottom in view. Re-attach first in case the user had scrolled up.
          stick.current = true;
          toBottom();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            void send(input);
          }
        }}
        canSend={!streaming && !!input.trim()}
      />
    </div>
  );
}

/** Minimal Markdown: paragraphs, bullet/numbered lists, **bold**, headings. */
function Markdown({ text }: { text: string }) {
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;

  const flush = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    blocks.push(
      <Tag
        key={blocks.length}
        className={`${list.ordered ? "list-decimal" : "list-disc"} flex flex-col gap-0.5 ps-5`}
      >
        {list.items.map((it, i) => (
          <li key={i}>{inline(it)}</li>
        ))}
      </Tag>,
    );
    list = null;
  };

  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const numbered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (bullet || numbered) {
      const ordered = Boolean(numbered);
      if (list && list.ordered !== ordered) flush();
      list ??= { ordered, items: [] };
      list.items.push((bullet ?? numbered)![1]);
      continue;
    }
    flush();
    if (!line.trim()) continue;
    const heading = line.match(/^#{1,4}\s+(.*)$/);
    blocks.push(
      heading ? (
        <p key={blocks.length} className="font-semibold">
          {inline(heading[1])}
        </p>
      ) : (
        <p key={blocks.length}>{inline(line)}</p>
      ),
    );
  }
  flush();
  return <div className="flex flex-col gap-2">{blocks}</div>;
}

function inline(s: string): ReactNode {
  return s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i}>{part.slice(2, -2)}</strong>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}
