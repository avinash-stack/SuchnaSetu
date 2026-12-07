import { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  fetchNewsFeed,
  fetchCategoryBySlug,
  fetchCategoryList,
} from "@/modules/news/services/news-query-service";
import { NewsFeedClient } from "@/modules/news/components/news-feed-client";
import { constructMetadata, buildBreadcrumbJsonLd } from "@/lib/seo";

interface CategoryPageProps {
  params: Promise<{
    category: string;
  }>;
}

export const revalidate = 180;

export async function generateStaticParams() {
  const categories = await fetchCategoryList();
  return categories.map((c) => ({
    category: c.slug,
  }));
}

export async function generateMetadata({ params }: CategoryPageProps): Promise<Metadata> {
  const { category: rawCategory } = await params;
  const category = await fetchCategoryBySlug(rawCategory);

  if (!category) {
    return constructMetadata({
      title: "Category Not Found",
      description: "The requested news category could not be found.",
      manifest: "/news/manifest.webmanifest",
    });
  }

  return constructMetadata({
    title: `${category.name} News & Policy Updates — SuchnaSetu News`,
    description: `Latest verified news, policy decisions, and national developments in ${category.name}.`,
    path: `/news/category/${category.slug}`,
    canonicalPath: `/news/category/${category.slug}`,
    availableLanguages: {
      en: `https://suchnasetu.in/news/category/${category.slug}`,
      hi: `https://suchnasetu.in/news/category/${category.slug}?lang=hi`,
    },
    manifest: "/news/manifest.webmanifest",
  });
}

export default async function NewsCategoryPage({ params }: CategoryPageProps) {
  const { category: rawCategory } = await params;
  const category = await fetchCategoryBySlug(rawCategory);

  if (!category) {
    notFound();
  }

  const { articles, total, totalPages } = await fetchNewsFeed({
    category: category.slug,
    page: 1,
    limit: 20,
    sort: "latest",
    lang: "en",
  });

  const breadcrumbJsonLd = buildBreadcrumbJsonLd([
    { name: "Home", url: "/" },
    { name: "News", url: "/news" },
    { name: category.name, url: `/news/category/${category.slug}` },
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <NewsFeedClient
        variant="category"
        category={category}
        initialArticles={articles}
        initialTotal={total}
        initialTotalPages={totalPages}
      />
    </>
  );
}
