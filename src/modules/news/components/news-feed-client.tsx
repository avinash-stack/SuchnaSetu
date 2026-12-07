"use client";

import * as React from "react";
import Link from "next/link";
import { NewsArticle } from "@/modules/news/types/article";
import { NewsCategory } from "@/modules/news/types/category";
import { useLanguage } from "@/lib/i18n/context";
import { SearchParamsWatcher } from "@/components/shared/search-params-watcher";
import { NewsHeader } from "@/modules/news/components/news-header";
import { NewsListViewItem } from "@/modules/news/components/news-list-view-item";
import { NewsPagination } from "@/modules/news/components/news-pagination";
import { EmptyState } from "@/components/shared/empty-state";
import { Newspaper, Sparkles, MapPin } from "lucide-react";

type NewsFeedClientProps =
  | {
      variant: "portal";
      initialTopStories: NewsArticle[];
      initialArticles: NewsArticle[];
      initialTotal: number;
      initialTotalPages: number;
      categories: NewsCategory[];
    }
  | {
      variant: "category";
      category: NewsCategory;
      initialArticles: NewsArticle[];
      initialTotal: number;
      initialTotalPages: number;
    }
  | {
      variant: "state";
      stateCode: string;
      stateName: string;
      stateNameHi: string;
      pathname: string;
      initialArticles: NewsArticle[];
      initialTotal: number;
      initialTotalPages: number;
    };

export function extractNewsQueryParams(queryString: string) {
  const sp = new URLSearchParams(queryString);
  return {
    page: sp.get("page") || undefined,
    limit: sp.get("limit") || undefined,
    lang: sp.get("lang") || undefined,
    category: sp.get("category") || undefined,
    state: sp.get("state") || undefined,
    q: sp.get("q") || sp.get("search") || undefined,
  };
}

export function NewsFeedClient(props: NewsFeedClientProps) {
  const { language } = useLanguage();
  const [queryString, setQueryString] = React.useState("");
  const [state, setState] = React.useState({
    articles: props.initialArticles,
    total: props.initialTotal,
    totalPages: props.initialTotalPages,
  });
  const [isLoading, setIsLoading] = React.useState(false);

  const sParams = React.useMemo(() => extractNewsQueryParams(queryString), [queryString]);

  const lang: "en" | "hi" = sParams.lang === "hi" || language === "hi" ? "hi" : "en";
  const isHindi = lang === "hi";
  const currentPage = Math.max(1, parseInt(sParams.page || "1", 10) || 1);
  const rawLimit = parseInt(sParams.limit || "20", 10);
  const limit = [20, 50, 100].includes(rawLimit) ? rawLimit : 20;

  const isDefaultDataQuery =
    currentPage === 1 &&
    limit === 20 &&
    (props.variant !== "portal" || (!sParams.category && !sParams.state && !sParams.q));

  React.useEffect(() => {
    if (isDefaultDataQuery) {
      setState({
        articles: props.initialArticles,
        total: props.initialTotal,
        totalPages: props.initialTotalPages,
      });
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    const apiParams = new URLSearchParams();
    apiParams.set("type", "news");
    apiParams.set("page", String(currentPage));
    apiParams.set("limit", String(limit));
    apiParams.set("lang", lang);

    if (props.variant === "portal") {
      if (sParams.category) apiParams.set("category", sParams.category);
      if (sParams.state) apiParams.set("state", sParams.state);
      if (sParams.q) apiParams.set("q", sParams.q);
    } else if (props.variant === "category") {
      apiParams.set("category", props.category.slug);
    } else if (props.variant === "state") {
      apiParams.set("state", props.stateCode);
    }

    setIsLoading(true);
    fetch(`/api/public/listings?${apiParams.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (data?.success) {
          setState({
            articles: data.articles || [],
            total: data.total || 0,
            totalPages: data.totalPages || 0,
          });
        }
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          console.error("[NewsFeedClient] Fetch failed:", err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    isDefaultDataQuery,
    props.initialArticles,
    props.initialTotal,
    props.initialTotalPages,
    props.variant,
    props.variant === "category" ? props.category.slug : "",
    props.variant === "state" ? props.stateCode : "",
    currentPage,
    limit,
    lang,
    sParams.category,
    sParams.state,
    sParams.q,
  ]);

  const pathname =
    props.variant === "portal"
      ? "/news"
      : props.variant === "category"
      ? `/news/category/${props.category.slug}`
      : props.pathname;

  return (
    <div className="min-h-screen bg-slate-50/50 pb-16 font-sans">
      <SearchParamsWatcher onChange={setQueryString} />

      {/* Dedicated News Header & Navigation */}
      <NewsHeader />

      {/* Main Content Container */}
      <main className={`mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-6 space-y-6 transition-opacity ${isLoading ? "opacity-60" : "opacity-100"}`}>
        {props.variant === "portal" && (
          <>
            {/* Top Control Bar: Stream Title */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/90 pb-4">
              <div className="flex items-center gap-2">
                <Newspaper className="h-5 w-5 text-[#013089]" />
                <div>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-heading">
                    {isHindi ? "ताज़ा सार्वजनिक समाचार एवं रिपोर्टिंग" : "Public Affairs & National Reporting"}
                  </h1>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isHindi
                      ? "सत्यापित राष्ट्रीय स्रोत, आयोग एवं सार्वजनिक सूचनाएं"
                      : "Verified reporting from government agencies & national news desks"}
                  </p>
                </div>
              </div>
            </div>

            {/* Top Stories Highlights Strip (Only on Page 1) */}
            {currentPage === 1 && !sParams.category && !sParams.state && !sParams.q && props.initialTopStories.length > 0 && (
              <div className="rounded-2xl border border-blue-200/80 bg-gradient-to-r from-blue-50/70 to-indigo-50/40 p-4 sm:p-5 space-y-3 shadow-2xs">
                <div className="flex items-center gap-1.5 font-bold text-xs uppercase tracking-wider text-[#013089]">
                  <Sparkles className="h-4 w-4 text-[#FE8D01]" />
                  <span>{isHindi ? "शीर्ष राष्ट्रीय सुर्खियां" : "Top Public Headlines"}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {props.initialTopStories.map((story) => (
                    <Link
                      key={story.id}
                      href={`/news/${story.slug}${isHindi ? "?lang=hi" : ""}`}
                      className="p-3 rounded-xl bg-white border border-slate-200 hover:border-blue-300 hover:shadow-2xs transition-all flex flex-col justify-between gap-1.5 group"
                    >
                      <span className="text-xs font-bold text-slate-900 group-hover:text-[#013089] transition-colors line-clamp-2">
                        {story.title}
                      </span>
                      <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span className="font-semibold text-slate-600">{story.source_name}</span>
                        <span className="font-mono">{story.category_slug}</span>
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </>
        )}

        {props.variant === "category" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <span className="text-xs font-bold uppercase tracking-wider text-[#013089]">
                {isHindi ? "समाचार श्रेणी" : "News Desk"}
              </span>
            </div>

            <div className="flex items-baseline justify-between flex-wrap gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-heading">
                {isHindi ? (props.category.name_hi || props.category.name) : props.category.name}{" "}
                <span className="text-slate-400 font-normal text-lg">
                  ({isHindi ? props.category.name : props.category.name_hi})
                </span>
              </h1>
              <span className="text-xs text-slate-500 font-mono font-medium">
                {state.total} {isHindi ? "लेख उपलब्ध" : "Articles Indexed"}
              </span>
            </div>
            {props.category.description && (
              <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">{props.category.description}</p>
            )}
          </div>
        )}

        {props.variant === "state" && (
          <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xs space-y-3">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#013089]">
                <MapPin className="h-4 w-4 text-[#FE8D01]" />
                <span>{isHindi ? "राज्य एवं प्रादेशिक डेस्क" : "State & Regional News Desk"}</span>
              </div>
            </div>

            <div className="flex items-baseline justify-between flex-wrap gap-2">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-heading">
                {isHindi ? props.stateNameHi : props.stateName}{" "}
                <span className="text-slate-400 font-normal text-lg">
                  ({isHindi ? props.stateName : props.stateNameHi})
                </span>
              </h1>
              <span className="text-xs text-slate-500 font-mono font-medium">
                {state.total} {isHindi ? "लेख उपलब्ध" : "Articles Indexed"}
              </span>
            </div>
            <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
              {isHindi
                ? `${props.stateNameHi} के लिए सत्यापित प्रशासनिक निर्णय, सरकारी योजनाएं एवं प्रादेशिक समाचार रिपोर्टिंग।`
                : `Verified public communiques, state cabinet policies, administrative decisions, and regional reporting for ${props.stateName}.`}
            </p>
          </div>
        )}

        {/* Primary News Listing (High Density Compact List View) */}
        <section className="space-y-3" aria-label="News Articles Feed">
          {state.articles.length > 0 ? (
            <div className="space-y-3">
              {state.articles.map((article) => (
                <NewsListViewItem
                  key={article.id}
                  article={article}
                  lang={lang}
                />
              ))}
            </div>
          ) : props.variant === "portal" ? (
            <EmptyState
              title={isHindi ? "कोई समाचार नहीं मिला" : "No news articles found"}
              description={
                isHindi
                  ? "फ़ीड अद्यतित की जा रही है। कृपया कुछ समय पश्चात पुनः प्रयास करें।"
                  : "News sync is refreshing feeds. Please check back in a few minutes."
              }
            />
          ) : props.variant === "category" ? (
            <EmptyState
              title={isHindi ? `${props.category.name_hi || props.category.name} में अभी कोई लेख नहीं है` : `No articles yet in ${props.category.name}`}
              description={
                isHindi
                  ? "जैसे ही नए लेख सत्यापित स्रोतों द्वारा प्रकाशित होंगे, वे यहाँ प्रदर्शित होंगे।"
                  : "New stories will appear here as soon as they are published by our verified sources."
              }
            />
          ) : (
            <EmptyState
              title={isHindi ? `${props.stateNameHi} के लिए कोई लेख नहीं मिला` : `No articles found for ${props.stateName}`}
              description={
                isHindi
                  ? "प्रादेशिक रिपोर्टिंग अपडेट की जा रही है। इस बीच सभी राष्ट्रीय समाचार देखें।"
                  : "Regional reporting is updating. Browse all national news in the meantime."
              }
            />
          )}
        </section>

        {/* Pagination & Page-Size Selector */}
        {state.total > 0 && (
          <NewsPagination
            currentPage={currentPage}
            totalPages={state.totalPages}
            totalItems={state.total}
            currentLimit={limit}
            lang={lang}
            pathname={pathname}
            searchParams={sParams}
          />
        )}

        {/* Explore All Categories Grid (Portal only) */}
        {props.variant === "portal" && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-3 shadow-2xs mt-8">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
              <Sparkles className="h-4 w-4 text-[#FE8D01]" />
              <h3 className="font-bold text-sm text-slate-900 font-heading">
                {isHindi ? "सभी समाचार श्रेणियां देखें" : "Explore All News Desks"}
              </h3>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2">
              {props.categories.map((cat) => (
                <Link
                  key={cat.slug}
                  href={`/news/category/${cat.slug}${isHindi ? "?lang=hi" : ""}`}
                  className="p-2.5 rounded-xl border border-slate-100 bg-slate-50/60 hover:bg-blue-50/60 hover:border-blue-200 text-center transition-all group"
                >
                  <span className="block font-bold text-xs text-slate-800 group-hover:text-[#013089] transition-colors truncate">
                    {cat.name}
                  </span>
                  <span className="block text-[10.5px] text-slate-400 mt-0.5 truncate">
                    {cat.name_hi}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
