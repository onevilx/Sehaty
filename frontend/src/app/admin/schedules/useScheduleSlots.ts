import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthenticatedRequest } from "../../../api/useAuthenticatedRequest";
import { ApiError } from "../../../api/api-client";
import type { Resource } from "../shared/clinic.types";
import type {
  GenerationResult,
  Schedule,
  ScheduleInput,
  Slot,
  WeekSnapshot,
} from "./schedule-slots.types";
import { addDays } from "./schedule-slots-calendar";

export function useScheduleSlots(
  resourceId: string,
  weekStart: string,
  clinicId: string,
) {
  const request = useAuthenticatedRequest();
  const key = `${clinicId}:${resourceId}:${weekStart}`;
  const activeKey = useRef(key);
  activeKey.current = key;
  const sequence = useRef(0);
  const mutationLock = useRef(false);
  const [snapshot, setSnapshot] = useState<{
    key: string;
    value: WeekSnapshot;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<"save" | "generate" | null>(null);
  const [changed, setChanged] = useState<string | null>(null);
  const [result, setResult] = useState<{
    key: string;
    value: GenerationResult;
  } | null>(null);

  const reload = useCallback(async () => {
    const generation = ++sequence.current;
    if (!resourceId || !weekStart || !clinicId) return false;
    setLoading(true);
    setError(null);
    try {
      const resource = await request<Resource>(
        `/resources/${encodeURIComponent(resourceId)}`,
      );
      if (resource.clinicId !== clinicId)
        throw new ApiError("Resource is not in the current clinic", 404);
      const [schedules, ...daily] = await Promise.all([
        request<Schedule[]>(
          `/schedules?resourceId=${encodeURIComponent(resourceId)}`,
        ),
        ...Array.from({ length: 7 }, (_, day) =>
          request<Slot[]>(
            `/resources/${encodeURIComponent(resourceId)}/slots?date=${addDays(weekStart, day)}`,
          ),
        ),
      ]);
      if (generation !== sequence.current || activeKey.current !== key)
        return false;
      const slots = [
        ...new Map(daily.flat().map((slot) => [slot.id, slot])).values(),
      ];
      setSnapshot({
        key,
        value: {
          resource,
          schedules: schedules as Schedule[],
          slots: slots as Slot[],
        },
      });
      return true;
    } catch (cause) {
      if (generation === sequence.current && activeKey.current === key)
        setError(cause);
      return false;
    } finally {
      if (generation === sequence.current && activeKey.current === key)
        setLoading(false);
    }
  }, [request, resourceId, weekStart, clinicId, key]);

  useEffect(() => {
    setError(null);
    void reload();
    return () => {
      sequence.current++;
    };
  }, [reload]);

  async function mutate<T>(
    kind: "save" | "generate",
    operation: () => Promise<T>,
  ): Promise<T> {
    if (mutationLock.current)
      throw new Error("A request is already in progress");
    mutationLock.current = true;
    setBusy(kind);
    try {
      const value = await operation();
      if (activeKey.current === key) {
        if (kind === "save") {
          setChanged(resourceId);
          setResult(null);
        } else {
          setChanged(null);
          setResult({ key, value: value as GenerationResult });
        }
        await reload();
      }
      return value;
    } catch (cause) {
      // A lost response does not establish that the write was rolled back.
      // Refresh without resubmitting so the user can see actual state first.
      if (activeKey.current === key) await reload();
      throw cause;
    } finally {
      mutationLock.current = false;
      setBusy(null);
    }
  }

  return {
    data: snapshot?.key === key ? snapshot.value : null,
    loading,
    error,
    busy,
    reload,
    needsRegeneration: changed === resourceId,
    result: result?.key === key ? result.value : null,
    saveDuration: (avgServiceMin: number) =>
      mutate("save", () =>
        request<Resource>(`/resources/${encodeURIComponent(resourceId)}`, {
          method: "PATCH",
          body: JSON.stringify({ avgServiceMin }),
        }),
      ),
    saveSchedule: (input: ScheduleInput, id?: string) =>
      mutate("save", () =>
        request<Schedule>(
          id ? `/schedules/${encodeURIComponent(id)}` : "/schedules",
          {
            method: id ? "PATCH" : "POST",
            body: JSON.stringify(id ? input : { resourceId, ...input }),
          },
        ),
      ),
    removeSchedule: (id: string) =>
      mutate("save", () =>
        request<unknown>(`/schedules/${encodeURIComponent(id)}`, {
          method: "DELETE",
        }),
      ),
    generate: () =>
      mutate("generate", () =>
        request<GenerationResult>(
          `/resources/${encodeURIComponent(resourceId)}/slots/generate`,
          { method: "POST", body: JSON.stringify({ weekStart }) },
        ),
      ),
  };
}
