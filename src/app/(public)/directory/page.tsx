import { Metadata } from "next";
import { constructMetadata, buildBreadcrumbJsonLd } from "@/lib/seo";
import { getPublicOrganizations } from "@/modules/directory/service";
import { DirectoryClientView } from "@/modules/directory/components/directory-client-view";

export const revalidate = 300; // 5 minutes ISR cache

export async function generateMetadata(): Promise<Metadata> {
  return constructMetadata({
    title: "Recruiting Organizations, Commissions & Courts Directory",
    description:
      "Official public directory of government recruiting authorities, UPSC, SSC, State PSCs, High Courts, Central PSUs, and ministries across India.",
    path: "/directory",
  });
}

export default async function PublicDirectoryPage() {
  const { organizations, total, totalPages } = await getPublicOrganizations({
    page: 1,
    limit: 24,
  });

  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Recruiting Authorities Directory", url: "/directory" },
  ];
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(breadcrumbs);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <DirectoryClientView
        initialOrgs={organizations}
        initialTotal={total}
        initialTotalPages={totalPages}
      />
    </>
  );
}
