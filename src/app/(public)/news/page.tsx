import { Metadata } from "next";
import {
  fetchTopStories,
  fetchNewsFeed,
  fetchCategoryList,
} from "@/modules/news/services/news-query-service";
import { NewsFeedClient } from "@/modules/news/components/news-feed-client";
import { constructMetadata, buildBreadcrumbJsonLd } from "@/lib/seo";

export const revalidate = 120; // 2 minutes ISR cache

export async function generateMetadata(): Promise<Metadata> {
  return constructMetadata({
    title: "SuchnaSetu News — Verified Indian Public Affairs, Policy & National Updates",
    description:
      "Direct verified reporting on national developments, education reforms, cabinet decisions, government policies, state circulars, and civic advisories.",
    path: "/news",
    canonicalPath: "/news",
    availableLanguages: {
      en: "https://suchnasetu.in/news",
      hi: "https://suchnasetu.in/news?lang=hi",
    },
    manifest: "/news/manifest.webmanifest",
  });
}

export default async function NewsPortalPage() {
  const [topStories, newsResult, categories] = await Promise.all([
    fetchTopStories(4),
    fetchNewsFeed({
      page: 1,
      limit: 20,
      sort: "latest",
      lang: "en",
    }),
    fetchCategoryList(),
  ]);

  const { articles, total, totalPages } = newsResult;

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", url: "/" },
    { name: "News", url: "/news" },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <NewsFeedClient
        variant="portal"
        initialTopStories={topStories}
        initialArticles={articles}
        initialTotal={total}
        initialTotalPages={totalPages}
        categories={categories}
      />
    </>
  );
}
