import { lazy, Suspense, useMemo } from "react";
import type { SourceToken } from "./math";
import { mathTokens } from "./math";

// Opening a paper fetches its text and the typesetter in parallel. When
// the latter is already available we can paint math on the first render.
let readyFormula: typeof import("./Formula").default | undefined;
export async function preloadFormula() {
  const module = await import("./Formula");
  readyFormula = module.default;
  return module;
}
const LazyFormula = lazy(preloadFormula);

export function MathText({
  text,
  ranges,
  activeNote,
  formula = false,
  math = true,
  byline = false,
}: {
  text: string;
  ranges: [number, number, string][];
  activeNote?: string | null;
  formula?: boolean;
  math?: boolean;
  byline?: boolean;
}) {
  const Formula = readyFormula ?? LazyFormula;
  const tokens = useMemo<SourceToken[]>(
    () =>
      math
        ? mathTokens(text, formula, byline)
        : [{ start: 0, end: text.length, raw: text }],
    [text, formula, math, byline],
  );
  return (
    <>
      {tokens.map((t) => {
        const overlapping = ranges.filter(([a, z]) => a < t.end && z > t.start);
        if (t.tex !== undefined)
          return (
            <Suspense key={t.start} fallback={t.raw}><Formula
              raw={t.raw}
              tex={t.tex}
              start={t.start}
              end={t.end}
              display={!!t.display}
              noteId={overlapping.find(r => r[2] === activeNote)?.[2] || overlapping[0]?.[2]}
              active={overlapping.some(r => r[2] === activeNote)}
            /></Suspense>
          );
        const points = Array.from(
          new Set([
            t.start,
            t.end,
            ...overlapping.flatMap(([a, z]) => [
              Math.max(a, t.start),
              Math.min(z, t.end),
            ]),
          ]),
        ).sort((a, b) => a - b);
        return points.slice(0, -1).map((a, i) => {
          const z = points[i + 1],
            piece = text.slice(a, z);
          const matches = overlapping.filter(([s, e]) => a < e && z > s);
          const active = matches.find(r => r[2] === activeNote);
          return matches.length ? (
            <mark key={a} data-note-id={(active || matches[0])[2]} data-active={!!active}>{piece}</mark>
          ) : (
            piece
          );
        });
      })}
    </>
  );
}
