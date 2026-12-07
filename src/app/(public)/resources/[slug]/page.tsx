import React from "react";
import { Metadata } from "next";
import { notFound } from "next/navigation";
import { getResourceBySlug, getRelatedResources } from "@/modules/resources/service";
import { RelatedOpeningsWidget } from "@/modules/resources/components/related-openings-widget";
import { ResourceDetailClient } from "@/modules/resources/components/resource-detail-client";
import { constructMetadata, buildBreadcrumbJsonLd } from "@/lib/seo";
import { getCanonicalSiteUrl } from "@/lib/constants";

export const revalidate = 300; // 5 minutes ISR cache
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

interface ResourceDetailPageProps {
  params: Promise<{
    slug: string;
  }>;
}

export async function generateMetadata(props: ResourceDetailPageProps): Promise<Metadata> {
  const params = await props.params;
  const resource = await getResourceBySlug(params.slug);

  if (!resource) {
    return constructMetadata({
      title: "Career Resource Not Found — SuchnaSetu",
      description: "The requested career guidance resource could not be found.",
      path: `/resources/${params.slug}`,
      noIndex: true,
    });
  }

  return constructMetadata({
    title: `${resource.title} — Official Career Guide`,
    description: resource.excerpt,
    path: `/resources/${resource.slug}`,
    keywords: resource.tags,
  });
}

export default async function ResourceDetailPage(props: ResourceDetailPageProps) {
  const params = await props.params;

  const resource = await getResourceBySlug(params.slug);

  if (!resource) {
    notFound();
  }

  const related = await getRelatedResources(resource.slug, resource.category_slug);
  const baseUrl = getCanonicalSiteUrl();

  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Resources", url: "/resources" },
    { name: resource.category?.name || "Career Guides", url: `/resources?category=${resource.category_slug}` },
    { name: resource.title, url: `/resources/${resource.slug}` },
  ];

  // Article Schema
  const articleSchema = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: resource.title,
    description: resource.excerpt,
    datePublished: resource.published_at,
    dateModified: resource.updated_at,
    author: {
      "@type": "Organization",
      name: resource.author_name,
      url: baseUrl,
    },
    publisher: {
      "@type": "Organization",
      name: "SuchnaSetu",
      url: baseUrl,
      logo: {
        "@type": "ImageObject",
        url: `${baseUrl}/icon.svg`,
      },
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": `${baseUrl}/resources/${resource.slug}`,
    },
  };

  // Google FAQPage Schema
  const faqSchema =
    resource.faqs && resource.faqs.length > 0
      ? {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: resource.faqs.map((faq) => ({
            "@type": "Question",
            name: faq.question,
            acceptedAnswer: {
              "@type": "Answer",
              text: faq.answer,
            },
          })),
        }
      : null;

  return (
    <>
      {/* Schemas */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(buildBreadcrumbJsonLd(breadcrumbs)) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleSchema) }}
      />
      {faqSchema && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
        />
      )}

      <ResourceDetailClient
        resource={resource}
        related={related}
        relatedOpeningsSlot={
          <RelatedOpeningsWidget tags={resource.tags} categorySlug={resource.category_slug} />
        }
      />
    </>
  );
}
