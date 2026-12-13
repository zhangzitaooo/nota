import { useMemo } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
export default function Formula({
  raw,
  tex,
  start,
  end,
  display,
  noteId, active,
}: {
  raw: string;
  tex: string;
  start: number;
  end: number;
  display: boolean;
  noteId?: string; active: boolean;
}) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: display,
        output: "htmlAndMathml",
        throwOnError: true,
        trust: false,
        strict: "ignore",
        maxExpand: 500,
        maxSize: 20,
      });
    } catch {
      return null;
    }
  }, [tex, display]);
  return (
    <span
      className={`math-source ${display ? "display-math" : "inline-math"} ${noteId ? "math-marked" : ""} ${html ? "" : "math-fallback"}`}
      data-note-id={noteId} data-active={active}
      data-math-source={raw}
      data-math-start={start}
      data-math-end={end}
      title={html ? raw : "此公式暂无法排版，保留原文"}
    >
      {html ? <span dangerouslySetInnerHTML={{ __html: html }} /> : raw}
    </span>
  );
}
