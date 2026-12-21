"use client";
import { useCallback } from "react";
import { useSearchParams } from "next/navigation";

export const PLOT_PARAM = "plot";

/**
 * The selected plot lives in the URL (?plot=DWC2-045): shareable, survives a
 * reload, and the enquiry form reads the same value. Updating it does not
 * navigate or re-render the server page.
 */
export function usePlotParam(): [string | null, (id: string | null) => void] {
  const params = useSearchParams();
  const set = useCallback((id: string | null) => {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set(PLOT_PARAM, id);
    else url.searchParams.delete(PLOT_PARAM);
    window.history.replaceState(null, "", url);
  }, []);
  return [params.get(PLOT_PARAM), set];
}
