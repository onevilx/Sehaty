import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthenticatedRequest } from "../../../api/useAuthenticatedRequest";
import { ApiError } from "../../../api/api-client";
import { changedFields, toDraft } from "./clinic-settings-form";
import {
  type ClinicDraft,
  type ClinicField,
  type ClinicPatch,
  type ClinicSettings,
} from "./clinic-settings.types";

export function useClinicSettings() {
  const request = useAuthenticatedRequest();
  const requestRef = useRef(request);
  requestRef.current = request;
  const [saved, setSaved] = useState<ClinicSettings | null>(null);
  const [draft, setDraft] = useState<ClinicDraft | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<{
    phase: "load" | "save";
    cause: unknown;
  } | null>(null);
  const [needsReload, setNeedsReload] = useState(false);
  const [success, setSuccess] = useState(false);
  const pendingPatch = useRef<ClinicPatch | null>(null);
  const lock = useRef(false);
  const mounted = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const generation = useRef(0);

  const reload = useCallback(async () => {
    if (lock.current) return false;
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setLoading(true);
    try {
      const clinic = await requestRef.current<ClinicSettings>("/clinic", {
        signal: abort.signal,
      });
      if (
        !mounted.current ||
        abort.signal.aborted ||
        current !== generation.current
      )
        return false;
      setSaved(clinic);
      const intent = pendingPatch.current;
      setDraft((previous) => {
        const next = toDraft(clinic);
        // After an uncertain write, retain only the fields the administrator
        // actually edited. Merge all untouched fields from the latest record.
        if (intent && previous)
          for (const key of Object.keys(intent) as ClinicField[])
            next[key] = previous[key];
        return next;
      });
      pendingPatch.current = null;
      setNeedsReload(false);
      setProblem(null);
      return true;
    } catch (cause) {
      if (
        mounted.current &&
        !abort.signal.aborted &&
        current === generation.current
      )
        setProblem({ phase: "load", cause });
      return false;
    } finally {
      if (
        mounted.current &&
        !abort.signal.aborted &&
        current === generation.current
      )
        setLoading(false);
    }
  }, []);
  useEffect(() => {
    mounted.current = true;
    void reload();
    return () => {
      mounted.current = false;
      generation.current++;
      controller.current?.abort();
    };
  }, [reload]);

  function edit(field: ClinicField, value: string) {
    if (lock.current || loading || needsReload) return;
    setDraft((previous) => previous && { ...previous, [field]: value });
    setSuccess(false);
  }
  function reset() {
    if (saved && !lock.current) {
      setDraft(toDraft(saved));
      setSuccess(false);
      if (
        !needsReload &&
        !(
          problem?.cause instanceof ApiError &&
          [401, 403, 404].includes(problem.cause.status)
        )
      )
        setProblem(null);
    }
  }
  async function save() {
    if (lock.current || loading || needsReload || !saved || !draft)
      return false;
    const patch = changedFields(saved, draft);
    if (!Object.keys(patch).length) return false;
    lock.current = true;
    setSaving(true);
    setSuccess(false);
    setProblem(null);
    generation.current++;
    controller.current?.abort();
    try {
      const updated = await requestRef.current<ClinicSettings>("/clinic", {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      if (!mounted.current) return false;
      setSaved(updated);
      setDraft(toDraft(updated));
      pendingPatch.current = null;
      setNeedsReload(false);
      setSuccess(true);
      return true;
    } catch (cause) {
      if (!mounted.current) return false;
      // A lost response does not prove the PATCH failed. Re-read before enabling
      // another write, and preserve the administrator's attempted changes.
      pendingPatch.current = patch;
      try {
        const latest = await requestRef.current<ClinicSettings>("/clinic");
        if (!mounted.current) return false;
        const next = toDraft(latest);
        for (const key of Object.keys(patch) as ClinicField[])
          next[key] = draft[key];
        setSaved(latest);
        setDraft(next);
        pendingPatch.current = null;
        setNeedsReload(false);
        if (
          !(cause instanceof ApiError && cause.status < 500) &&
          !Object.keys(changedFields(latest, next)).length
        ) {
          setProblem(null);
          setSuccess(true);
          return true;
        }
      } catch {
        if (mounted.current) setNeedsReload(true);
      }
      if (mounted.current) setProblem({ phase: "save", cause });
      return false;
    } finally {
      lock.current = false;
      if (mounted.current) setSaving(false);
    }
  }
  return {
    saved,
    draft,
    loading,
    saving,
    problem,
    needsReload,
    success,
    clearSuccess: () => setSuccess(false),
    edit,
    reset,
    reload,
    save,
  };
}
