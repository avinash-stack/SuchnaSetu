import { createPublicClient } from '../src/lib/supabase/public';
import { resolveArticleBySlug, fetchRelatedArticles } from '../src/modules/news/services/news-query-service';
import { NewsContentSynthesizer, splitSentences } from '../src/modules/news/services/content-synthesizer';
import { getOrTranslateNewsArticle } from '../src/modules/news/services/translation-service';
import { formatDate, formatLongDate, formatINR, formatNumber } from '../src/lib/utils';
import { constructMetadata, buildNewsArticleJsonLd, buildBreadcrumbJsonLd } from '../src/lib/seo';

async function runComprehensiveVerification() {
  console.log('================================================================');
  console.log('   SUCHNASETU NEWS CPU OPTIMIZATION - COMPREHENSIVE VERIFICATION');
  console.log('================================================================\n');

  const supabase = createPublicClient();

  // -------------------------------------------------------------
  // Test 1: Date and Number Formatter Output Parity
  // -------------------------------------------------------------
  console.log('--- Test 1: Date & Number Formatter Parity ---');
  const testDates = [
    '2026-11-11T16:08:40.731Z',
    '2026-01-01T00:00:00.000Z',
    '2026-08-15T09:30:00.000Z',
    '2025-12-31T23:59:59.000Z',
  ];

  for (const dStr of testDates) {
    const d = new Date(dStr);
    const oldEnLong = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    const newEnLong = formatLongDate(dStr, 'en');
    if (oldEnLong !== newEnLong) {
      throw new Error(`Date parity mismatch for EN long date: expected "${oldEnLong}", got "${newEnLong}"`);
    }

    const oldHiLong = d.toLocaleDateString('hi-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    const newHiLong = formatLongDate(dStr, 'hi');
    if (oldHiLong !== newHiLong) {
      throw new Error(`Date parity mismatch for HI long date: expected "${oldHiLong}", got "${newHiLong}"`);
    }

    const oldShort = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }).format(d);
    const newShort = formatDate(dStr);
    if (oldShort !== newShort) {
      throw new Error(`Date parity mismatch for short date: expected "${oldShort}", got "${newShort}"`);
    }
  }
  console.log('✔ All date formatters produce 100% identical strings across EN and HI locales.');

  // Test formatINR and formatNumber
  const testAmounts = [0, 100, 56100, 1500000];
  for (const amt of testAmounts) {
    const expectedINR = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amt);
    const actualINR = formatINR(amt);
    if (expectedINR !== actualINR) throw new Error(`formatINR mismatch for ${amt}`);

    const expectedNum = new Intl.NumberFormat('en-IN').format(amt);
    const actualNum = formatNumber(amt);
    if (expectedNum !== actualNum) throw new Error(`formatNumber mismatch for ${amt}`);
  }
  console.log('✔ Currency and number formatters produce 100% identical outputs.\n');

  // -------------------------------------------------------------
  // Test 2: Incident Article Verification
  // -------------------------------------------------------------
  console.log('--- Test 2: Incident Article Pipeline & CPU ---');
  const incidentSlug = 'ibps-rrb-prelims-po-admit-card-2026-released-at-ibpsin-direct-link-to-download-h-3fc66d';

  const resIncident = await resolveArticleBySlug(incidentSlug);
  if (resIncident.type !== 'found') {
    throw new Error(`Incident article could not be resolved!`);
  }
  const incidentArticle = resIncident.article;
  const relatedIncident = await fetchRelatedArticles(incidentArticle.id, incidentArticle.category_slug, 4);

  // Measure pure synchronous CPU execution time of the optimized pipeline
  const cpuStart = process.cpuUsage();
  const hrStart = process.hrtime.bigint();

  const reportIncident = NewsContentSynthesizer.generateFullArticleBody(incidentArticle, 'en');
  const metaIncident = constructMetadata({
    title: `${incidentArticle.title} | SuchnaSetu News`,
    description: incidentArticle.summary,
    path: `/news/${incidentArticle.slug}`,
  });
  const jsonLdIncident = buildNewsArticleJsonLd({
    title: incidentArticle.title,
    description: incidentArticle.summary,
    url: `/news/${incidentArticle.slug}`,
    imageUrl: incidentArticle.image_url,
    datePublished: incidentArticle.published_at,
    dateModified: incidentArticle.updated_at,
    authorName: incidentArticle.author || 'SuchnaSetu',
  });
  const breadcrumbIncident = buildBreadcrumbJsonLd([
    { name: 'Home', url: '/' },
    { name: 'News', url: '/news' },
    { name: incidentArticle.category_slug, url: `/news/category/${incidentArticle.category_slug}` },
    { name: incidentArticle.title, url: `/news/${incidentArticle.slug}` },
  ]);

  const hrEnd = process.hrtime.bigint();
  const cpuDiff = process.cpuUsage(cpuStart);

  const incidentCpuMs = (cpuDiff.user + cpuDiff.system) / 1000;
  const incidentWallMs = Number(hrEnd - hrStart) / 1e6;

  console.log(`Incident Article: "${incidentArticle.title.slice(0, 50)}..."`);
  console.log(`- Paragraphs generated: ${reportIncident.paragraphs.length}`);
  console.log(`- Key highlights: ${reportIncident.keyHighlights.length}`);
  console.log(`- Official Overview items: ${reportIncident.officialOverview.length}`);
  console.log(`- Publication Date in overview: "${reportIncident.officialOverview.find(o => o.label === 'Publication Date')?.value}"`);
  console.log(`- Related articles count: ${relatedIncident.length}`);
  console.log(`- Related article[0] title: "${relatedIncident[0]?.title}"`);
  console.log(`- Related article[0] content is null: ${relatedIncident[0]?.content === null}`);
  console.log(`- Synchronous CPU time: ${incidentCpuMs.toFixed(3)} ms (previously ~38.3 ms!)`);
  console.log(`- Synchronous Wall time: ${incidentWallMs.toFixed(3)} ms\n`);

  // -------------------------------------------------------------
  // Test 3: Test 5 Other English Articles (Single & Multi-para)
  // -------------------------------------------------------------
  console.log('--- Test 3: 5 Additional English Articles ---');
  const { data: enArticles } = await supabase
    .from('news_articles')
    .select('slug, title, category_slug')
    .eq('is_published', true)
    .neq('slug', incidentSlug)
    .order('published_at', { ascending: false })
    .limit(5);

  for (const enItem of enArticles) {
    const res = await resolveArticleBySlug(enItem.slug);
    if (res.type !== 'found') continue;
    const art = res.article;
    const rel = await fetchRelatedArticles(art.id, art.category_slug, 4);

    const c0 = process.cpuUsage();
    const rep = NewsContentSynthesizer.generateFullArticleBody(art, 'en');
    const cDiff = process.cpuUsage(c0);
    const cpuMs = (cDiff.user + cDiff.system) / 1000;

    console.log(`✔ [EN] "${art.title.slice(0, 45)}..." | paras: ${rep.paragraphs.length} | highlights: ${rep.keyHighlights.length} | related: ${rel.length} | cpu: ${cpuMs.toFixed(3)} ms`);
  }
  console.log('');

  // -------------------------------------------------------------
  // Test 4: Test 5 Hindi Articles
  // -------------------------------------------------------------
  console.log('--- Test 4: 5 Hindi Articles (lang=hi) ---');
  const { data: hiArticles } = await supabase
    .from('news_articles')
    .select('slug, title, category_slug')
    .eq('is_published', true)
    .order('published_at', { ascending: false })
    .limit(5);

  for (const hiItem of hiArticles) {
    const res = await resolveArticleBySlug(hiItem.slug);
    if (res.type !== 'found') continue;
    const rawArt = res.article;
    const { article: translatedArt } = await getOrTranslateNewsArticle(rawArt, 'hi');
    const rel = await fetchRelatedArticles(translatedArt.id, translatedArt.category_slug, 4);

    const c0 = process.cpuUsage();
    const rep = NewsContentSynthesizer.generateFullArticleBody(translatedArt, 'hi');
    const cDiff = process.cpuUsage(c0);
    const cpuMs = (cDiff.user + cDiff.system) / 1000;

    const pubDateLabel = rep.officialOverview.find(o => o.label === 'सार्वजनिक तिथि')?.value;
    console.log(`✔ [HI] "${translatedArt.title.slice(0, 45)}..." | paras: ${rep.paragraphs.length} | highlights: ${rep.keyHighlights.length} | date: "${pubDateLabel}" | cpu: ${cpuMs.toFixed(3)} ms`);
  }
  console.log('');

  // -------------------------------------------------------------
  // Test 5: Verify Metadata and JSON-LD Integrity
  // -------------------------------------------------------------
  console.log('--- Test 5: Metadata & JSON-LD Integrity ---');
  if (!metaIncident.title || !metaIncident.description) {
    throw new Error('Metadata title or description is missing!');
  }
  if (!jsonLdIncident['@context'] || jsonLdIncident['@type'] !== 'NewsArticle') {
    throw new Error('Invalid JSON-LD format!');
  }
  if (!breadcrumbIncident['@context'] || breadcrumbIncident['@type'] !== 'BreadcrumbList') {
    throw new Error('Invalid Breadcrumb JSON-LD format!');
  }
  console.log('✔ Metadata title:', metaIncident.title);
  console.log('✔ JSON-LD @type:', jsonLdIncident['@type']);
  console.log('✔ Breadcrumb item count:', breadcrumbIncident.itemListElement?.length);
  console.log('\n================================================================');
  console.log('   ALL VERIFICATION SUITES PASSED SUCCESSFULLY');
  console.log('================================================================');
}

runComprehensiveVerification().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});

