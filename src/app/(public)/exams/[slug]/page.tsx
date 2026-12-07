import { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPublicExamBySlug } from "@/modules/exams/service";
import {
  constructMetadata,
  buildGovExamJsonLd,
  buildGovNoticeJsonLd,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  isNonRecruitmentAdministrativeNotice,
} from "@/lib/seo";
import { getCanonicalSiteUrl } from "@/lib/constants";
import { resolveLocalizedExam } from "@/lib/i18n/localize";
import { ExamDetailView } from "@/modules/exams/components/exam-detail-view";
import { generateVerifiedExamFaqs } from "@/modules/exams/utils/generate-exam-faqs";

export const revalidate = 300; // 5 minutes cache for high performance & instant mobile rendering
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

interface ExamDetailPageProps {
  params: Promise<{
    slug: string;
  }>;
}

export async function generateMetadata({ params }: ExamDetailPageProps): Promise<Metadata> {
  const { slug } = await params;
  const rawExam = await getPublicExamBySlug(slug);

  if (!rawExam) {
    return constructMetadata({
      title: "Examination Not Found",
      description: "The requested official examination schedule could not be found.",
      noIndex: true,
    });
  }

  const exam = resolveLocalizedExam(rawExam, "en");
  const orgName = exam.organization?.name || "Official Examination Authority";
  const orgAcronym = exam.organization?.acronym || "";
  const shouldNoIndex = isNonRecruitmentAdministrativeNotice(rawExam.title, rawExam.slug);

  return constructMetadata({
    title: exam.meta_title || `${exam.title} 2026 - Notification, Syllabus, Admit Card & Result | ${orgAcronym || orgName}`,
    description:
      exam.meta_description ||
      `Official examination schedule, syllabus, and pattern for ${exam.title} conducted by ${orgName}. Check exam dates, admit card release, answer key, and eligibility.`,
    path: `/exams/${rawExam.slug}`,
    canonicalPath: `/exams/${rawExam.slug}`,
    noIndex: shouldNoIndex,
    keywords: [
      `${exam.title} 2026`,
      `${orgAcronym || orgName} Exam Date`,
      `${exam.title} Syllabus PDF`,
      `${exam.title} Admit Card 2026`,
      `${exam.title} Answer Key`,
    ],
  });
}

export default async function PublicExamDetailPage({ params }: ExamDetailPageProps) {
  const { slug } = await params;
  const exam = await getPublicExamBySlug(slug);

  if (!exam) {
    notFound();
  }

  const org = exam.organization;
  const dates = exam.important_dates || [];
  const examStartDate = dates.find((d) => d.date_type === "exam_start");
  const examEndDate = dates.find((d) => d.date_type === "exam_end");
  const baseUrl = getCanonicalSiteUrl();

  const jsonLd = isNonRecruitmentAdministrativeNotice(exam.title, exam.slug)
    ? buildGovNoticeJsonLd({
        title: exam.title,
        description: exam.description || `${exam.title} issued by ${org?.name || "Government Authority"}.`,
        url: `${baseUrl}/exams/${exam.slug}`,
        organizationName: org?.name || "Government Authority",
        datePublished: exam.published_at,
        dateModified: exam.updated_at,
      })
    : buildGovExamJsonLd({
        title: `${exam.title} (${org?.acronym || org?.name || "Official"})`,
        description: exam.description,
        url: `${baseUrl}/exams/${exam.slug}`,
        organizationName: org?.name || "Government Authority",
        startDate: examStartDate?.event_date || exam.published_at,
        endDate: examEndDate?.event_date,
        mode: exam.mode,
        datePublished: exam.published_at,
        dateModified: exam.updated_at,
        stateCode: exam.state_code,
      });

  const breadcrumbs = [
    { name: "Home", url: "/" },
    { name: "Examinations", url: "/exams" },
    ...(exam.state_code ? [{ name: exam.state_code, url: `/state/${exam.state_code.toLowerCase()}` }] : []),
    { name: exam.title, url: `/exams/${exam.slug}` },
  ];
  const breadcrumbJsonLd = buildBreadcrumbJsonLd(breadcrumbs);

  // Structured FAQPage schema
  const verifiedFaqs = generateVerifiedExamFaqs(exam);
  const faqJsonLd = buildFaqJsonLd(verifiedFaqs);

  return (
    <>
      {/* Schema.org Structured Data */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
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
      <ExamDetailView exam={exam} />
    </>
  );
}
