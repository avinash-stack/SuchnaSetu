import http from "node:http";
import assert from "node:assert/strict";
import {
  formatPostgrestIlikePattern,
  buildPostgrestIlikeOrClauses,
} from "../src/lib/supabase/postgrest";
import { extractNewsQueryParams } from "../src/modules/news/components/news-feed-client";

/**
 * Validates that every operand in a PostgREST `or=(...)` expression keeps `,`, `(`, `)`
 * inside double quotes (unless inside an `.in.(...)` list) so PostgREST logic-tree parsing cannot fail.
 */
function assertValidPostgrestOrExpression(orParam: string) {
  assert.ok(orParam.startsWith("(") && orParam.endsWith(")"), `Expected outer parens in ${orParam}`);
  const inner = orParam.slice(1, -1);

  let inQuotes = false;
  let inListDepth = 0;
  let escaped = false;
  let currentOperand = "";
  const operands: string[] = [];

  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (escaped) {
      escaped = false;
      currentOperand += ch;
      continue;
    }
    if (ch === "\\" && inQuotes) {
      escaped = true;
      currentOperand += ch;
      continue;
    }
    if (ch === '"') {
      inQuotes = !inQuotes;
      currentOperand += ch;
      continue;
    }
    if (!inQuotes) {
      if (ch === "(") {
        inListDepth++;
      } else if (ch === ")") {
        assert.ok(inListDepth > 0, `Unmatched closing paren in PostgREST expression: ${orParam}`);
        inListDepth--;
      } else if (ch === "," && inListDepth === 0) {
        operands.push(currentOperand);
        currentOperand = "";
        continue;
      }
    }
    currentOperand += ch;
  }

  assert.equal(inQuotes, false, `Unclosed quote in PostgREST expression: ${orParam}`);
  assert.equal(inListDepth, 0, `Unclosed nested paren in PostgREST expression: ${orParam}`);
  if (currentOperand) operands.push(currentOperand);

  for (const op of operands) {
    assert.match(
      op,
      /^[a-z0-9_]+\.(ilike\."%.*%"|in\.\([^)]*\)|eq\.[^,()]+)$/i,
      `Unsafe or malformed PostgREST OR operand: ${op}`
    );
  }
}

async function runTests() {
  console.log("1. Testing PostgREST escaping helpers...");
  assert.equal(formatPostgrestIlikePattern("   "), null);
  assert.equal(
    formatPostgrestIlikePattern("Exam (Tier-1), SSC"),
    '"%Exam (Tier-1), SSC%"'
  );
  assert.equal(
    formatPostgrestIlikePattern('50%_quota "test"'),
    '"%50\\\\%\\\\_quota \\"test\\"%"'
  );
  assert.equal(
    formatPostgrestIlikePattern("बिहार, भर्ती (2026)"),
    '"%बिहार, भर्ती (2026)%"'
  );

  const clauses = buildPostgrestIlikeOrClauses(
    ["title", "summary"],
    ["Exam (Tier-1), SSC", "Exam (Tier-1), SSC"]
  );
  assert.equal(clauses.length, 2);
  assertValidPostgrestOrExpression(`(${clauses.join(",")})`);

  console.log("2. Testing NewsFeedClient query param extraction (/news?search= and /news?q=)...");
  const fromSearch = extractNewsQueryParams("search=UPSC%20Civil&page=2&lang=hi");
  assert.equal(fromSearch.q, "UPSC Civil");
  assert.equal(fromSearch.page, "2");
  assert.equal(fromSearch.lang, "hi");

  const fromQ = extractNewsQueryParams("q=%E0%A4%AC%E0%A4%BF%E0%A4%B9%E0%A4%BE%E0%A4%B0");
  assert.equal(fromQ.q, "बिहार");

  const qPriority = extractNewsQueryParams("q=primary&search=fallback");
  assert.equal(qPriority.q, "primary");

  console.log("3. Testing live Supabase PostgREST queries against local mock HTTP server...");
  const capturedRequests: Array<{ table: string; searchParams: URLSearchParams }> = [];
  const qualUuid = "44444444-4444-4000-8000-000000000001";

  const srv = http.createServer((req, res) => {
    const u = new URL(req.url || "/", "http://127.0.0.1");
    const table = u.pathname.replace(/^\/rest\/v1\//, "");
    capturedRequests.push({ table, searchParams: u.searchParams });

    let rows: any[] = [];
    if (table === "qualifications") {
      rows = [{ id: qualUuid, name: "Graduate", slug: "graduate" }];
    } else if (table === "organizations") {
      rows = [{ id: "11111111-1111-4000-8000-000000000001", name: "Union Public Service Commission", acronym: "UPSC", slug: "upsc", state_code: null }];
    } else if (table === "categories") {
      rows = [{ id: "22222222-2222-4000-8000-000000000001", name: "Civil Services", slug: "civil-services" }];
    } else if (table === "gov_jobs") {
      rows = [{ id: "33333333-3333-4000-8000-000000000001", slug: "job-1", title: "SSC (Tier-1) Job", status: "published", organization: null, category: null, qualification: { id: qualUuid, name: "Graduate", slug: "graduate" }, state: null, translations: [] }];
    } else if (table === "gov_exams") {
      rows = [{ id: "55555555-5555-4000-8000-000000000001", slug: "exam-1", title: "Exam (Tier-1), SSC", status: "published", organization: null, category: null, state: null, stages: [], important_dates: [], translations: [] }];
    } else if (table === "news_articles") {
      rows = [{ id: "66666666-6666-4000-8000-000000000001", slug: "news-1", title: "Portal (2026), Update", summary: "Summary", source_name: "PIB", category_slug: "india", importance: "high", published_at: "2026-12-01T00:00:00Z", translations: [] }];
    } else if (table === "career_resources") {
      rows = [{ id: "77777777-7777-4000-8000-000000000001", slug: "res-1", title: "Guide (Tier-1), Notes", excerpt: "Notes", category_slug: "preparation-strategy", tags: [], reading_time_minutes: 5, status: "published", author_name: "Desk", author_role: "Analyst", featured_image: null, view_count: 0, published_at: "2026-12-01T00:00:00Z", category: null }];
    }

    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Range", rows.length ? `0-${rows.length - 1}/${rows.length}` : "*/0");
    res.writeHead(200);
    res.end(JSON.stringify(rows));
  });

  await new Promise<void>((resolve) => srv.listen(0, "127.0.0.1", resolve));
  const address = srv.address();
  assert.ok(address && typeof address === "object");
  process.env.NEXT_PUBLIC_SUPABASE_URL = `http://127.0.0.1:${address.port}`;
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";

  try {
    const { searchJobs, searchExams, searchBulletins } = await import("../src/modules/search/service");
    const { getNewsArticles } = await import("../src/modules/news/repositories/article-repository");
    const { getPublicResources } = await import("../src/modules/resources/service");
    const { getPublicOrganizations } = await import("../src/modules/directory/service");

    // Defect 1 check: qualificationSlug maps to min_qualification_id, never qualification_id
    capturedRequests.length = 0;
    await searchJobs({ qualificationSlug: "graduate", search: "SSC (Tier-1), 2026" });
    const jobReq = capturedRequests.find((r) => r.table === "gov_jobs");
    assert.ok(jobReq, "Expected gov_jobs request");
    assert.equal(jobReq.searchParams.get("min_qualification_id"), `eq.${qualUuid}`);
    assert.equal(jobReq.searchParams.get("qualification_id"), null);
    assertValidPostgrestOrExpression(jobReq.searchParams.get("or") || "");

    // Defect 3 checks across exams, bulletins, news, resources, directory (English + Devanagari + punctuation)
    capturedRequests.length = 0;
    await searchExams({ search: "Exam (Tier-1), बिहार" });
    const examReq = capturedRequests.find((r) => r.table === "gov_exams");
    assert.ok(examReq);
    assertValidPostgrestOrExpression(examReq.searchParams.get("or") || "");

    capturedRequests.length = 0;
    await searchBulletins({ search: "Gazette (2026), भर्ती" });
    const bulReq = capturedRequests.find((r) => r.table === "public_bulletins");
    assert.ok(bulReq);
    assertValidPostgrestOrExpression(bulReq.searchParams.get("or") || "");

    capturedRequests.length = 0;
    await getNewsArticles({ search: "Education (NEP), 2026" });
    const newsReq = capturedRequests.find((r) => r.table === "news_articles");
    assert.ok(newsReq);
    assertValidPostgrestOrExpression(newsReq.searchParams.get("or") || "");

    capturedRequests.length = 0;
    await getPublicResources({ search: "Pay Matrix (Level-7), 50%" });
    const resReq = capturedRequests.find((r) => r.table === "career_resources");
    assert.ok(resReq);
    assertValidPostgrestOrExpression(resReq.searchParams.get("or") || "");

    capturedRequests.length = 0;
    await getPublicOrganizations({ search: "Commission (Bihar), PSC" });
    const orgReq = capturedRequests.find((r) => r.table === "organizations");
    assert.ok(orgReq);
    assertValidPostgrestOrExpression(orgReq.searchParams.get("or") || "");

    console.log("ALL_STAGING_DEFECT_REGRESSION_TESTS_PASSED");
  } finally {
    srv.close();
  }
}

runTests().catch((err) => {
  console.error("REGRESSION_TEST_FAILED:", err);
  process.exit(1);
});
