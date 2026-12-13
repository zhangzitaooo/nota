import { shortcut } from "./shortcut";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Paper, Annotation, ReadingMode, ReadingPosition, Segment } from "./types";
import { quoteText } from "./types";
import { Icon } from "./Icon";
import { PanelResizer, usePanelWidth } from "./PanelResizer";

export type Pane = "agent" | "notes" | "find";
export function ReaderTools({ paper, page, previous, onBack, onJump, pane, toggle, count }: {
  paper: Paper; page: number; previous: ReadingPosition | null; onBack: () => void;
  onJump: (id: string) => void; pane: Pane | null; toggle: (v: Pane) => void; count: number;
}) {
  const [target, setTarget] = useState<string | null>(null);
  const [error, setError] = useState("");
  const pageButton = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  function edit() { setTarget(String(page)); setError(""); }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.isComposing || document.querySelector("dialog[open]") || !(e.metaKey || e.ctrlKey) || e.altKey) return;
      switch (e.key.toLowerCase()) {
        case "f":
          e.preventDefault();
          setTarget(null);
          if (pane !== "find") toggle("find");
          else document.querySelector<HTMLInputElement>(".reader-index input")?.select();
          break;
        case "g": e.preventDefault(); edit(); break;
      }
    }
    function close(e: PointerEvent) { if (!root.current?.contains(e.target as Node)) setTarget(null); }
    window.addEventListener("keydown", key);
    document.addEventListener("pointerdown", close);
    return () => { window.removeEventListener("keydown", key); document.removeEventListener("pointerdown", close); };
  }, [pane, toggle, page]);
  const total = paper.sourcePages || paper.pages.at(-1) || 1;
  return <>
    {previous && <button className="return-place" onClick={onBack} title="返回跳转前的位置"><Icon name="back" size={15}/>回到第 {previous.page} 页</button>}
    <div className="jump-page" ref={root}>
      <button ref={pageButton} title={`跳到原文页码  ${shortcut("G")}`} aria-label={`当前第 ${page} 页，跳转页码`} aria-expanded={target !== null}
        onClick={() => target === null ? edit() : setTarget(null)}>{page} <span>/ {total} 页</span></button>
      {target !== null && <form className="page-entry" onSubmit={e => {
        e.preventDefault();
        const block = paper.blocks.find(b => b.page === Number(target));
        if (!block || !/^\d+$/.test(target)) { setError("该页未导入或没有可定位的正文"); return; }
        onJump(block.id); setTarget(null); pageButton.current?.focus();
      }} onKeyDown={e => { if (e.key === "Escape") { e.stopPropagation(); setTarget(null); pageButton.current?.focus(); } }}>
        <label>跳到原 PDF 第 <input autoFocus inputMode="numeric" aria-label="原 PDF 页码" value={target} onFocus={e => e.target.select()}
          onChange={e => { setError(""); setTarget(e.target.value); }} /> 页</label>
        <button className="home-import">跳转</button>
        {paper.pages.length < total && <small>已导入第 {paper.pages.join("、")} 页</small>}
        {error && <small role="alert">{error}</small>}
      </form>}
    </div>
    <button title={`查找原文和译文  ${shortcut("F")}`} aria-label="文内查找" aria-expanded={pane === "find"} onClick={() => toggle("find")}><Icon name="search" size={17}/></button>
    <button title="批注与高亮" aria-label="批注与高亮" aria-expanded={pane === "notes"} onClick={() => toggle("notes")}>
      <Icon name="note" size={17}/>{count || null}
    </button>
  </>;
}

type Result = { id: string; page: number; text: string; segment?: string; start: number; lang: "en" | "zh"; reveal: boolean; note?: Annotation };
function excerpt(text: string, term: string) {
  const start = text.toLowerCase().indexOf(term);
  if (!term || start < 0) return text.slice(0, 140);
  return <>{start > 24 && "…"}{text.slice(Math.max(0, start - 24), start)}<strong>{text.slice(start, start + term.length)}</strong>{text.slice(start + term.length, start + term.length + 90)}</>;
}

export function ReaderIndex({ pane, paper, mode, notes, segments, onNote, onJump, onResize, onClose }: {
  pane: "find" | "notes"; paper: Paper; mode: ReadingMode; notes: Annotation[]; segments: Map<string, Segment[]>;
  onNote: (n: Annotation) => void; onJump: (id: string, segment?: string, offset?: number, reveal?: boolean, lang?: "zh" | "en") => void;
  onResize: (update: () => void) => void; onClose: () => void;
}) {
  const panel = usePanelWidth();
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [limit, setLimit] = useState(40);
  const [chosen, setChosen] = useState<Result | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const term = query.toLowerCase().trim();
  const entries = useMemo(() => {
    const result: Result[] = [];
    if (pane === "notes") {
      for (const note of notes) {
        const text = [note.body, quoteText(note), ...(note.replies || []).map(r => r.body)].filter(Boolean).join(" · ");
        if (text.toLowerCase().includes(term)) result.push({ id: note.blockId, page: note.page, text,
          start: note.startOffset, lang: note.language, reveal: false, note });
      }
    } else if (term) {
      for (const block of paper.blocks) {
        const group = segments.get(block.id);
        const add = (text: string, lang: "zh" | "en", seg?: Segment) => {
          if (text.toLowerCase().includes(term)) result.push({ id: block.id, page: block.page, text, lang, start: seg?.start || 0,
            segment: seg?.id, reveal: mode !== "bilingual" && mode !== lang && !!seg?.zh });
        };
        if (!group?.length || ["Formula","Code Block","Table"].includes(block.type)) add(block.text, "en");
        else for (const s of group) {
          if (!s.zh || s.zh !== s.source || mode !== "zh") add(s.source, "en", s);
          if (s.zh && (s.zh !== s.source || mode === "zh")) add(s.zh, "zh", s);
        }
      }
    }
    return result;
  }, [term, notes, paper, segments, mode, pane]);

  useLayoutEffect(() => {
    if (!chosen || chosen.note) return;
    const block = document.getElementById("block-" + chosen.id);
    const details = block?.querySelector("details");
    if (details) details.open = true;
    const span = Array.from(block?.querySelectorAll<HTMLElement>(".selectable") || [])
      .find(s => s.dataset.segment === chosen.segment && s.dataset.lang === chosen.lang);
    if (!span) return;
    // Paint the result without inserting a node into the source selection.
    const range = document.createRange();
    range.selectNodeContents(span);
    const walker = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const start = n.textContent?.toLowerCase().indexOf(term) ?? -1;
      if (start < 0 || n.parentElement?.closest(".katex")) continue;
      range.setStart(n, start); range.setEnd(n, start + term.length); break;
    }
    CSS.highlights?.set("nota-find", new Highlight(range));
    return () => { CSS.highlights?.delete("nota-find"); };
  }, [chosen, term, mode, notes, segments]);
  const visit = (i: number) => {
    const row = entries[i];
    if (!row) return;
    setCursor(i); setLimit(n => Math.max(n, i + 1));
    if (row.note) { setChosen(row); onNote(row.note); }
    else { setChosen(row); onJump(row.id, row.segment, row.start, row.reveal, row.lang); }
    requestAnimationFrame(() => list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" }));
  };
  const label = pane === "find" ? "文内查找" : "批注与高亮";
  return <aside className="reader-index" aria-label={label} style={{ width: panel.width }} onKeyDown={e => {
    if (e.key === "Escape" && !e.nativeEvent.isComposing) { e.stopPropagation(); onClose(); }
  }}>
    <PanelResizer width={panel.width} onWidth={width => onResize(() => panel.setWidth(width))} onEnd={panel.persist}/>
    <header><h2>{label}</h2><button aria-label="关闭侧栏" onClick={onClose}><Icon name="close" size={17}/></button></header>
    <label className="nota-search"><Icon name="search" size={16}/>
      <input type="text" autoFocus aria-label={pane === "find" ? "搜索原文和译文" : "搜索批注"} value={query} placeholder={pane === "find" ? "搜索原文和译文" : "搜索批注、原句或回复"}
        onChange={e => { setQuery(e.target.value); setCursor(0); setLimit(40); setChosen(null); if (list.current) list.current.scrollTop = 0; }}
        onKeyDown={e => {
          if (e.nativeEvent.isComposing || !entries.length) return;
          if (["Enter", "ArrowDown", "ArrowUp"].includes(e.key)) {
            e.preventDefault();
            const step = e.shiftKey || e.key === "ArrowUp" ? -1 : e.key === "Enter" && !chosen ? 0 : 1;
            visit((cursor + step + entries.length) % entries.length);
          }
        }} />
      {query && <button aria-label="清除搜索" onClick={() => { setQuery(""); setChosen(null); setCursor(0); }}><Icon name="close" size={14}/></button>}
    </label>
    <p role="status">{pane === "find" && !term ? "输入中文或英文，按回车定位到原句。" : entries.length ? (pane === "find" ? `${entries.length} 个句段 · ↑ ↓ 切换` : `${entries.length} 条记录`) :
      term ? "没有匹配项，试试更短的词。" : "选中一句话，点「高亮」或「批注」就会出现在这里。"}</p>
    <div className="index-list" ref={list}>
      {entries.slice(0,limit).map((r,i) => <button key={i} aria-current={i === cursor && (chosen !== null || pane === "notes") ? "true" : undefined}
        onClick={() => visit(i)}>
        <small>第 {r.page} 页 · {r.note ? r.note.kind === "highlight" ? "高亮" : "批注" : r.lang === "en" ? "原文" : "译文"}{r.reveal && " · 打开中英对照"}</small>
        <span>{excerpt(r.text,term)}</span></button>)}
      {limit < entries.length && <button onClick={() => setLimit(v => v + 40)}>显示更多</button>}
    </div>
  </aside>;
}
