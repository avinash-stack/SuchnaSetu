import http from "node:http";
import assert from "node:assert/strict";
import { decodeHtmlEntities, slugify } from "../src/lib/utils";
import { generateNewsSlug } from "../src/modules/news/utils/slugify";
import {
  buildJobPostingJsonLd,
  constructMetadata,
  hasMeaningfulSyllabusContent,
  isMalformedEntitySlug,
  isNonRecruitmentAdministrativeNotice,
} from "../src/lib/seo";
import { GET as getLlmsTxt } from "../src/app/llms.txt/route";
import { GET as getSitemapIndex } from "../src/app/sitemap.xml/route";
import { GET as getSitemapSection } from "../src/app/sitemaps/[section]/route";

async function runTests() {
  console.log("1. Testing HTML entity decoding and clean slug generation...");
  assert.equal(decodeHtmlEntities("Chief Justice&#8217;s Court &amp; &#039;Bench&#039;"), "Chief Justice’s Court & 'Bench'");
  assert.equal(slugify("Notice regarding Chief Justice&#8217;s Court"), "notice-regarding-chief-justices-court");
  const cleanNewsSlug = generateNewsSlug("&#039;&#039; Policy Update", "2026-12-07");
  assert.ok(cleanNewsSlug.startsWith("policy-update-"), `Unexpected news slug: ${cleanNewsSlug}`);
  assert.equal(isMalformedEntitySlug(cleanNewsSlug), false);
  assert.equal(isMalformedEntitySlug("039-039-a122bb"), true);
  assert.equal(isMalformedEntitySlug("sci-chief-justice8217s-court-03"), true);

  console.log("2. Testing administrative notice vs JobPosting / Syllabus schema rules...");
  assert.equal(
    isNonRecruitmentAdministrativeNotice(
      "Latest Updates Helpline Numbers of Court Masters and Moderators for 07.12.2026",
      "sci-latest-updates-helpline-numbers-of-court-masters-and-moderators-for-07122026-sci-4"
    ),
    true
  );
  assert.equal(
    isNonRecruitmentAdministrativeNotice("UPSC Civil Services Examination 2026", "upsc-cse-2026"),
    false
  );

  // Non-job notice must return null for JobPosting JSON-LD
  const badPosting = buildJobPostingJsonLd({
    title: "Notice regarding deletion of review and curative petitions listed by circulation",
    description: "Court notice",
    url: "https://suchnasetu.in/jobs/sci-notice-regarding-deletion-of-review",
    organizationName: "Supreme Court of India",
  });
  assert.equal(badPosting, null);

  // Genuine job without application_end_date must NOT fabricate validThrough (+30d)
  const validPostingNoExpiry = buildJobPostingJsonLd({
    title: "SSC Combined Graduate Level Examination 2026",
    description: "Official recruitment notification",
    url: "https://suchnasetu.in/jobs/ssc-cgl-2026",
    organizationName: "Staff Selection Commission",
    totalVacancies: 14582,
    datePosted: "2026-12-01T00:00:00Z",
    validThrough: null,
  });
  assert.ok(validPostingNoExpiry);
  assert.equal(validPostingNoExpiry.validThrough, undefined);

  // Genuine job WITH validThrough keeps ISO validThrough
  const validPostingWithExpiry = buildJobPostingJsonLd({
    title: "SSC Combined Graduate Level Examination 2026",
    description: "Official recruitment notification",
    url: "https://suchnasetu.in/jobs/ssc-cgl-2026",
    organizationName: "Staff Selection Commission",
    totalVacancies: 14582,
    datePosted: "2026-12-01T00:00:00Z",
    validThrough: "2026-12-31T23:59:59Z",
  });
  assert.equal(validPostingWithExpiry?.validThrough, "2026-12-31T23:59:59.000Z");

  // Syllabus quality gate
  assert.equal(
    hasMeaningfulSyllabusContent({
      title: "Helpline numbers of Court Masters",
      slug: "sci-helpline-numbers",
      syllabus_summary: "Detailed description placeholder",
    }),
    false
  );
  assert.equal(
    hasMeaningfulSyllabusContent({
      title: "UPSC Civil Services Preliminary Exam",
      slug: "upsc-cse-prelims",
      syllabus_summary: "Paper I General Studies and Paper II CSAT objective screening syllabus.",
    }),
    true
  );

  console.log("3. Testing constructMetadata self-canonical alternates (no phantom ?lang=hi)...");
  const prevUrl = process.env.NEXT_PUBLIC_SITE_URL;
  process.env.NEXT_PUBLIC_SITE_URL = "https://suchnasetu.in";
  const meta = constructMetadata({
    title: "SuchnaSetu News",
    path: "/news",
    canonicalPath: "/news",
  });
  assert.equal(meta.alternates?.canonical, "https://suchnasetu.in/news");
  assert.deepEqual(meta.alternates?.languages, {
    en: "https://suchnasetu.in/news",
    "x-default": "https://suchnasetu.in/news",
  });

  console.log("4. Testing /llms.txt GEO endpoint...");
  const llmsRes = await getLlmsTxt();
  assert.equal(llmsRes.status, 200);
  assert.match(llmsRes.headers.get("content-type") || "", /text\/plain/);
  assert.match(llmsRes.headers.get("cache-control") || "", /s-maxage=86400/);
  const llmsBody = await llmsRes.text();
  assert.match(llmsBody, /https:\/\/suchnasetu\.in\/sitemap\.xml/);
  assert.match(llmsBody, /https:\/\/suchnasetu\.in\/jobs/);

  console.log("5. Testing /sitemap.xml index and /sitemaps/[section] filtering & CDN headers...");
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url || "/", "http://127.0.0.1");
    const table = u.pathname.replace(/^\/rest\/v1\//, "");
    let rows: any[] = [];
    if (table === "organizations") {
      rows = [{ acronym: "UPSC", updated_at: "2026-12-01T00:00:00Z" }];
    } else if (table === "career_resources") {
      rows = [{ slug: "upsc-strategy", updated_at: "2026-12-02T00:00:00Z", published_at: "2026-12-01T00:00:00Z" }];
    } else if (table === "gov_jobs") {
      rows = [
        { slug: "upsc-cse-2026", title: "UPSC Civil Services 2026", updated_at: "2026-12-03T00:00:00Z", published_at: "2026-12-01T00:00:00Z" },
        { slug: "sci-notice-regarding-change-in-chief-justice8217s-court-03", title: "Notice regarding change in Chief Justice&#8217;s Court", updated_at: "2026-12-03T00:00:00Z", published_at: "2026-12-01T00:00:00Z" },
      ];
    } else if (table === "gov_exams") {
      rows = [
        {
          slug: "ssc-cgl-2026",
          title: "SSC CGL 2026",
          updated_at: "2026-12-03T00:00:00Z",
          published_at: "2026-12-01T00:00:00Z",
          syllabus_summary: "Tier 1 & Tier 2 quantitative aptitude, English, reasoning and general awareness.",
          pattern_description: null,
          marking_scheme: null,
        },
        {
          slug: "generic-exam-no-syllabus",
          title: "Generic Exam Notice 2026",
          updated_at: "2026-12-03T00:00:00Z",
          published_at: "2026-12-01T00:00:00Z",
          syllabus_summary: null,
          pattern_description: null,
          marking_scheme: null,
        },
        {
          slug: "sci-latest-updates-helpline-numbers-of-court-masters-for-07122026",
          title: "Helpline numbers of Court Masters and Moderators",
          updated_at: "2026-12-03T00:00:00Z",
          published_at: "2026-12-01T00:00:00Z",
          syllabus_summary: null,
          pattern_description: null,
          marking_scheme: null,
        },
      ];
    } else if (table === "news_articles") {
      rows = [
        { slug: "telangana-policy-51d303", title: "Telangana Policy", updated_at: "2026-12-04T00:00:00Z", published_at: "2026-12-04T00:00:00Z" },
        { slug: "039-039-a122bb", title: "&#039;&#039;", updated_at: "2026-12-04T00:00:00Z", published_at: "2026-12-04T00:00:00Z" },
      ];
    }
    res.setHeader("Content-Type", "application/json");
    res.writeHead(200);
    res.end(JSON.stringify(rows));
  });

  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const addr = srv.address();
  assert.ok(addr && typeof addr === "object");
  process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${addr.port}`;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";

  try {
    const idxRes = await getSitemapIndex();
    assert.equal(idxRes.status, 200);
    assert.match(idxRes.headers.get("cache-control") || "", /s-maxage=21600/);
    const idxXml = await idxRes.text();
    assert.match(idxXml, /<sitemapindex/);
    assert.match(idxXml, /https:\/\/suchnasetu\.in\/sitemaps\/core\.xml/);
    assert.match(idxXml, /https:\/\/suchnasetu\.in\/sitemaps\/jobs\.xml/);
    assert.match(idxXml, /https:\/\/suchnasetu\.in\/sitemaps\/exams\.xml/);
    assert.match(idxXml, /https:\/\/suchnasetu\.in\/sitemaps\/news\.xml/);

    const coreRes = await getSitemapSection(new Request("https://suchnasetu.in/sitemaps/core.xml"), {
      params: Promise.resolve({ section: "core.xml" }),
    });
    assert.equal(coreRes.status, 200);
    const coreXml = await coreRes.text();
    assert.match(coreXml, /https:\/\/suchnasetu\.in\/authorities\/upsc/);
    // Static core hub must NOT emit fake current-time lastmod
    assert.doesNotMatch(coreXml, /<loc>https:\/\/suchnasetu\.in<\/loc>\s*<lastmod>/);

    const jobsRes = await getSitemapSection(new Request("https://suchnasetu.in/sitemaps/jobs.xml"), {
      params: Promise.resolve({ section: "jobs.xml" }),
    });
    const jobsXml = await jobsRes.text();
    assert.match(jobsXml, /upsc-cse-2026/);
    assert.doesNotMatch(jobsXml, /8217s/);

    const examsRes = await getSitemapSection(new Request("https://suchnasetu.in/sitemaps/exams.xml"), {
      params: Promise.resolve({ section: "exams.xml" }),
    });
    const examsXml = await examsRes.text();
    assert.match(examsXml, /\/exams\/ssc-cgl-2026/);
    assert.match(examsXml, /\/syllabus\/ssc-cgl-2026/);
    assert.match(examsXml, /\/exams\/generic-exam-no-syllabus/);
    assert.doesNotMatch(examsXml, /\/syllabus\/generic-exam-no-syllabus/);
    assert.doesNotMatch(examsXml, /helpline-numbers/);

    const newsRes = await getSitemapSection(new Request("https://suchnasetu.in/sitemaps/news.xml"), {
      params: Promise.resolve({ section: "news.xml" }),
    });
    const newsXml = await newsRes.text();
    assert.match(newsXml, /telangana-policy-51d303/);
    assert.doesNotMatch(newsXml, /039-039-a122bb/);

    const badRes = await getSitemapSection(new Request("https://suchnasetu.in/sitemaps/bad.xml"), {
      params: Promise.resolve({ section: "bad.xml" }),
    });
    assert.equal(badRes.status, 404);

    console.log("ALL_SEO_GEO_TESTS_PASSED");
  } finally {
    if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SITE_URL;
    else process.env.NEXT_PUBLIC_SITE_URL = prevUrl;
    srv.close();
  }
}

runTests().catch((err) => {
  console.error("SEO_GEO_TEST_FAILED:", err);
  process.exit(1);
});
