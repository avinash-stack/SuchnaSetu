"use client";

import * as React from "react";
import Link from "next/link";
import { GovJobDetailed } from "@/modules/jobs/types";
import { Category, Organization, Qualification, StateUT } from "@/modules/core/types";
import { SearchBar } from "@/components/shared/search-bar";
import { SearchParamsWatcher } from "@/components/shared/search-params-watcher";
import { JobsFilterSidebar } from "@/modules/jobs/components/jobs-filter-sidebar";
import { JobsListingContainer } from "@/modules/jobs/components/jobs-listing-container";
import { JobListTable } from "@/modules/jobs/components/job-list-table";
import { EmptyState } from "@/components/shared/empty-state";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Briefcase, ChevronLeft, ChevronRight, X } from "lucide-react";

interface JobsPageClientProps {
  initialJobs: GovJobDetailed[];
  initialTotal: number;
  initialTotalPages: number;
  taxonomies: {
    categories: Category[];
    organizations: Organization[];
    qualifications: Qualification[];
    states: StateUT[];
  };
}

function buildPageUrl(params: Record<string, string | undefined>, newPage: number) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v && k !== "page") q.set(k, v);
  });
  if (newPage > 1) q.set("page", String(newPage));
  const qs = q.toString();
  return qs ? `/jobs?${qs}` : "/jobs";
}

function buildClearSearchUrl(params: Record<string, string | undefined>) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v && k !== "search" && k !== "page") q.set(k, v);
  });
  const qs = q.toString();
  return qs ? `/jobs?${qs}` : "/jobs";
}

export function JobsPageClient({
  initialJobs,
  initialTotal,
  initialTotalPages,
  taxonomies,
}: JobsPageClientProps) {
  const [queryString, setQueryString] = React.useState("");
  const [state, setState] = React.useState({
    jobs: initialJobs,
    total: initialTotal,
    totalPages: initialTotalPages,
  });
  const [isLoading, setIsLoading] = React.useState(false);

  const params = React.useMemo(() => {
    const sp = new URLSearchParams(queryString);
    return {
      search: sp.get("search") || undefined,
      category: sp.get("category") || undefined,
      organization: sp.get("organization") || undefined,
      qualification: sp.get("qualification") || undefined,
      state: sp.get("state") || undefined,
      type: sp.get("type") || undefined,
      page: sp.get("page") || undefined,
      limit: sp.get("limit") || undefined,
    };
  }, [queryString]);

  const currentPage = parseInt(params.page || "1", 10) || 1;
  const parsedLimit = parseInt(params.limit || "20", 10);
  const currentLimit = [10, 20, 50, 100].includes(parsedLimit) ? parsedLimit : 20;

  const isDefaultView =
    !params.search &&
    !params.category &&
    !params.organization &&
    !params.qualification &&
    !params.state &&
    !params.type &&
    currentPage === 1 &&
    currentLimit === 20;

  React.useEffect(() => {
    if (isDefaultView) {
      setState({
        jobs: initialJobs,
        total: initialTotal,
        totalPages: initialTotalPages,
      });
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    const apiParams = new URLSearchParams();
    apiParams.set("type", "jobs");
    if (params.search) apiParams.set("search", params.search);
    if (params.category) apiParams.set("category", params.category);
    if (params.organization) apiParams.set("organization", params.organization);
    if (params.qualification) apiParams.set("qualification", params.qualification);
    if (params.state) apiParams.set("state", params.state);
    if (params.type) apiParams.set("employmentType", params.type);
    apiParams.set("page", String(currentPage));
    apiParams.set("limit", String(currentLimit));

    setIsLoading(true);
    fetch(`/api/public/listings?${apiParams.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (data?.success) {
          setState({
            jobs: data.jobs || [],
            total: data.total || 0,
            totalPages: data.totalPages || 0,
          });
        }
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          console.error("[JobsPageClient] Fetch failed:", err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [
    isDefaultView,
    initialJobs,
    initialTotal,
    initialTotalPages,
    params.search,
    params.category,
    params.organization,
    params.qualification,
    params.state,
    params.type,
    currentPage,
    currentLimit,
  ]);

  return (
    <div className="min-h-screen">
      <SearchParamsWatcher onChange={setQueryString} />

      {/* 1. Compact Sticky Top Header & Search Bar */}
      <div className="sticky top-[68px] sm:top-[76px] z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-2xs py-2.5 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 shrink-0">
            <Briefcase className="h-4 w-4 text-[#013089]" />
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 font-heading whitespace-nowrap">
              Government Jobs
            </h1>
            <Badge variant="navy" className="text-[10px] py-0.5 px-2">
              {state.total} Active
            </Badge>
          </div>

          <div className="w-full sm:max-w-lg flex items-center gap-2">
            <div className="flex-1">
              <React.Suspense fallback={<div className="h-9 w-full rounded-md border border-slate-200 bg-slate-50" />}>
                <SearchBar placeholder="Search job title, commission (UPSC, SSC, BSSC), or post..." />
              </React.Suspense>
            </div>
            {params.search && (
              <Link
                href={buildClearSearchUrl(params)}
                className="text-xs text-slate-500 hover:text-slate-900 flex items-center gap-1 bg-slate-100 border border-slate-200 px-2 py-1.5 rounded-md shrink-0"
                title="Clear search"
              >
                <X className="h-3.5 w-3.5" />
                <span className="hidden sm:inline text-[11px]">Clear</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* 2. Main Body: Sticky Filter Sidebar + Job Listings */}
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-4 items-start">
          {/* Sticky Filter Sidebar */}
          <aside className="w-full min-w-0 lg:sticky lg:top-36 lg:max-h-[calc(100vh-10rem)] lg:overflow-y-auto pr-1 pb-4">
            <React.Suspense fallback={<div className="h-96 rounded-xl border border-slate-200 bg-white animate-pulse" />}>
              <JobsFilterSidebar
                categories={taxonomies.categories}
                organizations={taxonomies.organizations}
                qualifications={taxonomies.qualifications}
                states={taxonomies.states}
              />
            </React.Suspense>
          </aside>

          {/* Job Notice Grid / List */}
          <div className={`w-full min-w-0 lg:col-span-3 space-y-6 transition-opacity ${isLoading ? "opacity-60" : "opacity-100"}`}>
            {state.jobs.length > 0 ? (
              <>
                <React.Suspense fallback={<JobListTable jobs={state.jobs} />}>
                  <JobsListingContainer
                    jobs={state.jobs}
                    total={state.total}
                    currentLimit={currentLimit}
                  />
                </React.Suspense>

                {/* Pagination Controls */}
                {state.totalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-slate-200 pt-6">
                    <div className="text-xs text-slate-500">
                      Showing page <span className="font-semibold text-slate-800">{currentPage}</span> of{" "}
                      <span className="font-semibold text-slate-800">{state.totalPages}</span> ({currentLimit} per page)
                    </div>

                    <div className="flex items-center gap-2">
                      {currentPage > 1 && (
                        <Link href={buildPageUrl(params, currentPage - 1)}>
                          <Button variant="outline" size="sm" className="gap-1 text-xs">
                            <ChevronLeft className="h-4 w-4" />
                            <span>Previous</span>
                          </Button>
                        </Link>
                      )}

                      {currentPage < state.totalPages && (
                        <Link href={buildPageUrl(params, currentPage + 1)}>
                          <Button variant="outline" size="sm" className="gap-1 text-xs">
                            <span>Next</span>
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                        </Link>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-4">
                <EmptyState
                  icon={Briefcase}
                  title={params.search ? `No notifications found for "${params.search}"` : "No Openings Match Your Filters"}
                  description="Try adjusting your filters or search query to discover verified recruitment notices."
                />
                {(params.category || params.organization || params.qualification || params.state || params.type || params.search) && (
                  <div className="text-center">
                    <Link href="/jobs">
                      <Button variant="brand" size="sm">
                        Reset All Filters
                      </Button>
                    </Link>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
