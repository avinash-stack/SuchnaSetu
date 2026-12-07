import { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicJobBySlug } from "@/modules/jobs/service";
import {
  constructMetadata,
  buildJobPostingJsonLd,
  buildGovNoticeJsonLd,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  isNonRecruitmentAdministrativeNotice,
} from "@/lib/seo";
import { getCanonicalSiteUrl } from "@/lib/constants";
import { resolveLocalizedJob } from "@/lib/i18n/localize";
import { JobDetailView } from "@/modules/jobs/components/job-detail-view";
import { generateVerifiedJobFaqs } from "@/modules/jobs/utils/generate-job-faqs";

export const revalidate = 300; // 5 minutes cache for high performance & instant mobile rendering
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

interface JobDetailPageProps {
  params: Promise<{
    slug: string;
  }>;
}

export async function generateMetadata({ params }: JobDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const rawJob = await getPublicJobBySlug(slug);

  if (!rawJob) {
    return constructMetadata({
      title: "Notice Not Found",
      description: "The requested official notice could not be found.",
      noIndex: true,
    });
  }

  const job = resolveLocalizedJob(rawJob, "en");
  const orgName = job.organization?.name || "Government Authority";
  const orgAcronym = job.organization?.acronym || "";
  const postCount = job.total_vacancies ? ` (${job.total_vacancies} Posts)` : "";
  const shouldNoIndex = isNonRecruitmentAdministrativeNotice(rawJob.title, rawJob.slug);

  return constructMetadata({
    title: job.meta_title || `${job.title} Recruitment 2026${postCount} - ${orgAcronym || orgName}`,
    description:
      job.meta_description ||
      `Official recruitment notice for ${job.total_vacancies || "multiple"} vacancies by ${orgName}. Check eligibility, online application dates, selection process, and official gazette notification.`,
    path: `/jobs/${rawJob.slug}`,
    canonicalPath: `/jobs/${rawJob.slug}`,
    noIndex: shouldNoIndex,
    keywords: [
      `${job.title} 2026`,
      `${orgAcronym || orgName} Recruitment 2026`,
      `${orgAcronym || orgName} Apply Online`,
      `${job.title} Syllabus`,
      `${job.title} Notification PDF`,
    ],
  });
}

export default async function PublicJobDetailPage({ params }: JobDetailPageProps) {
  const { slug } = await params;

  const job = await getPublicJobBySlug(slug);

  if (!job) {
    notFound();
  }

  const org = job.organization;
  const baseUrl = getCanonicalSiteUrl();

  // Structured JobPosting schema (falls back to GovernmentPermit for admit-card / answer-key / administrative notices)
  const jobPostingJsonLd = buildJobPostingJsonLd({
        title: `${job.title} (${org?.acronym || org?.name || "Govt"})`,
        description: job.summary || `${job.title} official recruitment notification by ${org?.name || "Government of India"}.`,
        url: `${baseUrl}/jobs/${job.slug}`,
        organizationName: org?.name || "Government of India",
        organizationUrl: org?.website_url,
        datePosted: job.published_at,
        validThrough: job.application_end_date,
        stateCode: job.state_code,
        jobLocationState: typeof job.state === "string" ? job.state : job.state?.name,
        employmentType: job.employment_type,
        totalVacancies: job.total_vacancies,
        salaryMin: job.salary_min,
        salaryMax: job.salary_max,
        payScaleDetails: job.pay_scale_details,
        educationRequirements: job.eligibility?.education_qualification || job.qualification_summary || job.qualification?.name,
        experienceRequirements: job.eligibility?.experience_details,
        directApplyUrl: job.official_apply_url,
      });

  const primaryJsonLd =
    jobPostingJsonLd ||
    buildGovNoticeJsonLd({
      title: job.title,
      description: job.summary || `${job.title} official notice issued by ${org?.name || "Government of India"}.`,
      url: `${baseUrl}/jobs/${job.slug}`,
      organizationName: org?.name || "Government of India",
      datePublished: job.published_at,
      dateModified: job.updated_at,
    });

  // Structured Breadcrumbs schema
  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Government Jobs", url: "/jobs" },
    ...(job.state_code ? [{ name: job.state_code, url: `/state/${job.state_code.toLowerCase()}` }] : []),
    { name: job.title, url: `/jobs/${job.slug}` },
  ];
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(breadcrumbs);

  // Structured FAQPage schema
  const verifiedFaqs = generateVerifiedJobFaqs(job);
  const faqJsonLd = buildFaqJsonLd(verifiedFaqs);

  return (
    <>
      {/* Inject Google Search Central Structured Data */}
      {primaryJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(primaryJsonLd) }}
        />
      )}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      {faqJsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
        />
      )}

      {/* Multilingual Reactive Detail View */}
      <JobDetailView job={job} />
    </>
  );
}
