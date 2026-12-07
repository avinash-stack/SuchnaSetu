/**
 * Lightweight IndexNow submission helper for GitHub Actions post-sync hooks.
 * No-ops safely unless INDEXNOW_KEY is explicitly configured.
 */
export async function submitIndexNowUrls(
  siteUrl: string,
  pathsOrUrls: string[]
): Promise<boolean> {
  const key = process.env.INDEXNOW_KEY?.trim();
  if (!key || !siteUrl || siteUrl.includes("localhost") || siteUrl.includes("127.0.0.1")) {
    return false;
  }

  let parsedSite: URL;
  try {
    parsedSite = new URL(siteUrl);
  } catch {
    return false;
  }

  const cleanBase = parsedSite.origin;
  const urlList = Array.from(
    new Set(
      pathsOrUrls
        .map((item) =>
          item.startsWith("http")
            ? item
            : `${cleanBase}${item.startsWith("/") ? item : `/${item}`}`
        )
        .filter(Boolean)
    )
  ).slice(0, 100);

  if (urlList.length === 0) return false;

  try {
    const res = await fetch("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({
        host: parsedSite.hostname,
        key,
        keyLocation: `${cleanBase}/indexnow-key.txt`,
        urlList,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
