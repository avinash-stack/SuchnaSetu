import { Metadata } from "next";
import { getPublicJobs, getJobTaxonomies } from "@/modules/jobs/service";
import { JobsPageClient } from "@/modules/jobs/components/jobs-page-client";
import { constructMetadata, buildBreadcrumbJsonLd } from "@/lib/seo";

export const revalidate = 120; // 2 minutes ISR cache for instant mobile listing rendering

export async function generateMetadata(): Promise<Metadata> {
  return constructMetadata({
    title: "Government Jobs & Recruitment Notifications 2026 - Official Gazette Feeds",
    description:
      "Search verified government recruitment notifications from UPSC, SSC, State PSCs, High Courts, Banks, Railways, and Defence.",
    path: "/jobs",
  });
}

export default async function PublicJobsPage() {
  const [{ jobs, total, totalPages }, taxonomies] = await Promise.all([
    getPublicJobs({
      page: 1,
      limit: 20,
    }),
    getJobTaxonomies(),
  ]);

  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Government Jobs", url: "/jobs" },
  ];
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(breadcrumbs);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <JobsPageClient
        initialJobs={jobs}
        initialTotal={total}
        initialTotalPages={totalPages}
        taxonomies={taxonomies}
      />
    </>
  );
}
