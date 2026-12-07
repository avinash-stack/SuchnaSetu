"use client";

import * as React from "react";
import Link from "next/link";
import { SearchParamsWatcher } from "@/components/shared/search-params-watcher";
import { JobListTable } from "@/modules/jobs/components/job-list-table";
import { ExamListTable } from "@/modules/exams/components/exam-list-table";
import { BulletinCard } from "@/modules/bulletins/components/bulletin-card";
import { Button } from "@/components/ui/button";
import { Search, X, Briefcase, Calendar, Newspaper } from "lucide-react";

interface SearchResultPayload {
  totalCount: number;
  counts: {
    jobs: number;
    exams: number;
    bulletins: number;
  };
  jobs: any[];
  exams: any[];
  bulletins: any[];
}

interface HomeSearchWrapperProps {
  children: React.ReactNode;
}

/**
 * Separates interactive homepage search filtering (?search= / ?q= / ?type=) from
 * the canonical ISR homepage sections. Zero network overhead on canonical "/" visits.
 */
export function HomeSearchWrapper({ children }: HomeSearchWrapperProps) {
  const [queryString, setQueryString] = React.useState("");
  const [searchResult, setSearchResult] = React.useState<SearchResultPayload | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);

  const params = React.useMemo(() => {
    const sp = new URLSearchParams(queryString);
    const rawQuery = (sp.get("search") || sp.get("q") || sp.get("query") || "").trim();
    const rawType = (sp.get("type") || "all").toLowerCase();
    const currentType = (["all", "jobs", "exams", "news"].includes(rawType) ? rawType : "all") as
      | "all"
      | "jobs"
      | "exams"
      | "news";
    return { rawQuery, currentType };
  }, [queryString]);

  const { rawQuery, currentType } = params;

  React.useEffect(() => {
    if (!rawQuery) {
      setSearchResult(null);
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    setIsLoading(true);
    fetch(`/api/search?q=${encodeURIComponent(rawQuery)}&limit=12`, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (data?.success) {
          setSearchResult({
            totalCount: data.totalCount || 0,
            counts: data.counts || { jobs: 0, exams: 0, bulletins: 0 },
            jobs: data.jobs || [],
            exams: data.exams || [],
            bulletins: data.bulletins || [],
          });
        }
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          console.error("[HomeSearchWrapper] Search fetch failed:", err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [rawQuery]);

  const buildTypeUrl = (type: string) => {
    const q = new URLSearchParams();
    if (rawQuery) q.set("search", rawQuery);
    if (type !== "all") q.set("type", type);
    const qs = q.toString();
    return qs ? `/?${qs}` : "/";
  };

  return (
    <>
      <SearchParamsWatcher onChange={setQueryString} />

      {!rawQuery ? (
        children
      ) : (
        <section className={`mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6 transition-opacity ${isLoading ? "opacity-60" : "opacity-100"}`}>
          {/* Active Search Summary Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xs border-l-4 border-[#FE8D01] bg-white p-4 border border-slate-200 shadow-xs">
            <div>
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-[#013089]" />
                <h2 className="text-lg font-bold text-slate-900 font-heading">
                  Search Results for &ldquo;{rawQuery}&rdquo;
                </h2>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                {isLoading && !searchResult ? (
                  "Searching verified Government Jobs, Examinations, and Public News..."
                ) : (
                  <>
                    Found <span className="font-bold text-slate-900">{searchResult?.totalCount ?? 0}</span> verified notices across Government Jobs, Examinations, and Public News.
                  </>
                )}
              </p>
            </div>

            <Link href="/">
              <Button variant="outline" size="sm" className="gap-1 text-xs font-semibold">
                <X className="h-3.5 w-3.5" />
                <span>Clear Search</span>
              </Button>
            </Link>
          </div>

          {searchResult && (
            <>
              {/* Section Navigation Tabs */}
              <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
                <Link
                  href={buildTypeUrl("all")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xs transition-colors ${
                    currentType === "all"
                      ? "bg-[#013089] text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200"
                  }`}
                >
                  <span>All Results</span>
                  <span className={`px-1.5 py-0.2 rounded-xs text-[10px] ${currentType === "all" ? "bg-white/20 text-white" : "bg-slate-200 text-slate-800"}`}>
                    {searchResult.totalCount}
                  </span>
                </Link>

                <Link
                  href={buildTypeUrl("jobs")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xs transition-colors ${
                    currentType === "jobs"
                      ? "bg-[#013089] text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200"
                  }`}
                >
                  <Briefcase className="h-3.5 w-3.5" />
                  <span>Govt Jobs</span>
                  <span className={`px-1.5 py-0.2 rounded-xs text-[10px] ${currentType === "jobs" ? "bg-white/20 text-white" : "bg-slate-200 text-slate-800"}`}>
                    {searchResult.counts.jobs}
                  </span>
                </Link>

                <Link
                  href={buildTypeUrl("exams")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xs transition-colors ${
                    currentType === "exams"
                      ? "bg-[#013089] text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200"
                  }`}
                >
                  <Calendar className="h-3.5 w-3.5" />
                  <span>Examinations</span>
                  <span className={`px-1.5 py-0.2 rounded-xs text-[10px] ${currentType === "exams" ? "bg-white/20 text-white" : "bg-slate-200 text-slate-800"}`}>
                    {searchResult.counts.exams}
                  </span>
                </Link>

                <Link
                  href={buildTypeUrl("news")}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-xs transition-colors ${
                    currentType === "news"
                      ? "bg-[#013089] text-white"
                      : "bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200"
                  }`}
                >
                  <Newspaper className="h-3.5 w-3.5" />
                  <span>Employment News</span>
                  <span className={`px-1.5 py-0.2 rounded-xs text-[10px] ${currentType === "news" ? "bg-white/20 text-white" : "bg-slate-200 text-slate-800"}`}>
                    {searchResult.counts.bulletins}
                  </span>
                </Link>
              </div>

              {/* Zero Results State */}
              {searchResult.totalCount === 0 && (
                <div className="rounded-xs border border-slate-200 bg-white p-10 text-center space-y-3">
                  <Search className="h-10 w-10 text-slate-400 mx-auto" />
                  <h3 className="text-base font-bold text-slate-900 font-heading">
                    No matching notices found for &ldquo;{rawQuery}&rdquo;
                  </h3>
                  <p className="text-xs text-slate-500 max-w-md mx-auto">
                    Try searching by commission name (<span className="font-semibold text-slate-700">UPSC, SSC, BSSC, RRB, Patna High Court</span>), post type (<span className="font-semibold text-slate-700">Assistant, Constable, Teacher, Engineer</span>), or state (<span className="font-semibold text-slate-700">Bihar, UP, Rajasthan</span>).
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 pt-2">
                    <Link href="/?search=Bihar+Govt+Job">
                      <Button variant="outline" size="sm" className="text-xs">Bihar Govt Jobs</Button>
                    </Link>
                    <Link href="/?search=UPSC">
                      <Button variant="outline" size="sm" className="text-xs">UPSC Notices</Button>
                    </Link>
                    <Link href="/?search=Banking">
                      <Button variant="outline" size="sm" className="text-xs">Banking Jobs</Button>
                    </Link>
                    <Link href="/?search=Patna+High+Court">
                      <Button variant="outline" size="sm" className="text-xs">Patna High Court</Button>
                    </Link>
                  </div>
                </div>
              )}

              {/* Results: Jobs (List View) */}
              {(currentType === "all" || currentType === "jobs") && searchResult.jobs.length > 0 && (
                <div className="space-y-3">
                  <div className="section-saffron-bar flex items-center justify-between">
                    <h3 className="text-base font-bold text-slate-900 font-heading">
                      Government Jobs &amp; Vacancies ({searchResult.counts.jobs})
                    </h3>
                    <Link href={`/jobs?search=${encodeURIComponent(rawQuery)}`} className="text-xs font-bold text-[#013089] hover:underline">
                      View all in Jobs section &rarr;
                    </Link>
                  </div>

                  <JobListTable jobs={searchResult.jobs} />
                </div>
              )}

              {/* Results: Exams (List View) */}
              {(currentType === "all" || currentType === "exams") && searchResult.exams.length > 0 && (
                <div className="space-y-3 pt-4 border-t border-slate-200">
                  <div className="section-saffron-bar flex items-center justify-between">
                    <h3 className="text-base font-bold text-slate-900 font-heading">
                      Examinations &amp; Schedules ({searchResult.counts.exams})
                    </h3>
                    <Link href={`/exams?search=${encodeURIComponent(rawQuery)}`} className="text-xs font-bold text-[#013089] hover:underline">
                      View all in Exams section &rarr;
                    </Link>
                  </div>

                  <ExamListTable exams={searchResult.exams} />
                </div>
              )}

              {/* Results: News */}
              {(currentType === "all" || currentType === "news") && searchResult.bulletins.length > 0 && (
                <div className="space-y-3 pt-4 border-t border-slate-200">
                  <div className="section-saffron-bar flex items-center justify-between">
                    <h3 className="text-base font-bold text-slate-900 font-heading">
                      Employment News &amp; Advisories ({searchResult.counts.bulletins})
                    </h3>
                    <Link href={`/news?search=${encodeURIComponent(rawQuery)}`} className="text-xs font-bold text-[#013089] hover:underline">
                      View all in News desk &rarr;
                    </Link>
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {searchResult.bulletins.map((bulletin) => (
                      <BulletinCard key={bulletin.id} bulletin={bulletin} />
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </>
  );
}
