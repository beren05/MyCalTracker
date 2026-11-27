"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { CoachEvent } from "@/lib/coach-log";
import type { CoachMessage, FoodProposal } from "@/lib/types";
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
};

export function CoachChat({ initial }: { initial: CoachMessage[] }) {
  const [messages, setMessages] = useState<Msg[]>(() =>
    initial.map((m) => ({ ...m, proposals: m.proposals ?? [], dbId: m.id })),
  );
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const router = useRouter();
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || streaming) return;
    setInput("");
    setStreaming(true);
    const assistantId = `a-${Date.now()}`;
    setMessages((m) => [
      ...m,
      { id: `u-${Date.now()}`, role: "user", content: message, proposals: [], dbId: null },
      { id: assistantId, role: "assistant", content: "", proposals: [], dbId: null },
    ]);
    const patch = (fn: (x: Msg) => Msg) =>
      setMessages((m) => m.map((x) => (x.id === assistantId ? fn(x) : x)));
    const append = (chunk: string) => patch((x) => ({ ...x, content: x.content + chunk }));
    const addProposal = (p: FoodProposal) => patch((x) => ({ ...x, proposals: [...x.proposals, p] }));
    const handle = (event: CoachEvent) => {
      if (event.type === "text") append(event.text);
      else if (event.type === "proposal") addProposal(event.proposal);
      else if (event.type === "done") patch((x) => ({ ...x, dbId: event.id }));
    };

    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      if (!res.ok || !res.body) {
        const json = await res.json().catch(() => ({}));
        append(`⚠️ ${json.error ?? "שגיאה"}`);
        return;
      }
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
    } catch {
      append("\n\n⚠️ החיבור נקטע, נסה/י שוב.");
    } finally {
      setStreaming(false);
      // New messages are in the DB now; drop the client-cached coach page.
      router.refresh();
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-3">
      {messages.length === 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted">
            המאמן רואה את היעדים שלך, מה אכלת, משקל, צעדים ואימונים מהשבועיים האחרונים.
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
                    ? "self-start rounded-ss-md bg-accent text-accent-foreground"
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
            {m.proposals.map((p, i) => (
              <ProposalCard key={i} messageId={m.dbId} index={i} proposal={p} />
            ))}
          </Fragment>
        ))}
        <div ref={bottomRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        className="sticky bottom-0 mt-auto flex gap-2 rounded-2xl border border-border bg-surface p-2 shadow-sm transition-colors focus-within:border-foreground"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onFocus={() =>
            // Wait for the keyboard animation, then keep the latest message in view.
            setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" }), 350)
          }
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void send(input);
            }
          }}
          rows={1}
          enterKeyHint="send"
          aria-label="הודעה למאמן"
          placeholder="שאל/י את המאמן…"
          className="max-h-32 flex-1 resize-none bg-transparent px-2 py-2 outline-none"
        />
        <button
          disabled={streaming || !input.trim()}
          className="h-11 shrink-0 self-end rounded-xl bg-accent px-4 font-semibold text-accent-foreground transition-opacity disabled:opacity-40"
        >
          שליחה
        </button>
      </form>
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
