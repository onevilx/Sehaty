import { createContext, useContext, useLayoutEffect, useRef } from "react";

export interface PatientRefreshAction {
  run: () => void;
  loading: boolean;
}

export const PatientMobileRefreshContext = createContext<
  ((action: PatientRefreshAction | null) => void) | null
>(null);

/** Connect a page's data refresh to the mobile header. */
export function usePatientMobileRefresh(
  onRefresh: (() => void) | null,
  loading: boolean,
) {
  const setAction = useContext(PatientMobileRefreshContext);
  const current = useRef(onRefresh);
  const enabled = onRefresh !== null;

  useLayoutEffect(() => {
    current.current = onRefresh;
  }, [onRefresh]);

  useLayoutEffect(() => {
    if (!setAction || !enabled) return;
    setAction({ run: () => current.current?.(), loading });
    return () => setAction(null);
  }, [setAction, enabled, loading]);
}
