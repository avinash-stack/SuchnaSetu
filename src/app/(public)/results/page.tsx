import { Metadata } from "next";
import { getPublicResults } from "@/modules/results/service";
import { ResultsPageClient } from "@/modules/results/components/results-page-client";
import { constructMetadata, buildBreadcrumbJsonLd } from "@/lib/seo";

export const revalidate = 300; // 5 minutes ISR cache

export async function generateMetadata(): Promise<Metadata> {
  return constructMetadata({
    title: "Government Exam Results & Merit Lists 2026 - Official Cutoffs",
    description:
      "Direct official scorecards, final merit lists, selection lists, cutoff announcements, and answer keys across central and state recruitment authorities.",
    path: "/results",
  });
}

export default async function PublicResultsPage() {
  const { results, total, totalPages } = await getPublicResults({
    page: 1,
    limit: 20,
  });

  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Results & Merit Lists", url: "/results" },
  ];
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(breadcrumbs);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <ResultsPageClient
        initialResults={results}
        initialTotal={total}
        initialTotalPages={totalPages}
      />
    </>
  );
}
