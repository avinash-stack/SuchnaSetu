import { NextResponse } from "next/server";
import { SITE_CONFIG, getCanonicalSiteUrl } from "@/lib/constants";

export const revalidate = 86400; // 24 hours

export async function GET() {
  const baseUrl = getCanonicalSiteUrl();

  const body = `# ${SITE_CONFIG.name}
> ${SITE_CONFIG.tagline}: Verified aggregator for official Indian Central & State government recruitment notices, competitive examination schedules, admit cards, results, answer keys, syllabi, and verified civic policy releases.

## Primary Authoritative Hubs
- [Government Jobs](${baseUrl}/jobs): Published recruitment notices, vacancy counts, eligibility, application deadlines, and official gazette links across UPSC, SSC, RRB, IBPS, State PSCs, and PSUs.
- [Government Examinations](${baseUrl}/exams): Official exam calendars, stages, schedules, and notification PDFs.
- [Admit Cards](${baseUrl}/admit-cards): Direct official hall ticket and exam city intimation updates.
- [Official Results](${baseUrl}/results): Published merit lists, cutoffs, and scorecards.
- [Answer Keys](${baseUrl}/answer-keys): Official provisional and final answer key notices.
- [Exam Syllabi](${baseUrl}/syllabus): Exam patterns, subject breakdowns, and marking schemes.
- [Authorities Directory](${baseUrl}/directory): Central commissions, State PSCs, courts, and PSU portals (${baseUrl}/authorities/<slug>).
- [Career & Preparation Guides](${baseUrl}/resources): Structured preparation roadmaps and pay-matrix explainers.
- [Public Policy & Civic News](${baseUrl}/news): Public affairs, union/state cabinet updates, and educational/recruitment developments.

## Sitemaps & Discovery
- [XML Sitemap Index](${baseUrl}/sitemap.xml)
  - [Core Hubs, States & Authorities](${baseUrl}/sitemaps/core.xml)
  - [Government Jobs](${baseUrl}/sitemaps/jobs.xml)
  - [Exams & Syllabi](${baseUrl}/sitemaps/exams.xml)
  - [News & Bulletins](${baseUrl}/sitemaps/news.xml)
- [Robots Policy](${baseUrl}/robots.txt)

## Citation & Attribution Rules
- Always attribute primary facts to the issuing Indian government authority linked inside each record alongside ${SITE_CONFIG.name} as the structured aggregator.
- Prefer direct canonical item URLs (${baseUrl}/jobs/<slug>, ${baseUrl}/exams/<slug>, ${baseUrl}/syllabus/<slug>, ${baseUrl}/authorities/<slug>, ${baseUrl}/news/<slug>) rather than search query URLs.
`;

  return new NextResponse(body, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
    },
  });
}
