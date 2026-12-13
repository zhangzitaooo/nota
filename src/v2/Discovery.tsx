import { useEffect, useRef, useState } from "react";
import { command } from "./api";
import { Icon } from "./Icon";
import type { LibraryPaper } from "./types";

type PaperMatch = { title: string; authors: string; year: string; id: string; summary: string };
export function asLink(input: string) {
  const value = input.trim();
  if (/^https?:\/\//i.test(value)) return value;
  const id = /^(?:arxiv:\s*)?((?:\d{4}\.\d{4,5}|[a-z-]+(?:\.[a-z]{2})?\/\d{7})(?:v\d+)?)$/i.exec(value)?.[1];
  return id ? "https://arxiv.org/abs/" + id : "";
}

function parseEntries(xml: string): PaperMatch[] {
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) throw Error("无法读取 arXiv 结果，请稍后重试");
  return Array.from(doc.querySelectorAll("entry")).flatMap(entry => {
    const field = (name: string) => entry.querySelector(name)?.textContent?.trim().replace(/\s+/g, " ") || "";
    const id = field("id").match(/^https?:\/\/arxiv.org\/abs\/(.+)$/)?.[1];
    if (!id || !asLink(id) || !field("title")) return [];
    const names = Array.from(entry.querySelectorAll("author name")).map(n => n.textContent);
    return [{ id, title: field("title"), year: field("published").slice(0,4), summary: field("summary"),
      authors: names.slice(0,3).join(", ") + (names.length > 3 ? " 等" : "") }];
  });
}

export function Discovery({ initial, library, onSelect, onOpen, onDirect }: {
  initial: string; library: LibraryPaper[]; onSelect: (match: PaperMatch) => void; onOpen: (id: string) => void; onDirect: () => void;
}) {
  const [query, setQuery] = useState(initial);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [results, setResults] = useState<PaperMatch[] | null>(null);
  const pending = useRef(false);
  const direct = asLink(query);
  async function search() {
    if (!query.trim() || pending.current) return;
    if (direct) { onSelect({ title: query, id: direct, authors: "", year: "", summary: "" }); return; }
    pending.current = true; setSearching(true); setError(""); setResults(null);
    try {
      const found = parseEntries((await command<{xml:string}>("discover", {query})).xml);
      const starts = (m: PaperMatch) => Number(m.title.toLowerCase().startsWith(query.trim().toLowerCase()));
      setResults(found.sort((a,b) => starts(b) - starts(a)));
    }
    catch (e) { setError((e as Error).message); }
    finally { setSearching(false); pending.current = false; }
  }
  useEffect(() => { if (initial && !asLink(initial)) void search(); }, []);
  return <form onSubmit={e => { e.preventDefault(); void search(); }}>
    <div className="import-url-field"><Icon name="search" size={18}/>
      <input data-initial-focus autoFocus placeholder="输入英文标题、关键词或 arXiv 编号" value={query} aria-label="搜索 arXiv"
        maxLength={240} readOnly={searching} onChange={e => { setQuery(e.target.value); setError(""); setResults(null); }} />
      <button className="home-import" disabled={!query.trim() || searching}>{searching ? "查找中" : direct ? "下一步" : "搜索"}</button>
    </div>
    {error && <p role="alert" className="form-error">{error}</p>}
    {!results && !searching && !error && <div className="search-ideas">
      <p>搜索词会发送给 arXiv。选定论文后，再确认要读的页码。</p>
      {["Darwin Gödel Machine", "ReAct", "Attention Is All You Need"].map(word =>
        <button type="button" key={word} onClick={() => setQuery(word)}>{word}</button>)}
    </div>}
    {results && <div className="discovery-results">
      <p role="status">{results.length ? `arXiv · ${results.length} 条结果` : "没找到匹配的论文。试试英文标题或直接导入 PDF。"}</p>
      {results.map(match => {
        const existing = library.find(p => p.fileName?.includes(match.id)) || library.find(p => p.title?.trim().toLowerCase() === match.title.toLowerCase());
        return <article key={match.id}>
          <h3><a href={"https://arxiv.org/abs/" + match.id} target="_blank" rel="noreferrer">{match.title} <Icon name="source" size={12}/></a></h3>
          <small>{match.year} · {match.authors}</small>
          <details><summary>查看摘要</summary><p>{match.summary}</p></details>
          <div>{existing && <button type="button" onClick={() => onOpen(existing.id)}>打开库中版本</button>}
            <button type="button" className="select-paper" onClick={() => onSelect(match)}>选择这篇<Icon name="chevron" size={14}/></button></div>
        </article>;
      })}
    </div>}
    <button className="import-instead" type="button" onClick={onDirect}>已有 PDF 或链接？直接导入</button>
  </form>;
}
