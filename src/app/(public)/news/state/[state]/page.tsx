import { Metadata } from "next";
import { fetchNewsFeed } from "@/modules/news/services/news-query-service";
import { NewsFeedClient } from "@/modules/news/components/news-feed-client";
import { constructMetadata, buildBreadcrumbJsonLd } from "@/lib/seo";
import { getLocalizedStateName } from "@/lib/i18n/config";
import { INDIAN_STATES } from "@/lib/constants/states";

interface StateNewsPageProps {
  params: Promise<{
    state: string;
  }>;
}

export const revalidate = 180;

export async function generateStaticParams() {
  return INDIAN_STATES.map((s) => ({
    state: s.code.toLowerCase(),
  }));
}

export async function generateMetadata({ params }: StateNewsPageProps): Promise<Metadata> {
  const { state: rawState } = await params;
  const stateCode = rawState.toUpperCase();
  const stateName = getLocalizedStateName(stateCode, "en") || stateCode;

  return constructMetadata({
    title: `${stateName} News & Regional Updates — SuchnaSetu News`,
    description: `Latest verified news, state government announcements, cabinet decisions, and local updates from ${stateName}.`,
    path: `/news/state/${rawState.toLowerCase()}`,
    canonicalPath: `/news/state/${rawState.toLowerCase()}`,
    availableLanguages: {
      en: `https://suchnasetu.in/news/state/${rawState.toLowerCase()}`,
      hi: `https://suchnasetu.in/news/state/${rawState.toLowerCase()}?lang=hi`,
    },
    manifest: "/news/manifest.webmanifest",
  });
}

export default async function StateNewsPage({ params }: StateNewsPageProps) {
  const { state: rawState } = await params;
  const stateCode = rawState.toUpperCase();
  const stateName = getLocalizedStateName(stateCode, "en") || stateCode;
  const stateNameHi = getLocalizedStateName(stateCode, "hi") || stateName;

  const { articles, total, totalPages } = await fetchNewsFeed({
    state: stateCode,
    page: 1,
    limit: 20,
    sort: "latest",
    lang: "en",
  });

  const pathname = `/news/state/${rawState.toLowerCase()}`;

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", url: "/" },
    { name: "News", url: "/news" },
    { name: `${stateName} News`, url: pathname },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <NewsFeedClient
        variant="state"
        stateCode={stateCode}
        stateName={stateName}
        stateNameHi={stateNameHi}
        pathname={pathname}
        initialArticles={articles}
        initialTotal={total}
        initialTotalPages={totalPages}
      />
    </>
  );
}
