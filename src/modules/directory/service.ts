import { createPublicClient } from "@/lib/supabase/public";
import { unstable_cache } from "next/cache";
import { INDIAN_STATES } from "@/lib/constants/states";

export interface DirectoryOrganizationItem {
  id: string;
  name: string;
  acronym: string | null;
  slug: string;
  jurisdiction: string | null;
  state_code: string | null;
  website_url: string | null;
  states_uts?: {
    code: string;
    name: string;
  } | null;
}

export interface DirectoryFilterParams {
  search?: string;
  jurisdiction?: string;
  state?: string;
  page?: number;
  limit?: number;
}

const DIRECTORY_ORG_PROJECTION =
  "id, name, acronym, slug, jurisdiction, state_code, website_url, states_uts(code, name)";

const DEFAULT_DIRECTORY_LIMIT = 24;
const MAX_DIRECTORY_LIMIT = 50;

function sanitizePostgrestTerm(raw: string): string {
  return raw.replace(/[,()]/g, " ").replace(/\s+/g, " ").trim();
}

async function fetchPublicOrganizationsUncached(
  params: DirectoryFilterParams = {}
): Promise<{
  organizations: DirectoryOrganizationItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}> {
  const supabase = createPublicClient();
  const page = Math.max(1, params.page || 1);
  const rawLimit = params.limit || DEFAULT_DIRECTORY_LIMIT;
  const limit = Math.max(1, Math.min(MAX_DIRECTORY_LIMIT, rawLimit));
  const offset = (page - 1) * limit;

  let query = (supabase.from("organizations") as any)
    .select(DIRECTORY_ORG_PROJECTION, { count: "exact" })
    .eq("is_active", true);

  if (params.state) {
    query = query.eq("state_code", params.state.trim().toUpperCase());
  }

  const jurisdiction = (params.jurisdiction || "all").trim().toLowerCase();
  if (jurisdiction !== "all") {
    if (jurisdiction === "central") {
      query = query.or("jurisdiction.ilike.central,jurisdiction.ilike.national");
    } else if (jurisdiction === "state") {
      query = query.ilike("jurisdiction", "state");
    } else if (jurisdiction === "judiciary") {
      query = query.or(
        "jurisdiction.ilike.%judiciar%,jurisdiction.ilike.%court%,name.ilike.%court%"
      );
    } else if (jurisdiction === "psu") {
      query = query.or(
        "jurisdiction.ilike.%psu%,jurisdiction.ilike.%enterprise%,name.ilike.%corporation%,name.ilike.%limited%"
      );
    } else if (jurisdiction === "autonomous") {
      query = query.or(
        "jurisdiction.ilike.%autonomous%,jurisdiction.ilike.%commission%,jurisdiction.ilike.%board%"
      );
    }
  }

  const cleanSearch = sanitizePostgrestTerm(params.search || "");
  if (cleanSearch) {
    const lowerSearch = cleanSearch.toLowerCase();
    const matchedStateCodes = INDIAN_STATES.filter((st) =>
      st.name.toLowerCase().includes(lowerSearch)
    ).map((st) => st.code);

    const orClauses = [
      `name.ilike.%${cleanSearch}%`,
      `acronym.ilike.%${cleanSearch}%`,
      `slug.ilike.%${cleanSearch}%`,
      `jurisdiction.ilike.%${cleanSearch}%`,
    ];

    for (const code of matchedStateCodes.slice(0, 5)) {
      orClauses.push(`state_code.eq.${code}`);
    }

    query = query.or(orClauses.join(","));
  }

  const { data, count, error } = await query
    .order("name", { ascending: true })
    .range(offset, offset + limit - 1);

  if (error) {
    console.error("[Directory Service Error]:", error);
    return { organizations: [], total: 0, page, limit, totalPages: 0 };
  }

  const total = count || 0;
  return {
    organizations: (data || []) as DirectoryOrganizationItem[],
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
}

const getCachedDefaultDirectoryWrapped = unstable_cache(
  async () =>
    fetchPublicOrganizationsUncached({
      jurisdiction: "all",
      page: 1,
      limit: DEFAULT_DIRECTORY_LIMIT,
    }),
  ["public-directory-organizations-paginated-v1"],
  { revalidate: 300, tags: ["organizations", "taxonomies"] }
);

/**
 * Fetches paginated recruiting organizations with explicit field projections and SQL-level filtering.
 * Uses Next.js cache for the canonical unfiltered Page 1 view.
 */
export async function getPublicOrganizations(
  params: DirectoryFilterParams = {}
) {
  const isDefault =
    (!params.jurisdiction || params.jurisdiction.toLowerCase() === "all") &&
    !params.search &&
    !params.state &&
    (!params.page || params.page === 1) &&
    (!params.limit || params.limit === DEFAULT_DIRECTORY_LIMIT);

  if (isDefault) {
    return getCachedDefaultDirectoryWrapped();
  }

  return fetchPublicOrganizationsUncached(params);
}
