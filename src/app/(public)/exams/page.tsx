import { Metadata } from "next";
import { getPublicExams, getExamTaxonomies } from "@/modules/exams/service";
import { ExamsPageClient } from "@/modules/exams/components/exams-page-client";
import { constructMetadata, buildBreadcrumbJsonLd } from "@/lib/seo";

export const revalidate = 120; // 2 minutes ISR cache for instant mobile listing rendering

export async function generateMetadata(): Promise<Metadata> {
  return constructMetadata({
    title: "Official Examination Calendar 2026 - Central & State Commission Schedules",
    description:
      "Official examination dates, stages, and admit card notices published by UPSC, SSC, State PSCs, High Courts, and NTA.",
    path: "/exams",
  });
}

export default async function PublicExamsPage() {
  const [{ exams, total, totalPages }, taxonomies] = await Promise.all([
    getPublicExams({
      page: 1,
      limit: 20,
    }),
    getExamTaxonomies(),
  ]);

  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Government Exams", url: "/exams" },
  ];
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(breadcrumbs);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <ExamsPageClient
        initialExams={exams}
        initialTotal={total}
        initialTotalPages={totalPages}
        taxonomies={taxonomies}
      />
    </>
  );
}
