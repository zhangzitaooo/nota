import { pageSelection } from "../../server/page-selection.mjs";
import { asLink, Discovery } from "./Discovery";
import type { LibraryPaper } from "./types";
import { useRef, useState } from "react";
import { command, importPdf } from "./api";
import { Icon } from "./Icon";
import { Modal } from "./Modal";

export function ImportDialog({ initial, library, onOpen, blocked, onClose, onImported }: {
  initial: { query?: string; file?: File }; library: LibraryPaper[]; onOpen: (id: string) => void; blocked: boolean; onClose: () => void; onImported: () => void }) {
  const [discover, setDiscover] = useState(initial.query !== undefined && !asLink(initial.query));
  const [url, setUrl] = useState(asLink(initial.query || ""));
  const [title, setTitle] = useState("");
  const [pages, setPages] = useState("");
  const [custom, setCustom] = useState(false);
  const [file, setFile] = useState<File | null>(initial.file || null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  function chooseFile(next?: File) {
    if (!next) return;
    if (!/\.pdf$/i.test(next.name) || !next.size) { setError("请选择有效的 PDF 文件"); if (input.current) input.current.value = ""; return; }
    setFile(next); setUrl(""); setTitle(""); setError("");
  }
  async function submit() {
    if (inFlight.current || blocked || (!file && !url.trim())) return;
    const selection = custom ? pages.replace(/\s/g,"").replace(/，/g,",").replace(/[–—]/g,"-") : "all";
    if (custom) {
      if (selection === "all") { setError("请选择全文或填写具体页码"); return; }
      try { pageSelection(selection); }
      catch (e) { setError((e as Error).message); return; }
    }
    if (file && (!/\.pdf$/i.test(file.name) || !file.size || file.size > 30 * 1024 * 1024)) { setError("请选择有效的 PDF，文件不能超过 30 MB"); return; }
    if (!file) {
      try { const parsed = new URL(asLink(url)); if (!["http:", "https:"].includes(parsed.protocol) || parsed.username || parsed.password) throw Error(); }
      catch { setError("请粘贴 PDF 链接、arXiv 链接或编号"); return; }
    }
    inFlight.current = true; setBusy(true); setError("");
    try {
      if (file) await importPdf(file, selection);
      else await command("import/url", { url: asLink(url), pages: selection });
      onImported();
    } catch (e) { setError((e as Error).message); }
    finally { inFlight.current = false; setBusy(false); }
  }
  return <Modal title={discover ? "在 arXiv 找论文" : "导入论文"} label="导入论文" className="import-modal" busy={busy} onClose={onClose}>
    <div hidden={!discover}>{initial.query !== undefined && <Discovery initial={initial.query} library={library} onOpen={onOpen}
      onDirect={() => setDiscover(false)} onSelect={m => { setUrl(asLink(m.id)); setTitle(m.title); setFile(null); setError(""); setDiscover(false); }}/>}</div>
    {!discover && <form noValidate onSubmit={e => { e.preventDefault(); void submit(); }}>
      {initial.query !== undefined && <button type="button" className="back-to-search" onClick={() => setDiscover(true)}><Icon name="back" size={14}/>返回查找</button>}
      {title && <h3>{title}</h3>}
      <div className="import-url-field"><Icon name="link" size={18} /><input data-initial-focus aria-label="论文链接" aria-invalid={!!error && !file} aria-describedby={error ? "import-error" : undefined}
        placeholder="粘贴 PDF 链接、arXiv 链接或编号" value={url} maxLength={8192} disabled={busy} type="text" autoComplete="off" spellCheck={false}
        onChange={e => { setTitle(""); setUrl(e.target.value); setError(""); setFile(null); if (input.current) input.current.value = ""; }} /></div>
      <div className="import-divider" aria-hidden="true"><span>或</span></div>
      <div className={`import-upload ${dragging ? "is-dragging" : ""} ${file ? "has-file" : ""}`}
        onDragOver={e => { e.preventDefault(); if (!busy) setDragging(true); }} onDragLeave={e => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setDragging(false); }}
        onDrop={e => { e.preventDefault(); setDragging(false); if (!busy) chooseFile(e.dataTransfer.files[0]); }}>
        <label><Icon name={file ? "file" : "upload"} size={22} /><span>{file?.name || "选择或拖入 PDF，最大 30 MB"}</span>
          <input ref={input} type="file" accept=".pdf,application/pdf" aria-label="选择 PDF 文件" disabled={busy} onChange={e => chooseFile(e.target.files?.[0])} /></label>
        {file && <button type="button" aria-label="移除文件" disabled={busy} onClick={() => { setFile(null); if (input.current) input.current.value = ""; }}><Icon name="close" size={16} /></button>}
      </div>
      <div className="page-choice"><span>解析范围</span>
        <button type="button" aria-pressed={!custom} disabled={busy} onClick={() => { setCustom(false); setError(""); }}>全文</button>
        <button type="button" aria-pressed={custom} disabled={busy} onClick={() => { setCustom(true); setError(""); }}>指定页码</button>
        {custom && <input autoFocus aria-label="指定页码" maxLength={512} disabled={busy} placeholder="例如 1-3,7" value={pages} onChange={e => { setPages(e.target.value); setError(""); }}/>}
      </div>
      <p className="import-hint">确认后会将所选页面上传至 OXR 解析。论文和笔记保存在本机。</p>
      {error && <p className="form-error" id="import-error" role="alert">{error}</p>}
      {blocked && <p className="form-notice" role="status">当前任务结束后即可导入</p>}
      <footer><button className="home-import full" disabled={busy || blocked || (!file && !url.trim())}>{busy && <i className="control-spinner" aria-hidden="true" />}{busy ? (file ? "正在导入…" : "正在下载…") : "导入并解析"}</button></footer>
    </form>}
  </Modal>;
}
