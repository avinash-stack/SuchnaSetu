"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";

function SearchParamsEffect({ onChange }: { onChange: (queryString: string) => void }) {
  const searchParams = useSearchParams();
  const qs = searchParams.toString();

  React.useEffect(() => {
    onChange(qs);
  }, [qs, onChange]);

  return null;
}

/**
 * Observes URL searchParams changes inside an isolated Suspense boundary so
 * parent ISR pages can render full canonical static HTML without SSR bailout.
 */
export function SearchParamsWatcher({ onChange }: { onChange: (queryString: string) => void }) {
  return (
    <React.Suspense fallback={null}>
      <SearchParamsEffect onChange={onChange} />
    </React.Suspense>
  );
}
