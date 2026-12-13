// Only explicit searches leave Nota. arXiv asks for a single connection with
// at least three seconds between queries. Cache recent results in memory.
export function createSearch(fetchQuery = fetch) {
  const cache = new Map();
  let busy = false, next = 0;
  return async function search(input) {
    if (typeof input !== "string" || input.length > 240) throw Error("请输入 1 到 240 个字符的标题或关键词");
    const query = input.trim().replace(/[\s":()]+/g, " ").trim();
    if (!query) throw Error("请输入论文标题或关键词");
    const hit = cache.get(query);
    if (hit?.expires > Date.now()) return hit.xml;
    if (busy || next > Date.now()) throw Error("arXiv 限制查询频率，请稍等 3 秒再试");
    busy = true;
    next = Date.now() + 3000;
    try {
      const url = new URL("https://export.arxiv.org/api/query");
      url.searchParams.set("search_query", query.split(" ").map(word => "all:" + word).join(" AND "));
      url.searchParams.set("max_results", "8");
      const response = await fetchQuery(url, { signal: AbortSignal.timeout(13000), redirect: "error",
        headers: { "User-Agent": "Nota/0.2 (+https://github.com/zhangzitaooo/nota)", Accept: "application/atom+xml" } });
      if (!response.ok) throw Error("arXiv 暂时不可用，请稍后重试或直接粘贴论文链接");
      const chunks = [];
      let size = 0;
      for await (const chunk of response.body) {
        size += chunk.length;
        if (size > 1024 * 1024) throw Error("返回内容过多，请换用更精确的标题");
        chunks.push(chunk);
      }
      const xml = Buffer.concat(chunks).toString("utf8");
      if (!xml.includes("<feed") || /<!DOCTYPE/i.test(xml)) throw Error("arXiv 返回了无效结果，请稍后再试");
      if (cache.size >= 24) cache.delete(cache.keys().next().value);
      cache.set(query, { expires: Date.now() + 900000, xml });
      return xml;
    } catch (error) {
      if (error.name === "TimeoutError" || error.name === "TypeError") throw Error("无法连接 arXiv，请检查网络或直接导入 PDF");
      throw error;
    } finally { busy = false; }
  };
}
