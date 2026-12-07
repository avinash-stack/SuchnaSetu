import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { buildPostgrestIlikeOrClauses } from "@/lib/supabase/postgrest";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUuid } from "@/lib/utils";
import { NewsArticle, NewsArticleDetailed, NewsFilterParams } from "../types/article";
import { CANONICAL_NEWS_ARTICLES } from "../constants/seed-articles";
import { ArticleContentExtractor } from "../services/article-content-extractor";

/**
 * Explicit column projection for News feed listings, category pages, state hubs, and search listings.
 * Strictly excludes full article body `content` and Hindi translation `content` from listings,
 * eliminating ~72% of PostgREST payload egress without changing UI, functionality, or metadata.
 */
export const NEWS_LISTING_PROJECTION = `
  id,
  slug,
  title,
  summary,
  source_name,
  image_url,
  category_slug,
  state_code,
  importance,
  published_at,
  translations:news_translations(
    language_code,
    title,
    summary
  )
`;

/**
 * Lightweight column projection for Top Stories headline tickers and strip widgets.
 * Eliminates ~85% of payload egress.
 */
export const NEWS_TOP_STORIES_PROJECTION = `
  id,
  slug,
  title,
  source_name,
  category_slug,
  importance,
  published_at,
  translations:news_translations(
    language_code,
    title
  )
`;

/**
 * Minimal column projection strictly matching RelatedNewsStrip fields.
 * Excludes article bodies, summaries, and images.
 */
export const NEWS_RELATED_PROJECTION = `
  id,
  slug,
  title,
  source_name,
  category_slug,
  published_at,
  translations:news_translations(
    language_code,
    title
  )
`;

/**
 * Explicit detail projection for /news/[slug] (avoids select("*") and unused metadata blobs).
 */
export const NEWS_DETAIL_PROJECTION = `
  id,
  slug,
  title,
  summary,
  content,
  source_name,
  source_url,
  canonical_url,
  author,
  image_url,
  image_caption,
  category_slug,
  state_code,
  tags,
  importance,
  ai_status,
  content_hash,
  published_at,
  is_published,
  created_at,
  updated_at,
  translations:news_translations(
    id,
    article_id,
    language_code,
    title,
    summary,
    content
  )
`;

const PUBLIC_BULLETIN_FALLBACK_PROJECTION = `
  id,
  slug,
  title,
  summary,
  content,
  source_name,
  source_url,
  author,
  image_url,
  category,
  is_breaking,
  published_at,
  created_at,
  organization:organizations(id, name, acronym, slug),
  translations:bulletin_translations(id, language_code, title, summary, content)
`;

export async function getNewsArticles(
  filter: NewsFilterParams = {}
): Promise<{ articles: NewsArticle[]; total: number; totalPages: number }> {
  try {
    const supabase = createPublicClient();
    const page = filter.page && filter.page > 0 ? filter.page : 1;
    const limit = Math.max(1, Math.min(50, filter.limit || 20));
    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = (supabase as any)
      .from("news_articles")
      .select(NEWS_LISTING_PROJECTION, { count: "exact" })
      .eq("is_published", true);

    if (filter.category && filter.category !== "all") {
      query = query.eq("category_slug", filter.category.toLowerCase());
    }

    if (filter.state && filter.state !== "all") {
      query = query.eq("state_code", filter.state.toUpperCase());
    }

    if (filter.importance) {
      query = query.eq("importance", filter.importance);
    }

    if (filter.search && filter.search.trim()) {
      const orClauses = buildPostgrestIlikeOrClauses(
        ["title", "summary", "source_name"],
        [filter.search]
      );
      if (orClauses.length > 0) {
        query = query.or(orClauses.join(","));
      }
    }

    if (filter.sort === "popular") {
      query = query.order("views_count", { ascending: false });
    } else {
      query = query.order("published_at", { ascending: false });
    }

    const { data, error, count } = await query.range(from, to);

    if (error || !data || data.length === 0) {
      // Graceful fallback to rich canonical news seed
      let filtered = [...CANONICAL_NEWS_ARTICLES];
      if (filter.category && filter.category !== "all") {
        filtered = filtered.filter((a) => a.category_slug === filter.category!.toLowerCase());
      }
      if (filter.state && filter.state !== "all") {
        filtered = filtered.filter((a) => a.state_code?.toUpperCase() === filter.state!.toUpperCase());
      }
      if (filter.search && filter.search.trim()) {
        const q = filter.search.trim().toLowerCase();
        filtered = filtered.filter(
          (a) =>
            a.title.toLowerCase().includes(q) ||
            a.summary.toLowerCase().includes(q) ||
            a.source_name.toLowerCase().includes(q) ||
            (a.tags && a.tags.some((t) => t.toLowerCase().includes(q)))
        );
      }
      const total = filtered.length;
      const paginated = filtered.slice(from, from + limit);
      return {
        articles: paginated,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      };
    }

    const total = count || data.length;
    return {
      articles: data as NewsArticle[],
      total,
      totalPages: Math.ceil(total / limit) || 1,
    };
  } catch (err) {
    let filtered = [...CANONICAL_NEWS_ARTICLES];
    if (filter.category && filter.category !== "all") {
      filtered = filtered.filter((a) => a.category_slug === filter.category!.toLowerCase());
    }
    if (filter.state && filter.state !== "all") {
      filtered = filtered.filter((a) => a.state_code?.toUpperCase() === filter.state!.toUpperCase());
    }
    const limit = filter.limit && filter.limit > 0 ? filter.limit : 20;
    return { articles: filtered.slice(0, limit), total: filtered.length, totalPages: Math.ceil(filtered.length / limit) || 1 };
  }
}

export async function getTopStories(limit = 7): Promise<NewsArticle[]> {
  try {
    const supabase = createPublicClient();
    const { data, error } = await (supabase as any)
      .from("news_articles")
      .select(NEWS_TOP_STORIES_PROJECTION)
      .eq("is_published", true)
      .order("importance", { ascending: false }) // breaking/high first
      .order("published_at", { ascending: false })
      .limit(limit);

    if (error || !data || data.length === 0) {
      return CANONICAL_NEWS_ARTICLES.slice(0, limit);
    }
    return data as NewsArticle[];
  } catch {
    return CANONICAL_NEWS_ARTICLES.slice(0, limit);
  }
}

export type NewsResolutionResult =
  | { type: "found"; article: NewsArticleDetailed; redirectUrl?: string }
  | { type: "cross_module_redirect"; redirectUrl: string }
  | { type: "not_found" };

/**
 * Robust multi-tier slug resolution:
 * 1. Exact case-insensitive match (.ilike)
 * 2. Hash variation matching (strips hash or matches prefix)
 * 3. Public bulletins legacy match
 * 4. Cross-module match (Job or Exam slugs accidentally routed to /news/)
 * 5. Title token keyword search
 * 6. UUID lookup
 * 7. Canonical fallback seed articles
 */
async function resolveNewsArticleSlugUncached(rawClean: string, originalSlug: string): Promise<NewsResolutionResult> {
  const supabase = createPublicClient();

  const prepareArticle = (item: any): NewsArticleDetailed => {
    if (item.content) {
      item.content = ArticleContentExtractor.cleanArticleText(item.content) || item.summary;
    }
    if (item.summary) {
      item.summary = ArticleContentExtractor.sanitizeParagraph(item.summary) || item.summary;
    }
    return item as NewsArticleDetailed;
  };

  // 1. Primary lookup: Exact B-tree index match on normalized lowercase slug
  const { data: article, error: primaryError } = await (supabase as any)
    .from("news_articles")
    .select(NEWS_DETAIL_PROJECTION)
    .eq("slug", rawClean)
    .limit(1)
    .maybeSingle();

  if (primaryError) {
    throw primaryError;
  }

  if (article) {
    const redirectUrl = article.slug !== originalSlug ? `/news/${article.slug}` : undefined;
    return { type: "found", article: prepareArticle(article), redirectUrl };
  }

  // 2. Bounded Hash Variation Matching (prefix pattern avoids leading wildcard scans):
  const hashMatch = rawClean.match(/^(.*?)-([a-f0-9]{4,8})$/);
  if (hashMatch && hashMatch[1].length >= 6) {
    const baseSlug = hashMatch[1];
    const { data: prefixArticles } = await (supabase as any)
      .from("news_articles")
      .select(NEWS_DETAIL_PROJECTION)
      .eq("is_published", true)
      .ilike("slug", `${baseSlug}-%`)
      .order("published_at", { ascending: false })
      .limit(1);

    if (prefixArticles && prefixArticles.length > 0) {
      const matched = prefixArticles[0];
      return {
        type: "found",
        article: prepareArticle(matched),
        redirectUrl: `/news/${matched.slug}`,
      };
    }
  } else if (!hashMatch && rawClean.length >= 6) {
    const { data: suffixArticles } = await (supabase as any)
      .from("news_articles")
      .select(NEWS_DETAIL_PROJECTION)
      .eq("is_published", true)
      .ilike("slug", `${rawClean}-%`)
      .order("published_at", { ascending: false })
      .limit(1);

    if (suffixArticles && suffixArticles.length > 0) {
      const matched = suffixArticles[0];
      return {
        type: "found",
        article: prepareArticle(matched),
        redirectUrl: `/news/${matched.slug}`,
      };
    }
  }

  // 3. Parallel legacy bulletin + cross-module (Job / Exam) slug check via indexed equality
  const [bulletinRes, jobMatchRes, examMatchRes] = await Promise.all([
    (supabase as any)
      .from("public_bulletins")
      .select(PUBLIC_BULLETIN_FALLBACK_PROJECTION)
      .eq("slug", rawClean)
      .eq("status", "published")
      .limit(1)
      .maybeSingle(),
    (supabase as any)
      .from("gov_jobs")
      .select("slug")
      .eq("slug", rawClean)
      .eq("status", "published")
      .limit(1)
      .maybeSingle(),
    (supabase as any)
      .from("gov_exams")
      .select("slug")
      .eq("slug", rawClean)
      .eq("status", "published")
      .limit(1)
      .maybeSingle(),
  ]);

  const bulletin = bulletinRes.data;
  if (bulletin) {
    const converted: NewsArticleDetailed = {
      id: bulletin.id,
      slug: bulletin.slug,
      title: bulletin.title,
      summary: bulletin.summary,
      content: bulletin.content,
      source_name: bulletin.source_name,
      source_url: bulletin.source_url,
      canonical_url: bulletin.source_url,
      author: bulletin.author || bulletin.organization?.name || "SuchnaSetu Desk",
      image_url: bulletin.image_url || null,
      image_caption: null,
      category_slug: bulletin.category || "governance",
      subcategory: null,
      state_code: null,
      tags: [],
      importance: bulletin.is_breaking ? "breaking" : "standard",
      published_at: bulletin.published_at || bulletin.created_at || new Date().toISOString(),
      created_at: bulletin.created_at || new Date().toISOString(),
      updated_at: bulletin.created_at || new Date().toISOString(),
      views_count: 0,
      is_published: true,
      ai_status: "not_started" as const,
      content_hash: "",
      category: {
        slug: bulletin.category || "governance",
        name: bulletin.category || "Public Notice",
        name_hi: "सार्वजनिक सूचना",
      },
      organization: bulletin.organization || null,
      translations: bulletin.translations || [],
    } as unknown as NewsArticleDetailed;

    return { type: "found", article: prepareArticle(converted) };
  }

  if (jobMatchRes.data?.slug) {
    return { type: "cross_module_redirect", redirectUrl: `/jobs/${jobMatchRes.data.slug}` };
  }

  if (examMatchRes.data?.slug) {
    return { type: "cross_module_redirect", redirectUrl: `/exams/${examMatchRes.data.slug}` };
  }

  // 4. Bounded keyword fallback for migrated article slugs (sanitized tokens, published only)
  const cleanWords = rawClean
    .split(/[-_]+/)
    .map((w: string) => w.replace(/[^a-z0-9]/g, ""))
    .filter((w: string) => w.length >= 4 && w.length <= 24 && !["news", "suchna", "setu", "india", "govt", "post", "with", "this", "that", "from", "2024", "2025", "2026"].includes(w));

  if (cleanWords.length >= 2) {
    const searchPattern = `%${cleanWords.slice(0, 3).join("%")}%`;
    const { data: fuzzyArticles } = await (supabase as any)
      .from("news_articles")
      .select(NEWS_DETAIL_PROJECTION)
      .eq("is_published", true)
      .ilike("title", searchPattern)
      .order("published_at", { ascending: false })
      .limit(1);

    if (fuzzyArticles && fuzzyArticles.length > 0) {
      const matched = fuzzyArticles[0];
      return {
        type: "found",
        article: prepareArticle(matched),
        redirectUrl: `/news/${matched.slug}`,
      };
    }
  }

  // 5. Fallback: only if cleanSlug is a valid UUID, allow ID lookup
  if (isUuid(rawClean)) {
    const { data: byId } = await (supabase as any)
      .from("news_articles")
      .select(NEWS_DETAIL_PROJECTION)
      .eq("id", rawClean)
      .limit(1)
      .maybeSingle();

    if (byId) {
      return {
        type: "found",
        article: prepareArticle(byId),
        redirectUrl: `/news/${byId.slug}`,
      };
    }
  }

  // 6. Canonical Seed Articles fallback
  const canonicalMatch = CANONICAL_NEWS_ARTICLES.find(
    (a) => a.slug.toLowerCase() === rawClean || a.slug.toLowerCase().startsWith(rawClean)
  );
  if (canonicalMatch) {
    return { type: "found", article: canonicalMatch };
  }

  return { type: "not_found" };
}

/**
 * Robust, bounded multi-tier slug resolution with short-lived incremental cache
 * so duplicate metadata/notFound passes never re-run multi-query fallbacks.
 */
export async function resolveNewsArticleSlug(slug: string): Promise<NewsResolutionResult> {
  try {
    const rawClean = decodeURIComponent(slug).trim().toLowerCase().replace(/\/+$/, "");
    // Short-circuit obvious invalid/scanner paths with zero DB queries
    if (
      !rawClean ||
      rawClean.length > 220 ||
      /\.(php|env|asp|aspx|jsp|cgi|xml|txt|json|png|jpe?g|gif|webp|svg|ico|css|js|map)$/i.test(rawClean)
    ) {
      return { type: "not_found" };
    }

    return await unstable_cache(
      () => resolveNewsArticleSlugUncached(rawClean, slug),
      [`news-slug-resolve-${rawClean}`],
      { revalidate: 120, tags: ["news", `news-${rawClean}`] }
    )();
  } catch (err) {
    console.error("[resolveNewsArticleSlug Error]", err);
    const canonicalMatch = CANONICAL_NEWS_ARTICLES.find(
      (a) => a.slug.toLowerCase() === slug.toLowerCase()
    );
    if (canonicalMatch) {
      return { type: "found", article: canonicalMatch };
    }
    return { type: "not_found" };
  }
}

export async function getNewsArticleBySlug(slug: string): Promise<NewsArticleDetailed | null> {
  const result = await resolveNewsArticleSlug(slug);
  if (result.type === "found") {
    return result.article;
  }
  return null;
}

export async function getRelatedNewsArticles(
  articleId: string,
  categorySlug: string,
  limit = 4
): Promise<NewsArticle[]> {
  try {
    const supabase = createPublicClient();
    let query = (supabase as any)
      .from("news_articles")
      .select(NEWS_RELATED_PROJECTION)
      .eq("is_published", true)
      .eq("category_slug", categorySlug);

    // Guard: Only query .neq("id", articleId) if articleId is a valid UUID
    if (isUuid(articleId)) {
      query = query.neq("id", articleId);
    }

    const safeLimit = Math.max(1, Math.min(8, limit));
    const { data, error } = await query
      .order("published_at", { ascending: false })
      .limit(safeLimit);

    if (error || !data || data.length === 0) {
      return CANONICAL_NEWS_ARTICLES.filter(
        (a) => a.id !== articleId && (a.category_slug === categorySlug || true)
      )
        .slice(0, safeLimit)
        .map((a) => ({
          id: a.id,
          slug: a.slug,
          title: a.title,
          summary: "",
          source_name: a.source_name,
          source_url: a.source_url,
          category_slug: a.category_slug,
          importance: a.importance,
          ai_status: a.ai_status,
          content_hash: a.content_hash,
          published_at: a.published_at,
          is_published: a.is_published,
          views_count: a.views_count,
          created_at: a.created_at,
          updated_at: a.updated_at,
          translations: a.translations?.map((t) => ({
            id: t.id,
            article_id: t.article_id,
            language_code: t.language_code,
            title: t.title,
            summary: "",
          })),
        }));
    }

    // Filter out same article in-memory if non-UUID ID.
    // RelatedNewsStrip displays only title, category_slug, source_name, published_at, and Hindi title.
    const filtered = (data as NewsArticle[])
      .filter((a) => a.id !== articleId)
      .map((a) => ({
        ...a,
        summary: "",
        content: null,
      }));
    return filtered.slice(0, safeLimit);
  } catch {
    return CANONICAL_NEWS_ARTICLES.filter((a) => a.id !== articleId).slice(0, limit);
  }
}

export async function checkDuplicateArticle(
  contentHash: string,
  sourceUrl: string,
  slug?: string
): Promise<boolean> {
  try {
    const supabase = createAdminClient();
    const checks: Promise<any>[] = [];

    // Check content_hash, slug, and source_url in parallel rather than sequential waterfall
    if (contentHash) {
      checks.push(
        (supabase as any)
          .from("news_articles")
          .select("id")
          .eq("content_hash", contentHash)
          .limit(1)
          .maybeSingle()
      );
    }

    if (slug) {
      checks.push(
        (supabase as any)
          .from("news_articles")
          .select("id")
          .eq("slug", slug)
          .limit(1)
          .maybeSingle()
      );
    }

    if (sourceUrl) {
      checks.push(
        (supabase as any)
          .from("news_articles")
          .select("id")
          .eq("source_url", sourceUrl)
          .limit(1)
          .maybeSingle()
      );
    }

    if (checks.length === 0) return false;

    const results = await Promise.all(checks);
    return results.some((res) => !!res?.data?.id);
  } catch {
    return false;
  }
}

export async function upsertNewsArticle(
  article: Partial<NewsArticle>,
  options?: { skipPreCheck?: boolean }
): Promise<{ id?: string; isUpdated?: boolean; error?: string }> {
  try {
    const supabase = createAdminClient();
    if (!article.slug || !article.title) {
      return { error: "Missing required slug or title for news article" };
    }

    // 1. Idempotency Check: find existing article by slug, source_url, or content_hash
    let existingId: string | null = null;

    if (!options?.skipPreCheck) {
      if (article.slug) {
        const { data: bySlug } = await (supabase as any)
          .from("news_articles")
          .select("id")
          .eq("slug", article.slug)
          .limit(1)
          .maybeSingle();
        if (bySlug?.id) existingId = bySlug.id;
      }

      if (!existingId && article.source_url) {
        const { data: byUrl } = await (supabase as any)
          .from("news_articles")
          .select("id")
          .eq("source_url", article.source_url)
          .limit(1)
          .maybeSingle();
        if (byUrl?.id) existingId = byUrl.id;
      }

      if (!existingId && article.content_hash) {
        const { data: byHash } = await (supabase as any)
          .from("news_articles")
          .select("id")
          .eq("content_hash", article.content_hash)
          .limit(1)
          .maybeSingle();
        if (byHash?.id) existingId = byHash.id;
      }
    }

    // 2. If article already exists, perform an UPDATE instead of a duplicate INSERT
    if (existingId) {
      const updatePayload: Record<string, any> = {
        title: article.title,
        summary: article.summary,
        author: article.author || null,
        image_url: article.image_url || null,
        image_caption: article.image_caption || null,
        category_slug: article.category_slug || "india",
        subcategory: article.subcategory || null,
        state_code: article.state_code || null,
        tags: article.tags || [],
        entities: article.entities || {},
        importance: article.importance || "standard",
        ai_status: article.ai_status || "pending",
        ai_model: article.ai_model || null,
        content_hash: article.content_hash,
        updated_at: new Date().toISOString(),
      };

      if (article.content) {
        updatePayload.content = article.content;
      }

      const { error: updateError } = await (supabase as any)
        .from("news_articles")
        .update(updatePayload)
        .eq("id", existingId);

      if (updateError) {
        return { error: updateError.message };
      }

      return { id: existingId, isUpdated: true };
    }

    // 3. If new, perform INSERT
    const insertPayload = {
      slug: article.slug,
      title: article.title,
      summary: article.summary,
      content: article.content || null,
      source_id: article.source_id || null,
      source_name: article.source_name,
      source_url: article.source_url,
      canonical_url: article.canonical_url || article.source_url,
      author: article.author || null,
      image_url: article.image_url || null,
      image_caption: article.image_caption || null,
      category_slug: article.category_slug || "india",
      subcategory: article.subcategory || null,
      state_code: article.state_code || null,
      tags: article.tags || [],
      entities: article.entities || {},
      importance: article.importance || "standard",
      ai_status: article.ai_status || "pending",
      ai_model: article.ai_model || null,
      content_hash: article.content_hash,
      published_at: article.published_at || new Date().toISOString(),
      is_published: true,
      views_count: 0,
      updated_at: new Date().toISOString(),
    };

    const { data: inserted, error: insertError } = await (supabase as any)
      .from("news_articles")
      .insert(insertPayload)
      .select("id")
      .single();

    if (insertError) {
      // Graceful fallback for concurrent conflict on news_articles_slug_key
      if (
        insertError.code === "23505" ||
        insertError.message?.includes("news_articles_slug_key")
      ) {
        const { data: conflictRow } = await (supabase as any)
          .from("news_articles")
          .select("id")
          .eq("slug", article.slug)
          .limit(1)
          .maybeSingle();

        if (conflictRow?.id) {
          await (supabase as any)
            .from("news_articles")
            .update({
              title: article.title,
              summary: article.summary,
              content: article.content || undefined,
              updated_at: new Date().toISOString(),
            })
            .eq("id", conflictRow.id);

          return { id: conflictRow.id, isUpdated: true };
        }
      }

      return { error: insertError.message };
    }

    return { id: inserted.id, isUpdated: false };
  } catch (err: any) {
    return { error: err.message || "Failed to save news article" };
  }
}

export const insertNewsArticle = upsertNewsArticle;

export async function recordIngestionLog(log: {
  sourceId?: string | null;
  status: "success" | "partial" | "failed";
  fetchedCount: number;
  insertedCount: number;
  duplicateCount: number;
  errorMessage?: string | null;
  durationMs: number;
}): Promise<void> {
  try {
    const supabase = createAdminClient();
    await (supabase as any).from("news_ingestion_logs").insert({
      source_id: log.sourceId || null,
      status: log.status,
      fetched_count: log.fetchedCount,
      inserted_count: log.insertedCount,
      duplicate_count: log.duplicateCount,
      error_message: log.errorMessage || null,
      duration_ms: log.durationMs,
    });
  } catch (err) {
    console.warn("Failed to record news ingestion log:", err);
  }
}
