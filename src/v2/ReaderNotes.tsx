import { shortcut } from "./shortcut";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { command } from "./api";
import { Icon } from "./Icon";
import { RichText } from "./Reader";
import { quoteText, providerNames, type Provider, type Annotation } from "./types";

// Position the compact thread beside the line the reader clicked, even when
// a multi-paragraph highlight starts in another block.
export function useNotePlacement(reader: RefObject<HTMLElement>, focused: string | null,
  trigger: { element: HTMLElement; line: number } | null, mode: string) {
  useLayoutEffect(() => {
    const area = reader.current;
    if (!focused || !area) return;
    const group = document.getElementById("reader-note-" + focused)?.closest<HTMLElement>(".reader-margin-notes");
    const row = group?.parentElement;
    if (!group || !row) return;
    const place = () => {
      if (getComputedStyle(group).position !== "absolute") return;
      const bounds = area.getBoundingClientRect();
      const toolbar = area.querySelector(".reading-toolbar")?.getBoundingClientRect();
      const top = (toolbar && toolbar.top <= bounds.top + 1 ? toolbar.bottom : bounds.top) + 6;
      const bottom = bounds.bottom - 6;
      const anchor = trigger?.element.isConnected ? trigger.element :
        row.querySelector<HTMLElement>(`[data-note-id="${CSS.escape(focused)}"]`) || row.querySelector(".margin-note");
      const lines = Array.from(anchor?.getClientRects() || []);
      const line = (trigger?.element === anchor && lines[trigger.line]) || lines.find(rect => rect.bottom > top && rect.top < bottom);
      if (!line || line.bottom < top || line.top > bottom) {
        group.style.setProperty("--note-visibility", "hidden");
        return;
      }
      const selection = anchor!.getBoundingClientRect();
      const fitsBesideSelection = Math.max(bottom - selection.bottom, selection.top - top) >= Math.min(160, group.scrollHeight) + 6;
      const source = fitsBesideSelection ? selection : line;
      const below = bottom - source.bottom - 6;
      const above = source.top - top - 6;
      const putBelow = below >= group.scrollHeight || below >= above;
      const space = Math.max(1, putBelow ? below : above);
      const origin = row.getBoundingClientRect();
      const x = Math.max(bounds.left + 8, Math.min(line.left, bounds.right - group.offsetWidth - 8));
      group.style.setProperty("--note-height", space + "px");
      group.style.setProperty("--note-left", (x - origin.left) + "px");
      group.style.setProperty("--note-top", ((putBelow ? source.bottom + 6 : source.top - group.offsetHeight - 6) - origin.top) + "px");
      group.style.setProperty("--note-visibility", "visible");
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(area); observer.observe(group); observer.observe(row);
    area.addEventListener("scroll", place, { passive: true });
    return () => { observer.disconnect(); area.removeEventListener("scroll", place); };
  }, [reader, trigger, focused, mode]);
}

export function MarginCard({ note, paperId, active, onSelect, onDismiss, onPreview, provider, busy, responding, onAsk, onStop }: {
  provider: Provider; busy: boolean; responding: boolean; onAsk: () => Promise<unknown>; onStop: () => void;
  note: Annotation; paperId: string; active: boolean; onSelect: () => void; onDismiss: () => void; onPreview: () => void;
}) {
  const date = new Date(note.savedAt);
  const body = useRef<HTMLParagraphElement>(null);
  const card = useRef<HTMLElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const pending = useRef(false);
  const attempt = useRef<{ id: string; body: string }>();
  const [replying, setReplying] = useState(false);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [overflows, setOverflows] = useState(false);
  const editing = replying && active;
  const [asking, setAsking] = useState(false);
  async function invite() {
    if (asking || busy) return;
    setAsking(true); setError(""); onSelect();
    try { await onAsk(); } catch (e) { setError((e as Error).message); }
    finally { setAsking(false); }
  }
  function openThread() {
    onSelect();
    setReplying(true);
  }
  useEffect(() => {
    if (!active) setReplying(false);
  }, [active]);
  useLayoutEffect(() => {
    if (editing) input.current?.focus({ preventScroll: true });
  }, [editing]);
  useLayoutEffect(() => {
    const el = input.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = el.scrollHeight + "px";
  }, [editing, draft]);

  async function sendReply() {
    const text = draft.trim();
    if (!text || pending.current) return;
    pending.current = true;
    setSaving(true); setError("");
    if (attempt.current?.body !== text) attempt.current = { id: crypto.randomUUID(), body: text };
    try {
      await command("annotations/reply", { ...attempt.current, paperId, annotationId: note.annotationId });
      setDraft("");
      attempt.current = undefined;
      input.current?.focus({ preventScroll: true });
    } catch (e) { setError((e as Error).message); }
    finally { pending.current = false; setSaving(false); }
  }
  useLayoutEffect(() => {
    if (active || !body.current) return;
    const el = body.current;
    const measure = () => setOverflows(el.scrollHeight > el.clientHeight + 1);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [active, note.body]);

  return <section ref={card} id={`reader-note-${note.annotationId}`} tabIndex={0} className="reader-margin-card" data-active={active}
    aria-label={note.body ? "批注" : "高亮"} onClick={e => {
      if ((e.target as Element).closest("button, form") || window.getSelection()?.type === "Range") return;
      openThread();
    }} onKeyDown={e => {
      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
      if (active && e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        const marker = card.current?.closest(".reader-annotated-row")?.querySelector<HTMLButtonElement>(".margin-note");
        const returnTarget = marker?.getClientRects().length ? marker : card.current;
        onDismiss();
        returnTarget?.focus({ preventScroll: true });
      } else if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault(); openThread();
      }
    }}>
    <div className="reader-note-meta">
      <strong>{note.author === "codex" ? "Codex" : "我"}</strong>
      <time dateTime={note.savedAt}>{date.toLocaleDateString("zh-CN", { month: "short", day: "numeric" })}</time>
      <button title={`查看原 PDF 第 ${note.page} 页`} aria-label={`查看原 PDF 第 ${note.page} 页`} onClick={onPreview}><Icon name="source" size={13} /></button>
    </div>
    <p ref={body} data-clamped={!active}><RichText text={note.body || quoteText(note)} /></p>
    {overflows && !active && <button className="note-more" aria-expanded={false} onClick={openThread}>展开全文</button>}
    {!!note.replies?.length && active && <ol className="note-replies" aria-label="批注回复">{note.replies.map(reply =>
      <li key={reply.id}>
        <div className="reader-note-meta"><strong>{reply.author === "agent" ? providerNames[reply.provider || "builtin"] : "我"}</strong><time dateTime={reply.savedAt}>
          {new Date(reply.savedAt).toLocaleString("zh-CN", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
        </time></div>
        <p><RichText text={reply.body} /></p>
      </li>)}</ol>}
    {responding && <div role="status" className="note-progress"><i className="pulse-dot"/>{providerNames[provider]} 正在回复…<button onClick={onStop}>停止</button></div>}
    {!active && !!note.replies?.length && <button className="note-more" onClick={onSelect}>{note.replies.length} 条回复</button>}
    {active && !responding && <div className="note-actions">
      {!editing && <button onClick={openThread}>回复</button>}
      <button disabled={busy || asking || !!draft.trim()} onClick={() => void invite()}
        title={draft.trim() ? "先保存这条回复" : "将选文和批注发到当前对话" + (provider === "builtin" ? "，完成后使用 1 次免费提问" : "")}>
        <Icon name="chat" size={13}/>请 {providerNames[provider]} 回复</button>
    </div>}
    {error && !editing && <small role="alert">{error}</small>}
    {editing && <form className="note-reply-form" aria-label="回复批注" aria-busy={saving} onSubmit={e => { e.preventDefault(); void sendReply(); }}>
      <textarea ref={input} rows={1} maxLength={12000} aria-label="回复内容" placeholder="回复…" readOnly={saving} value={draft}
        onChange={e => setDraft(e.target.value)} onKeyDown={e => {
          if (!e.nativeEvent.isComposing && e.keyCode !== 229 && e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault(); void sendReply();
          }
        }} />
      <button type="submit" className="comment-save" aria-label="发送回复" title={`发送回复（${shortcut("Enter")}）`} disabled={saving || !draft.trim()}><Icon name="arrow" size={14} /></button>
      {error && <small role="alert">{error}</small>}
    </form>}
  </section>;
}
