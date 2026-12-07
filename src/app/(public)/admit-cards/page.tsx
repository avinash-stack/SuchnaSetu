import { Metadata } from "next";
import { getPublicAdmitCards } from "@/modules/admit-cards/service";
import { AdmitCardsPageClient } from "@/modules/admit-cards/components/admit-cards-page-client";
import { constructMetadata, buildBreadcrumbJsonLd } from "@/lib/seo";

export const revalidate = 300; // 5 minutes ISR cache

export async function generateMetadata(): Promise<Metadata> {
  return constructMetadata({
    title: "Admit Cards 2026 - Government Exams & Recruitment Hall Tickets",
    description:
      "Direct official links to download government exam admit cards, hall tickets, call letters, and test venue intimation slips.",
    path: "/admit-cards",
  });
}

export default async function PublicAdmitCardsPage() {
  const { admitCards, total, totalPages } = await getPublicAdmitCards({
    page: 1,
    limit: 20,
  });

  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Admit Cards", url: "/admit-cards" },
  ];
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(breadcrumbs);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <AdmitCardsPageClient
        initialAdmitCards={admitCards}
        initialTotal={total}
        initialTotalPages={totalPages}
      />
    </>
  );
}
