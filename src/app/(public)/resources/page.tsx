import React from "react";
import { Metadata } from "next";
import { getPublicResources, getResourceCategories } from "@/modules/resources/service";
import { ResourcesPageClient } from "@/modules/resources/components/resources-page-client";
import { constructMetadata, buildBreadcrumbJsonLd } from "@/lib/seo";

export const revalidate = 120; // 2 minutes ISR cache

export async function generateMetadata(): Promise<Metadata> {
  return constructMetadata({
    title: "Career Guidance & Examination Resources — Official Study Roadmaps & Pay Guides",
    description:
      "Authoritative career preparation strategies, 7th Pay Commission salary structures, syllabus breakdowns, and eligibility guides for Indian competitive examinations (UPSC, SSC, Railway, Banking, State PSCs).",
    path: "/resources",
    keywords: [
      "career guidance",
      "sarkari naukri preparation",
      "ssc cgl study plan",
      "upsc eligibility rules",
      "7th pay commission salary",
      "rrb alp syllabus",
      "bank po vs ssc cgl",
    ],
  });
}

export default async function ResourcesPage() {
  const [categories, result] = await Promise.all([
    getResourceCategories(),
    getPublicResources({
      page: 1,
      limit: 12,
    }),
  ]);

  const { items: resources, total, totalPages } = result;

  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Career Resources", url: "/resources" },
  ];

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(buildBreadcrumbJsonLd(breadcrumbs)),
        }}
      />
      <ResourcesPageClient
        categories={categories}
        initialItems={resources}
        initialTotal={total}
        initialTotalPages={totalPages}
      />
    </>
  );
}
