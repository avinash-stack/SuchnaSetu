import { NextRequest, NextResponse } from "next/server";
import { getPublicJobs } from "@/modules/jobs/service";
import { getPublicExams } from "@/modules/exams/service";
import { getPublicResults } from "@/modules/results/service";
import { getPublicAdmitCards } from "@/modules/admit-cards/service";
import { getPublicResources } from "@/modules/resources/service";
import { fetchNewsFeed } from "@/modules/news/services/news-query-service";

export const dynamic = "force-dynamic";

const ALLOWED_PAGE_SIZES = new Set([10, 12, 20, 50, 100]);
const CACHE_HEADERS = {
  "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
};

function parsePage(raw: string | null): number {
  const parsed = parseInt(raw || "1", 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
}

function parseLimit(raw: string | null, fallback = 20): number {
  const parsed = parseInt(raw || String(fallback), 10);
  return ALLOWED_PAGE_SIZES.has(parsed) ? parsed : fallback;
}

/**
 * Lightweight read-only JSON endpoint powering interactive filtering and pagination
 * for ISR public listing routes without forcing SSR execution on canonical pages.
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get("type") || "").toLowerCase();
    const page = parsePage(searchParams.get("page"));
    const search = searchParams.get("search") || searchParams.get("q") || undefined;

    switch (type) {
      case "jobs": {
        const limit = parseLimit(searchParams.get("limit"), 20);
        const data = await getPublicJobs({
          search,
          categorySlug: searchParams.get("category") || undefined,
          organizationSlug: searchParams.get("organization") || undefined,
          qualificationSlug: searchParams.get("qualification") || undefined,
          stateCode: searchParams.get("state") || undefined,
          employmentType: searchParams.get("employmentType") || searchParams.get("empType") || undefined,
          page,
          limit,
        });
        return NextResponse.json({ success: true, ...data }, { status: 200, headers: CACHE_HEADERS });
      }

      case "exams": {
        const limit = parseLimit(searchParams.get("limit"), 20);
        const data = await getPublicExams({
          search,
          categorySlug: searchParams.get("category") || undefined,
          organizationSlug: searchParams.get("organization") || undefined,
          stateCode: searchParams.get("state") || undefined,
          mode: searchParams.get("mode") || undefined,
          page,
          limit,
        });
        return NextResponse.json({ success: true, ...data }, { status: 200, headers: CACHE_HEADERS });
      }

      case "results": {
        const limit = parseLimit(searchParams.get("limit"), 20);
        const data = await getPublicResults({
          search,
          stateCode: searchParams.get("state") || undefined,
          page,
          limit,
        });
        return NextResponse.json(
          { success: true, ...data, page, limit },
          { status: 200, headers: CACHE_HEADERS }
        );
      }

      case "admit_cards": {
        const limit = parseLimit(searchParams.get("limit"), 20);
        const data = await getPublicAdmitCards({
          search,
          stateCode: searchParams.get("state") || undefined,
          page,
          limit,
        });
        return NextResponse.json(
          { success: true, ...data, page, limit },
          { status: 200, headers: CACHE_HEADERS }
        );
      }

      case "resources": {
        const limit = parseLimit(searchParams.get("limit"), 12);
        const data = await getPublicResources({
          category: searchParams.get("category") || undefined,
          tag: searchParams.get("tag") || undefined,
          search,
          page,
          limit,
        });
        return NextResponse.json({ success: true, ...data }, { status: 200, headers: CACHE_HEADERS });
      }

      case "news": {
        const limit = parseLimit(searchParams.get("limit"), 20);
        const lang = searchParams.get("lang") === "hi" ? "hi" : "en";
        const data = await fetchNewsFeed({
          category: searchParams.get("category") || undefined,
          state: searchParams.get("state") || undefined,
          search,
          page,
          limit,
          sort: "latest",
          lang,
        });
        return NextResponse.json(
          { success: true, ...data, page, limit },
          { status: 200, headers: CACHE_HEADERS }
        );
      }

      default:
        return NextResponse.json(
          { success: false, error: "Unsupported listing type" },
          { status: 400 }
        );
    }
  } catch (error: any) {
    console.error("[Public Listings API Error]:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Internal Listings Error" },
      { status: 500 }
    );
  }
}
