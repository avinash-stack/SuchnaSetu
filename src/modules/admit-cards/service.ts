import { createPublicClient } from "@/lib/supabase/public";
import { unstable_cache } from "next/cache";

export interface AdmitCardItem {
  id: string;
  title: string;
  slug: string;
  type: "exam" | "job";
  code?: string | null;
  organization?: {
    name: string;
    acronym?: string | null;
    state_code?: string | null;
    jurisdiction?: string | null;
  } | null;
  state_code?: string | null;
  exam_date?: string | null;
  admit_card_url: string;
  notification_url?: string | null;
  published_at?: string | null;
  status: string;
}

export interface GetAdmitCardsParams {
  search?: string;
  stateCode?: string;
  limit?: number;
  page?: number;
  includeCount?: boolean;
}

const fetchPublicAdmitCardsUncached = async (params: GetAdmitCardsParams = {}): Promise<{
  admitCards: AdmitCardItem[];
  total: number;
  totalPages: number;
}> => {
  const supabase = createPublicClient();
  const limit = Math.max(1, Math.min(50, params.limit || 20));
  const page = Math.max(1, params.page || 1);
  const offset = (page - 1) * limit;
  const includeCount = params.includeCount !== false;

  // Query verified exams with official candidate links
  let examQuery = (supabase.from("gov_exams") as any)
    .select(
      "id, title, slug, exam_code, official_website_url, official_notification_url, published_at, status, state_code, organizations(name, acronym, state_code, jurisdiction)",
      includeCount ? { count: "exact" } : undefined
    )
    .eq("status", "published")
    .is("deleted_at", null);

  if (params.stateCode) {
    examQuery = examQuery.eq("state_code", params.stateCode);
  }

  if (params.search) {
    examQuery = examQuery.ilike("title", `%${params.search}%`);
  }

  const { data: exams, count: examCount } = await examQuery
    .order("published_at", { ascending: false })
    .range(offset, offset + limit - 1);

  const total = examCount || 0;
  const totalPages = Math.ceil(total / limit) || 1;

  const admitCards: AdmitCardItem[] = (exams || []).map((exam: any) => ({
    id: exam.id,
    title: exam.title,
    slug: exam.slug,
    type: "exam",
    code: exam.exam_code,
    organization: exam.organizations,
    state_code: exam.state_code,
    exam_date: null,
    admit_card_url: exam.official_website_url || exam.official_notification_url,
    notification_url: exam.official_notification_url,
    published_at: exam.published_at,
    status: "Active / Released",
  }));

  return {
    admitCards,
    total,
    totalPages,
  };
};

export async function getPublicAdmitCards(params: GetAdmitCardsParams = {}): Promise<{
  admitCards: AdmitCardItem[];
  total: number;
  totalPages: number;
}> {
  // If no search query, cache for fast high-concurrency loads
  if (!params.search) {
    return unstable_cache(
      () => fetchPublicAdmitCardsUncached(params),
      [
        `public-admit-cards-${params.stateCode || "all"}-${params.limit || 20}-${params.page || 1}-${params.includeCount === false ? "nocount" : "count"}`,
      ],
      { revalidate: 300, tags: ["exams", "admit-cards"] }
    )();
  }
  return fetchPublicAdmitCardsUncached(params);
}
