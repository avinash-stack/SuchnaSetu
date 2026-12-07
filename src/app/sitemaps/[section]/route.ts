import { NextResponse } from "next/server";
import { getCanonicalSiteUrl } from "@/lib/constants";
import {
  SITEMAP_SECTIONS,
  SitemapSection,
  renderSectionSitemapXml,
} from "@/lib/seo/sitemap";

export const revalidate = 21600; // 6 hours
export const dynamicParams = true;

export function generateStaticParams() {
  return SITEMAP_SECTIONS.map((section) => ({ section: `${section}.xml` }));
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ section: string }> }
) {
  const { section: rawSection } = await context.params;
  const cleanName = rawSection.replace(/\.xml$/i, "").toLowerCase();

  if (!SITEMAP_SECTIONS.includes(cleanName as SitemapSection)) {
    return new NextResponse("Not Found", { status: 404 });
  }

  const xml = await renderSectionSitemapXml(cleanName as SitemapSection, getCanonicalSiteUrl());

  return new NextResponse(xml, {
    status: 200,
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=21600, stale-while-revalidate=86400",
    },
  });
}
