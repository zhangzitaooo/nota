// Shared by the upload form and both import endpoints. Match pdf_worker.py,
// which counts unique pages, including when the requested ranges overlap.
export function pageSelection(value = "all") {
  if (value === "all") return value;
  const invalid = () => new Error("请填写有效页码，例如 1-3,7，每次最多导入 500 页");
  if (typeof value !== "string" || !value || value.length > 512) throw invalid();
  const pages = new Set();
  for (const item of value.split(",")) {
    const match = /^(\d{1,5})(?:-(\d{1,5}))?$/.exec(item);
    if (!match) throw invalid();
    const start = Number(match[1]), end = Number(match[2] ?? start);
    if (start < 1 || end < start || end - start >= 500) throw invalid();
    for (let page = start; page <= end; page++) {
      pages.add(page);
      if (pages.size > 500) throw invalid();
    }
  }
  return value;
}
