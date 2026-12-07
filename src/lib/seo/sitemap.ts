import { INDIAN_STATES } from "@/lib/constants/states";
import { createPublicClient } from "@/lib/supabase/public";
import {
  hasMeaningfulSyllabusContent,
  isMalformedEntitySlug,
  isNonRecruitmentAdministrativeNotice,
} from "@/lib/seo";

export const SITEMAP_SECTIONS = ["core", "jobs", "exams", "news"] as const;
export type SitemapSection = (typeof SITEMAP_SECTIONS)[number];

export interface SitemapEntry {
  url: string;
  lastModified?: string | null;
  changeFrequency?: "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";
  priority?: number;
}

const NEWS_CATEGORIES_SLUGS = [
  "india",
  "states",
  "education",
  "governance",
  "business",
  "technology",
  "politics",
  "world",
  "health",
  "sports",
  "entertainment",
] as const;

const JOB_SITEMAP_PROJECTION = "slug, title, updated_at, published_at";
const EXAM_SITEMAP_PROJECTION =
  "slug, title, updated_at, published_at, syllabus_summary, pattern_description, marking_scheme";
const NEWS_SITEMAP_PROJECTION = "slug, title, updated_at, published_at";

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toIsoDate(raw?: string | null): string | undefined {
  if (!raw) return undefined;
  const parsed = new Date(raw);
  return isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

export function serializeSitemapIndexXml(sitemapUrls: string[]): string {
  const items = sitemapUrls
    .map((loc) => `  <sitemap>\n    <loc>${escapeXml(loc)}</loc>\n  </sitemap>`)
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${items}\n</sitemapindex>\n`;
}

export function serializeUrlSetXml(entries: SitemapEntry[]): string {
  const urls = entries
    .map((entry) => {
      const parts = [`    <loc>${escapeXml(entry.url)}</loc>`];
      const lastmod = toIsoDate(entry.lastModified);
      if (lastmod) {
        parts.push(`    <lastmod>${lastmod}</lastmod>`);
      }
      if (entry.changeFrequency) {
        parts.push(`    <changefreq>${entry.changeFrequency}</changefreq>`);
      }
      if (typeof entry.priority === "number") {
        parts.push(`    <priority>${entry.priority}</priority>`);
      }
      return `  <url>\n${parts.join("\n")}\n  </url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

export function renderSitemapIndexXml(baseUrl: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  return serializeSitemapIndexXml(
    SITEMAP_SECTIONS.map((section) => `${cleanBase}/sitemaps/${section}.xml`)
  );
}

async function collectCoreEntries(baseUrl: string): Promise<SitemapEntry[]> {
  const entries: SitemapEntry[] = [
    { url: baseUrl, changeFrequency: "hourly", priority: 1.0 },
    { url: `${baseUrl}/jobs`, changeFrequency: "hourly", priority: 0.95 },
    { url: `${baseUrl}/exams`, changeFrequency: "hourly", priority: 0.95 },
    { url: `${baseUrl}/todays-updates`, changeFrequency: "hourly", priority: 0.95 },
    { url: `${baseUrl}/coming-soon`, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/answer-keys`, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/syllabus`, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/admit-cards`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${baseUrl}/results`, changeFrequency: "hourly", priority: 0.9 },
    { url: `${baseUrl}/news`, changeFrequency: "hourly", priority: 0.85 },
    { url: `${baseUrl}/resources`, changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/directory`, changeFrequency: "daily", priority: 0.85 },
  ];

  for (const state of INDIAN_STATES) {
    entries.push({
      url: `${baseUrl}/state/${state.code.toLowerCase()}`,
      changeFrequency: "daily",
      priority: 0.85,
    });
  }

  for (const catSlug of NEWS_CATEGORIES_SLUGS) {
    entries.push({
      url: `${baseUrl}/news/category/${catSlug}`,
      changeFrequency: "hourly",
      priority: 0.85,
    });
  }

  try {
    const supabase = createPublicClient();
    const [orgsRes, careerRes] = await Promise.all([
      supabase
        .from("organizations")
        .select("acronym, updated_at")
        .eq("is_active", true)
        .limit(1000),
      (supabase as any)
        .from("career_resources")
        .select("slug, updated_at, published_at")
        .eq("status", "published")
        .order("published_at", { ascending: false })
        .limit(200),
    ]);

    if (orgsRes.data) {
      for (const org of orgsRes.data as Array<{ acronym?: string | null; updated_at?: string | null }>) {
        const slug = org.acronym?.toLowerCase().trim();
        if (slug && !isMalformedEntitySlug(slug)) {
          entries.push({
            url: `${baseUrl}/authorities/${slug}`,
            lastModified: org.updated_at,
            changeFrequency: "daily",
            priority: 0.85,
          });
        }
      }
    }

    if (careerRes.data && careerRes.data.length > 0) {
      for (const cr of careerRes.data as Array<{ slug: string; updated_at?: string | null; published_at?: string | null }>) {
        if (!isMalformedEntitySlug(cr.slug)) {
          entries.push({
            url: `${baseUrl}/resources/${cr.slug}`,
            lastModified: cr.updated_at || cr.published_at,
            changeFrequency: "weekly",
            priority: 0.85,
          });
        }
      }
    } else {
      const { FALLBACK_PILLAR_RESOURCES } = await import("@/modules/resources/constants");
      for (const cr of FALLBACK_PILLAR_RESOURCES) {
        entries.push({
          url: `${baseUrl}/resources/${cr.slug}`,
          lastModified: cr.updated_at || cr.published_at,
          changeFrequency: "weekly",
          priority: 0.85,
        });
      }
    }
  } catch (err) {
    console.error("Core sitemap DB error:", err);
  }

  return entries;
}

async function collectJobEntries(baseUrl: string): Promise<SitemapEntry[]> {
  const entries: SitemapEntry[] = [];
  try {
    const supabase = createPublicClient();
    const pageSize = 1000;
    let page = 0;

    while (page < 10) {
      const from = page * pageSize;
      const to = from + pageSize - 1;
      const { data: chunk, error } = await supabase
        .from("gov_jobs")
        .select(JOB_SITEMAP_PROJECTION)
        .eq("status", "published")
        .is("deleted_at", null)
        .not("slug", "ilike", "mock-%")
        .not("slug", "ilike", "test-%")
        .not("title", "ilike", "%Benchmark Feed%")
        .order("published_at", { ascending: false })
        .range(from, to);

      if (error || !chunk || chunk.length === 0) break;

      for (const job of chunk as Array<{ slug: string; title: string; updated_at?: string | null; published_at?: string | null }>) {
        if (isNonRecruitmentAdministrativeNotice(job.title, job.slug)) {
          continue;
        }
        entries.push({
          url: `${baseUrl}/jobs/${job.slug}`,
          lastModified: job.updated_at || job.published_at,
          changeFrequency: "daily",
          priority: 0.9,
        });
      }

      if (chunk.length < pageSize) break;
      page++;
    }
  } catch (err) {
    console.error("Jobs sitemap DB error:", err);
  }
  return entries;
}

async function collectExamEntries(baseUrl: string): Promise<SitemapEntry[]> {
  const entries: SitemapEntry[] = [];
  try {
    const supabase = createPublicClient();
    const pageSize = 1000;
    let page = 0;

    while (page < 10) {
      const from = page * pageSize;
      const to = from + pageSize - 1;
      const { data: chunk, error } = await supabase
        .from("gov_exams")
        .select(EXAM_SITEMAP_PROJECTION)
        .eq("status", "published")
        .is("deleted_at", null)
        .not("slug", "ilike", "mock-%")
        .not("slug", "ilike", "test-%")
        .not("title", "ilike", "%Benchmark Feed%")
        .order("published_at", { ascending: false })
        .range(from, to);

      if (error || !chunk || chunk.length === 0) break;

      for (const exam of chunk as Array<{
        slug: string;
        title: string;
        updated_at?: string | null;
        published_at?: string | null;
        syllabus_summary?: string | null;
        pattern_description?: string | null;
        marking_scheme?: string | null;
      }>) {
        if (isNonRecruitmentAdministrativeNotice(exam.title, exam.slug)) {
          continue;
        }
        entries.push({
          url: `${baseUrl}/exams/${exam.slug}`,
          lastModified: exam.updated_at || exam.published_at,
          changeFrequency: "daily",
          priority: 0.9,
        });

        if (hasMeaningfulSyllabusContent(exam)) {
          entries.push({
            url: `${baseUrl}/syllabus/${exam.slug}`,
            lastModified: exam.updated_at || exam.published_at,
            changeFrequency: "weekly",
            priority: 0.8,
          });
        }
      }

      if (chunk.length < pageSize) break;
      page++;
    }
  } catch (err) {
    console.error("Exams sitemap DB error:", err);
  }
  return entries;
}

async function collectNewsEntries(baseUrl: string): Promise<SitemapEntry[]> {
  const entries: SitemapEntry[] = [];
  try {
    const supabase = createPublicClient();
    const [newsRes, bulletinsRes] = await Promise.all([
      (supabase as any)
        .from("news_articles")
        .select(NEWS_SITEMAP_PROJECTION)
        .eq("is_published", true)
        .not("slug", "ilike", "mock-%")
        .not("slug", "ilike", "test-%")
        .order("published_at", { ascending: false })
        .limit(2000),
      supabase
        .from("public_bulletins")
        .select("slug, title, published_at, created_at")
        .eq("status", "published")
        .not("slug", "ilike", "mock-%")
        .not("slug", "ilike", "test-%")
        .order("published_at", { ascending: false })
        .limit(500),
    ]);

    const seenUrls = new Set<string>();

    if (newsRes.data) {
      for (const article of newsRes.data as Array<{
        slug: string;
        title?: string | null;
        updated_at?: string | null;
        published_at?: string | null;
      }>) {
        if (isMalformedEntitySlug(article.slug)) continue;
        const url = `${baseUrl}/news/${article.slug}`;
        if (!seenUrls.has(url)) {
          seenUrls.add(url);
          entries.push({
            url,
            lastModified: article.updated_at || article.published_at,
            changeFrequency: "daily",
            priority: 0.8,
          });
        }
      }
    }

    if (bulletinsRes.data) {
      for (const bulletin of bulletinsRes.data as Array<{
        slug: string;
        title?: string | null;
        published_at?: string | null;
        created_at?: string | null;
      }>) {
        if (isMalformedEntitySlug(bulletin.slug)) continue;
        const url = `${baseUrl}/news/${bulletin.slug}`;
        if (!seenUrls.has(url)) {
          seenUrls.add(url);
          entries.push({
            url,
            lastModified: bulletin.published_at || bulletin.created_at,
            changeFrequency: "daily",
            priority: 0.75,
          });
        }
      }
    }
  } catch (err) {
    console.error("News sitemap DB error:", err);
  }
  return entries;
}

export async function renderSectionSitemapXml(
  section: SitemapSection,
  baseUrl: string
): Promise<string> {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  switch (section) {
    case "core":
      return serializeUrlSetXml(await collectCoreEntries(cleanBase));
    case "jobs":
      return serializeUrlSetXml(await collectJobEntries(cleanBase));
    case "exams":
      return serializeUrlSetXml(await collectExamEntries(cleanBase));
    case "news":
      return serializeUrlSetXml(await collectNewsEntries(cleanBase));
  }
}
