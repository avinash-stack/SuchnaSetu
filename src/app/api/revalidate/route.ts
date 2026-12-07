import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { verifyCronRequestAuth } from "@/lib/auth/cron";

export const dynamic = "force-dynamic";

/**
 * Lightweight on-demand cache revalidation endpoint.
 * Called by GitHub Actions after background ingestion completes.
 * Runtime: <100ms (does NOT execute any scraping or ingestion).
 */
export async function POST(request: NextRequest) {
  return handleRevalidate(request);
}

export async function GET(request: NextRequest) {
  return handleRevalidate(request);
}

async function handleRevalidate(request: NextRequest) {
  const auth = verifyCronRequestAuth(request);
  if (!auth.authorized) {
    return auth.response;
  }

  const pathParam = request.nextUrl.searchParams.get("path");
  const revalidatedPaths: string[] = [];

  try {
    if (pathParam) {
      revalidatePath(pathParam);
      revalidatedPaths.push(pathParam);
    } else {
      // Revalidate primary public landing, aggregator feeds, and sitemap index/sections
      const defaultPaths = [
        "/",
        "/jobs",
        "/exams",
        "/news",
        "/llms.txt",
        "/sitemap.xml",
        "/sitemaps/core.xml",
        "/sitemaps/jobs.xml",
        "/sitemaps/exams.xml",
        "/sitemaps/news.xml",
      ];
      for (const p of defaultPaths) {
        revalidatePath(p);
        revalidatedPaths.push(p);
      }
    }

    return NextResponse.json({
      revalidated: true,
      paths: revalidatedPaths,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    console.error("[REVALIDATE ERROR]:", err);
    return NextResponse.json(
      { revalidated: false, error: err.message || "Failed to revalidate paths" },
      { status: 500 }
    );
  }
}
