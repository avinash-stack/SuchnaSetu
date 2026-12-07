import { cache } from "react";
import { unstable_cache } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";
import { NewsCategory } from "../types/category";
import { NEWS_CATEGORIES } from "../constants/categories";

const NEWS_CATEGORY_PROJECTION =
  "slug, name, name_hi, description, icon, display_order, is_active";

const getCachedNewsCategoriesWrapped = unstable_cache(
  async (): Promise<NewsCategory[]> => {
    try {
      const supabase = createPublicClient();
      const { data, error } = await (supabase as any)
        .from("news_categories")
        .select(NEWS_CATEGORY_PROJECTION)
        .eq("is_active", true)
        .order("display_order", { ascending: true });

      if (error || !data || data.length === 0) {
        return NEWS_CATEGORIES;
      }

      return data as NewsCategory[];
    } catch {
      return NEWS_CATEGORIES;
    }
  },
  ["news-active-categories-v1"],
  { revalidate: 300, tags: ["taxonomies"] }
);

export const getActiveNewsCategories = cache(async (): Promise<NewsCategory[]> => {
  return getCachedNewsCategoriesWrapped();
});

export const getNewsCategoryBySlug = cache(async (slug: string): Promise<NewsCategory | null> => {
  const categories = await getActiveNewsCategories();
  return categories.find((c) => c.slug.toLowerCase() === slug.toLowerCase()) || null;
});
