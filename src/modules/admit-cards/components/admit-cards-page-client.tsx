"use client";

import * as React from "react";
import Link from "next/link";
import { AdmitCardItem } from "@/modules/admit-cards/service";
import { SearchBar } from "@/components/shared/search-bar";
import { SearchParamsWatcher } from "@/components/shared/search-params-watcher";
import { EmptyState } from "@/components/shared/empty-state";
import { AdmitCardTable } from "@/components/shared/admit-card-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FileText, ChevronLeft, ChevronRight, X } from "lucide-react";

interface AdmitCardsPageClientProps {
  initialAdmitCards: AdmitCardItem[];
  initialTotal: number;
  initialTotalPages: number;
}

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

function buildPageUrl(params: Record<string, string | undefined>, newPage: number) {
  const q = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v && k !== "page") q.set(k, v);
  });
  if (newPage > 1) q.set("page", String(newPage));
  const qs = q.toString();
  return qs ? `/admit-cards?${qs}` : "/admit-cards";
}

export function AdmitCardsPageClient({
  initialAdmitCards,
  initialTotal,
  initialTotalPages,
}: AdmitCardsPageClientProps) {
  const [queryString, setQueryString] = React.useState("");
  const [state, setState] = React.useState({
    admitCards: initialAdmitCards,
    total: initialTotal,
    totalPages: initialTotalPages,
  });
  const [isLoading, setIsLoading] = React.useState(false);

  const params = React.useMemo(() => {
    const sp = new URLSearchParams(queryString);
    return {
      search: sp.get("search") || undefined,
      state: sp.get("state") || undefined,
      page: sp.get("page") || undefined,
      limit: sp.get("limit") || undefined,
    };
  }, [queryString]);

  const currentPage = parseInt(params.page || "1", 10) || 1;
  const parsedLimit = parseInt(params.limit || "20", 10);
  const currentLimit = PAGE_SIZE_OPTIONS.includes(parsedLimit) ? parsedLimit : 20;

  const isDefaultView = !params.search && !params.state && currentPage === 1 && currentLimit === 20;

  React.useEffect(() => {
    if (isDefaultView) {
      setState({
        admitCards: initialAdmitCards,
        total: initialTotal,
        totalPages: initialTotalPages,
      });
      setIsLoading(false);
      return;
    }

    const controller = new AbortController();
    const apiParams = new URLSearchParams();
    apiParams.set("type", "admit_cards");
    if (params.search) apiParams.set("search", params.search);
    if (params.state) apiParams.set("state", params.state);
    apiParams.set("page", String(currentPage));
    apiParams.set("limit", String(currentLimit));

    setIsLoading(true);
    fetch(`/api/public/listings?${apiParams.toString()}`, { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => {
        if (data?.success) {
          setState({
            admitCards: data.admitCards || [],
            total: data.total || 0,
            totalPages: data.totalPages || 0,
          });
        }
      })
      .catch((err) => {
        if (err?.name !== "AbortError") {
          console.error("[AdmitCardsPageClient] Fetch failed:", err);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });

    return () => controller.abort();
  }, [isDefaultView, initialAdmitCards, initialTotal, initialTotalPages, params.search, params.state, currentPage, currentLimit]);

  return (
    <div className="min-h-screen">
      <SearchParamsWatcher onChange={setQueryString} />

      {/* 1. Header & Search Bar */}
      <div className="bg-white border-b border-slate-200 py-6 px-4 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-7xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <FileText className="h-5 w-5 text-[#013089]" />
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 font-heading">
                Admit Cards &amp; Hall Tickets
              </h1>
              <Badge variant="navy" className="text-xs font-bold py-0.5 px-2.5">
                {state.total} Available
              </Badge>
            </div>
            <p className="text-sm text-slate-600">
              Direct official commission links to download exam call letters and venue slips.
            </p>
          </div>

          <div className="w-full sm:max-w-md flex items-center gap-2">
            <div className="flex-1">
              <React.Suspense fallback={<div className="h-9 w-full rounded-md border border-slate-200 bg-slate-50" />}>
                <SearchBar placeholder="Search by exam, commission, or post..." />
              </React.Suspense>
            </div>
            {params.search && (
              <Link
                href="/admit-cards"
                className="text-xs text-slate-600 hover:text-slate-900 flex items-center gap-1 bg-slate-100 border border-slate-200 px-3 py-2 rounded-lg shrink-0 font-semibold"
                title="Clear search"
              >
                <X className="h-4 w-4" />
                <span className="hidden sm:inline">Clear</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* 2. Main Content */}
      <div className={`mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-6 transition-opacity ${isLoading ? "opacity-60" : "opacity-100"}`}>
        {state.admitCards.length > 0 ? (
          <>
            <AdmitCardTable items={state.admitCards} />

            {/* Pagination Controls */}
            {state.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-slate-200 pt-6">
                <div className="text-sm text-slate-500">
                  Showing page <span className="font-semibold text-slate-800">{currentPage}</span> of{" "}
                  <span className="font-semibold text-slate-800">{state.totalPages}</span> ({currentLimit} per page)
                </div>

                <div className="flex items-center gap-2">
                  {currentPage > 1 && (
                    <Link href={buildPageUrl(params, currentPage - 1)}>
                      <Button variant="outline" size="sm" className="gap-1 text-sm font-semibold">
                        <ChevronLeft className="h-4 w-4" />
                        <span>Previous</span>
                      </Button>
                    </Link>
                  )}

                  {currentPage < state.totalPages && (
                    <Link href={buildPageUrl(params, currentPage + 1)}>
                      <Button variant="outline" size="sm" className="gap-1 text-sm font-semibold">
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
              icon={FileText}
              title={params.search ? `No admit cards found for "${params.search}"` : "No Admit Cards Currently Available"}
              description="No active examination admit cards match your current search query. Check back shortly as commission calendars are synchronized."
            />
            {params.search && (
              <div className="text-center">
                <Link href="/admit-cards">
                  <Button variant="brand" size="sm">
                    Clear Search
                  </Button>
                </Link>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
