import { NextResponse } from "next/server";
import { getCanonicalSiteUrl } from "@/lib/constants";
import { renderSitemapIndexXml } from "@/lib/seo/sitemap";

export const revalidate = 21600; // 6 hours

export async function GET() {
  const xml = renderSitemapIndexXml(getCanonicalSiteUrl());

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400",
    },
  });
}
