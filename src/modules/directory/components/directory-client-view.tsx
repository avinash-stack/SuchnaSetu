"use client";

import * as React from "react";
import Link from "next/link";
import { DirectoryOrganizationItem } from "@/modules/directory/service";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SearchBar } from "@/components/shared/search-bar";
import { SearchParamsWatcher } from "@/components/shared/search-params-watcher";
import {
  Building2,
  Globe,
  ExternalLink,
  MapPin,
  Briefcase,
  Calendar,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";

interface DirectoryClientViewProps {
  initialOrgs: DirectoryOrganizationItem[];
  initialTotal: number;
  initialTotalPages: number;
}

const JURISDICTIONS = [
  { key: "all", label: "All Authorities" },
  { key: "central", label: "Central & National" },
  { key: "state", label: "State PSCs & Boards" },
  { key: "judiciary", label: "High Courts & Judiciary" },
  { key: "psu", label: "Public Sector & PSUs" },
  { key: "autonomous", label: "Autonomous & Testing" },
];

const DEFAULT_LIMIT = 24;
const ALLOWED_LIMITS = [12, 24, 50];

function buildDirectoryUrl(
  params: {
    search?: string;
    jurisdiction?: string;
    state?: string;
    page?: number;
    limit?: number;
  },
  overrides: Partial<{
    search?: string;
    jurisdiction?: string;
    state?: string;
    page?: number;
    limit?: number;
  }> = {}
) {
  const merged = { ...params, ...overrides };
  const q = new URLSearchParams();
  if (merged.jurisdiction && merged.jurisdiction !== "all") {
    q.set("jurisdiction", merged.jurisdiction);
  }
  if (merged.search) q.set("search", merged.search);
  if (merged.state) q.set("state", merged.state);
  if (merged.page && merged.page > 1) q.set("page", String(merged.page));
  if (merged.limit && merged.limit !== DEFAULT_LIMIT) {
    q.set("limit", String(merged.limit));
  }
  const qs = q.toString();
  return qs ? `/directory?${qs}` : "/directory";
}

export function DirectoryClientView({
  initialOrgs,
  initialTotal,
  initialTotalPages,
}: DirectoryClientViewProps) {
  const [queryString, setQueryString] = React.useState("");
  const [state, setState] = React.useState({
    organizations: initialOrgs,
    total: initialTotal,
    totalPages: initialTotalPages,
  });
  const [isLoading, setIsLoading] = React.useState(false);

  const params = React.useMemo(() => {
    const sp = new URLSearchParams(queryString);
    const parsedPage = parseInt(sp.get("page") || "1", 10);
    const parsedLimit = parseInt(sp.get("limit") || String(DEFAULT_LIMIT), 10);
    return {
      search: sp.get("search") || undefined,
      jurisdiction: (sp.get("jurisdiction") || "all").toLowerCase(),
      state: sp.get("state") || undefined,
      page: Number.isFinite(parsedPage) && parsedPage >= 1 ? parsedPage : 1,
      limit: ALLOWED_LIMITS.includes(parsedLimit) ? parsedLimit : DEFAULT_LIMIT,
    };
  }, [queryString]);

  const currentJurisdiction = params.jurisdiction;
  const isDefaultView =
    currentJurisdiction === "all" &&
    !params.search &&
    !params.state &&
    params.page === 1 &&
    params.limit === DEFAULT_LIMIT;

  React.useEffect(() => {
    if (isDefaultView) {
      setState({
        organizations: initialOrgs,
        total: initialTotal,
        totalPages: initialTotalPages,
      });
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    const apiParams = new URLSearchParams();
    apiParams.set("type", "directory");
    if (currentJurisdiction !== "all") apiParams.set("jurisdiction", currentJurisdiction);
    if (params.search) apiParams.set("search", params.search);
    if (params.state) apiParams.set("state", params.state);
    apiParams.set("page", String(params.page));
    apiParams.set("limit", String(params.limit));

    setIsLoading(true);
    fetch(`/api/public/listings?${apiParams.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (data?.success) {
          setState({
            organizations: data.organizations || [],
            total: data.total || 0,
            totalPages: data.totalPages || 0,
          });
        }
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          console.error("[DirectoryClientView] Fetch failed:", err);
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
    initialOrgs,
    initialTotal,
    initialTotalPages,
    currentJurisdiction,
    params.search,
    params.state,
    params.page,
    params.limit,
  ]);

  return (
    <div className="min-h-screen">
      <SearchParamsWatcher onChange={setQueryString} />

      {/* 1. Compact Sticky Top Header & Search Bar */}
      <div className="sticky top-[68px] sm:top-[76px] z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-2xs py-2.5 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 shrink-0">
            <Building2 className="h-4 w-4 text-[#013089]" />
            <h1 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 font-heading whitespace-nowrap">
              Recruiting Organizations
            </h1>
            <Badge variant="navy" className="text-[10px] py-0.5 px-2">
              {state.total} Authorities
            </Badge>
          </div>

          <div className="w-full sm:max-w-lg flex items-center gap-2">
            <div className="flex-1">
              <React.Suspense fallback={<div className="h-9 w-full rounded-md border border-slate-200 bg-slate-50" />}>
                <SearchBar placeholder="Search commission name, acronym (UPSC, BPSC), or state..." />
              </React.Suspense>
            </div>
            {params.search && (
              <Link
                href={buildDirectoryUrl(params, { search: undefined, page: 1 })}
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

      {/* 2. Main Content */}
      <div className={`mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6 transition-opacity ${isLoading ? "opacity-60" : "opacity-100"}`}>
        {/* Jurisdiction Filters */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          {JURISDICTIONS.map((jur) => {
            const isActive = currentJurisdiction === jur.key;
            return (
              <Link
                key={jur.key}
                href={buildDirectoryUrl(params, { jurisdiction: jur.key, page: 1 })}
                className={`whitespace-nowrap rounded-md px-3 py-1 text-xs font-bold transition-all ${
                  isActive
                    ? "bg-[#013089] text-white shadow-xs"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {jur.label}
              </Link>
            );
          })}
        </div>

        {/* Directory Grid */}
        {state.organizations.length > 0 ? (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {state.organizations.map((org) => (
                <div
                  key={org.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs hover:border-[#013089]/40 hover:shadow-sm transition-all flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      {org.acronym && (
                        <Badge variant="brand" className="text-[10px] font-bold py-0 px-2 bg-[#013089] text-white">
                          {org.acronym}
                        </Badge>
                      )}
                      <span className="text-[10px] text-slate-500 font-medium capitalize bg-slate-50 border border-slate-200 px-1.5 py-0.5 rounded">
                        {org.jurisdiction || "National"}
                      </span>
                    </div>

                    <h3 className="font-bold text-slate-900 text-sm leading-snug">
                      {org.name}
                    </h3>

                    {org.states_uts?.name && (
                      <div className="flex items-center gap-1 text-[11px] text-slate-500">
                        <MapPin className="h-3 w-3 text-slate-400" />
                        <span>{org.states_uts.name}</span>
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/jobs?organization=${org.slug}`}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#013089] hover:underline"
                      >
                        <Briefcase className="h-3 w-3" />
                        <span>Jobs</span>
                      </Link>
                      <span className="text-slate-300">•</span>
                      <Link
                        href={`/exams?organization=${org.slug}`}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-[#013089] hover:underline"
                      >
                        <Calendar className="h-3 w-3" />
                        <span>Exams</span>
                      </Link>
                    </div>

                    {org.website_url && (
                      <a
                        href={org.website_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900"
                      >
                        <Globe className="h-3 w-3" />
                        <span>Portal</span>
                        <ExternalLink className="h-2.5 w-2.5" />
                      </a>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination Controls */}
            {state.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 pt-6">
                <div className="text-xs text-slate-500">
                  Showing page <span className="font-semibold text-slate-800">{params.page}</span> of{" "}
                  <span className="font-semibold text-slate-800">{state.totalPages}</span> ({state.total} total authorities)
                </div>

                <div className="flex items-center gap-2">
                  {params.page > 1 && (
                    <Link href={buildDirectoryUrl(params, { page: params.page - 1 })}>
                      <Button variant="outline" size="sm" className="gap-1 text-xs">
                        <ChevronLeft className="h-4 w-4" />
                        <span>Previous</span>
                      </Button>
                    </Link>
                  )}

                  {params.page < state.totalPages && (
                    <Link href={buildDirectoryUrl(params, { page: params.page + 1 })}>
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
            <div className="text-center py-12 bg-white rounded-xl border border-slate-200 p-8">
              <Building2 className="mx-auto h-8 w-8 text-slate-400" />
              <h3 className="mt-2 text-sm font-bold text-slate-900">No organizations found</h3>
              <p className="mt-1 text-xs text-slate-500">Try adjusting your jurisdiction or search filters.</p>
              <div className="mt-4">
                <Link href="/directory">
                  <Button variant="brand" size="sm">
                    Reset Filters
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
