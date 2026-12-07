import { Metadata } from "next";
import { createPublicClient } from "@/lib/supabase/public";
import { unstable_cache } from "next/cache";
import { constructMetadata, buildBreadcrumbJsonLd } from "@/lib/seo";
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

const getCachedDirectoryOrganizations = unstable_cache(
  async () => {
    const supabase = createPublicClient();
    const { data: orgs, error } = await (supabase.from("organizations") as any)
      .select("*, states_uts(*)")
      .eq("is_active", true)
      .order("name", { ascending: true });

    if (error || !orgs) return [];
    return orgs as any[];
  },
  ["public-directory-organizations"],
  { revalidate: 300, tags: ["organizations", "taxonomies"] }
);

export default async function PublicDirectoryPage() {
  const allOrgs = await getCachedDirectoryOrganizations();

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
      <DirectoryClientView allOrgs={allOrgs} />
    </>
  );
}
