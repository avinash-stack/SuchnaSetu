import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPublicSupabaseClient } from "@/lib/supabase/public";
import { buildPostgrestIlikeOrClauses } from "@/lib/supabase/postgrest";
import { CareerResource, CareerResourceCategory, ResourceFilterParams, ResourceListResult } from "./types";
import { RESOURCE_CATEGORIES, FALLBACK_PILLAR_RESOURCES } from "./constants";

const RESOURCE_CATEGORY_PROJECTION =
  "slug, name, name_hi, description, display_order, icon, is_active";

const RESOURCE_LISTING_PROJECTION = `
  id,
  slug,
  title,
  title_hi,
  excerpt,
  excerpt_hi,
  category_slug,
  tags,
  reading_time_minutes,
  status,
  author_name,
  author_role,
  featured_image,
  view_count,
  published_at,
  category:career_resource_categories(slug, name, name_hi, description, display_order, icon, is_active)
`;

const RESOURCE_DETAIL_PROJECTION = `
  id,
  slug,
  title,
  title_hi,
  excerpt,
  excerpt_hi,
  content,
  content_hi,
  category_slug,
  tags,
  faqs,
  reading_time_minutes,
  status,
  author_name,
  author_role,
  featured_image,
  view_count,
  published_at,
  created_at,
  updated_at,
  category:career_resource_categories(slug, name, name_hi, description, display_order, icon, is_active)
`;

function normalizeListingResource(item: any): CareerResource {
  return {
    ...item,
    tags: item.tags || [],
    content: item.content ?? "",
    content_hi: item.content_hi ?? null,
    faqs: item.faqs ?? [],
    created_at: item.created_at ?? item.published_at,
    updated_at: item.updated_at ?? item.published_at,
  } as CareerResource;
}

/**
 * Retrieves public career guidance articles with filtering, search, and pagination.
 * Resilient Architecture: Seamlessly falls back to verified pillar resources if database table is empty or unmigrated.
 */
export async function getPublicResources(params: ResourceFilterParams = {}): Promise<ResourceListResult> {
  const { category, tag, search, page = 1, limit = 12 } = params;
  const offset = (page - 1) * limit;
  const supabase = getPublicSupabaseClient();

  try {
    let query = (supabase.from("career_resources") as any)
      .select(RESOURCE_LISTING_PROJECTION, { count: "exact" })
      .eq("status", "published")
      .order("published_at", { ascending: false });

    if (category && category !== "all") {
      query = query.eq("category_slug", category);
    }

    if (tag) {
      query = query.contains("tags", [tag]);
    }

    if (search && search.trim()) {
      const orClauses = buildPostgrestIlikeOrClauses(["title", "excerpt"], [search]);
      if (orClauses.length > 0) {
        query = query.or(orClauses.join(","));
      }
    }

    query = query.range(offset, offset + limit - 1);

    const { data, count, error } = await query;

    if (!error && data && data.length > 0) {
      return {
        items: (data as any[]).map(normalizeListingResource),
        total: count || data.length,
        page,
        totalPages: Math.ceil((count || data.length) / limit),
        limit,
      };
    }
  } catch (err) {
    // Database query failed or table not created yet; fall through to fallback data
  }

  // Fallback to local pillar articles
  let filtered = [...FALLBACK_PILLAR_RESOURCES];

  if (category && category !== "all") {
    filtered = filtered.filter((r) => r.category_slug === category);
  }

  if (tag) {
    filtered = filtered.filter((r) => r.tags.some((t) => t.toLowerCase() === tag.toLowerCase()));
  }

  if (search && search.trim()) {
    const s = search.trim().toLowerCase();
    filtered = filtered.filter(
      (r) =>
        r.title.toLowerCase().includes(s) ||
        r.excerpt.toLowerCase().includes(s) ||
        r.tags.some((t) => t.toLowerCase().includes(s))
    );
  }

  // Populate category objects on fallback items (omit large body strings for listing cards)
  const categoryMap = new Map(RESOURCE_CATEGORIES.map((c) => [c.slug, c]));
  const enriched = filtered.map((item) =>
    normalizeListingResource({
      ...item,
      content: "",
      content_hi: null,
      faqs: [],
      category: categoryMap.get(item.category_slug),
    })
  );

  const total = enriched.length;
  const items = enriched.slice(offset, offset + limit);

  return {
    items,
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    limit,
  };
}

/**
 * Retrieves a single career guidance resource by its slug.
 * Deduplicated per-request via React.cache() between generateMetadata() and page rendering.
 */
export const getResourceBySlug = cache(async (slug: string): Promise<CareerResource | null> => {
  const supabase = getPublicSupabaseClient();

  try {
    const { data, error } = await (supabase.from("career_resources") as any)
      .select(RESOURCE_DETAIL_PROJECTION)
      .eq("slug", slug)
      .eq("status", "published")
      .single();

    if (!error && data) {
      return data as CareerResource;
    }
  } catch (err) {
    // Fall through to fallback
  }

  const found = FALLBACK_PILLAR_RESOURCES.find((r) => r.slug === slug);
  if (found) {
    const categoryMap = new Map(RESOURCE_CATEGORIES.map((c) => [c.slug, c]));
    return {
      ...found,
      category: categoryMap.get(found.category_slug),
    };
  }

  return null;
});

const getCachedResourceCategories = unstable_cache(
  async (): Promise<CareerResourceCategory[]> => {
    const supabase = getPublicSupabaseClient();

    try {
      const { data, error } = await (supabase.from("career_resource_categories") as any)
        .select(RESOURCE_CATEGORY_PROJECTION)
        .eq("is_active", true)
        .order("display_order", { ascending: true });

      if (!error && data && data.length > 0) {
        return data as CareerResourceCategory[];
      }
    } catch (err) {
      // Fall through to constants
    }

    return RESOURCE_CATEGORIES;
  },
  ["career-resource-categories"],
  { revalidate: 300, tags: ["taxonomies"] }
);

/**
 * Retrieves all active career resource categories (deduplicated + cached).
 */
export const getResourceCategories = cache(async (): Promise<CareerResourceCategory[]> => {
  return getCachedResourceCategories();
});

/**
 * Retrieves 3 related career resources for cross-linking (listing projection without full body).
 */
export const getRelatedResources = cache(async (currentSlug: string, categorySlug: string): Promise<CareerResource[]> => {
  const result = await getPublicResources({ category: categorySlug, limit: 4 });
  return result.items.filter((r) => r.slug !== currentSlug).slice(0, 3);
});

/**
 * Saves a newly generated resource to Supabase.
 */
export async function saveGeneratedResource(resource: any): Promise<{ success: boolean; id?: string; error?: string }> {
  const supabase = createAdminClient();

  try {
    const { data, error } = await (supabase.from("career_resources") as any)
      .upsert(
        {
          ...resource,
          status: "published",
          updated_at: new Date().toISOString(),
        },
        { onConflict: "slug" }
      )
      .select("id")
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    return { success: true, id: data?.id };
  } catch (err: any) {
    return { success: false, error: err.message };
  }
}
