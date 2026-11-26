import { useCallback, useEffect, useRef, useState } from "react";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import type { UploadProgress } from "../../components/ui/FileUpload";
import { ApiError, type ApiRequestOptions } from "../../api/api-client";
import { useAuth } from "../../auth/AuthContext";
import type {
  AttachedHold,
  Clinic,
  HoldMetadata,
  OwnedToken,
  PatientBooking,
  PatientDocument,
  Resource,
  Slot,
} from "./booking-types";
import { holdDeadline, todayInZone, weekStart } from "./booking-time";
import { loadBookingContext } from "./booking-api";
import { useWeeklyAvailability } from "./useWeeklyAvailability";
import {
  MAX_BOOKING_REASON_LENGTH,
  validateUpload,
} from "./booking-validation";

export function useBookingWorkspace(
  resourceId: string | null,
  bookingId: string | null,
  onDraftReady: (booking: PatientBooking) => void,
) {
  const { hasPermission } = useAuth();
  const canEdit = hasPermission("update", "booking");
  const canRelease = hasPermission("update", "slot");
  const canReadDocuments = hasPermission("read", "document");
  const canUpload = hasPermission("create", "document") && canReadDocuments;
  const canRemove = hasPermission("delete", "document");
  function requirePermission(action: string, resource: string) {
    if (!hasPermission(action, resource))
      throw new ApiError("You do not have the required permissions", 403);
  }
  const authenticatedRequest = useAuthenticatedRequest();
  const latestRequest = useRef(authenticatedRequest);
  latestRequest.current = authenticatedRequest;
  // A token refresh must not erase an in-memory hold or restart an upload.
  const request = useCallback(function request<T>(
    path: string,
    options?: ApiRequestOptions,
  ) {
    return latestRequest.current<T>(path, options);
  }, []);
  // Saved Booking data and the hold secret belong to this workspace session.
  const [resource, setResource] = useState<Resource | null>(null);
  const [clinic, setClinic] = useState<Clinic | null>(null);
  const [booking, setBooking] = useState<PatientBooking | null>(null);
  const canAssociate = hasPermission(booking ? "update" : "create", "booking");
  const canReserve = canAssociate && hasPermission("update", "slot");
  const [documents, setDocuments] = useState<PatientDocument[]>([]);
  const [required, setRequired] = useState<string[] | null>(null);
  const [reason, setReason] = useState("");
  const [hold, setHold] = useState<HoldMetadata | null>(null);
  const [token, setToken] = useState<OwnedToken | null>(null);
  const [deadline, setDeadline] = useState(0);
  const [now, setNow] = useState(performance.now());
  const [selected, setSelected] = useState<Slot | null>(null);
  const [week, setWeek] = useState("");
  const { days, refresh: refreshCalendar } = useWeeklyAvailability(
    resource,
    week,
    request,
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const [reviewing, setReviewing] = useState(false);
  const operation = useRef(false);
  const mounted = useRef(true);
  const skipEntry = useRef<string | null>(null);
  const holdGeneration = useRef(0);
  const remaining =
    hold?.status === "ACTIVE"
      ? Math.max(0, Math.ceil((deadline - now) / 1000))
      : 0;
  const active = remaining > 0 && hold?.status === "ACTIVE";
  const editable = booking?.status === "DRAFT";
  const missing =
    required?.filter(
      (type) =>
        !documents.some(
          (doc) =>
            doc.docType === type && doc.status === "UPLOADED" && !doc.deleting,
        ),
    ) ?? [];

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(performance.now()), 500);
    return () => window.clearInterval(timer);
  }, []);
  function applyHold(value: HoldMetadata | null) {
    setHold(value);
    setDeadline(value ? holdDeadline(value) : 0);
    setNow(performance.now());
  }

  // Load an entry from the URL without acquiring a Slot hold.
  useEffect(() => {
    if (bookingId && skipEntry.current === bookingId) {
      skipEntry.current = null;
      return;
    }
    const controller = new AbortController();
    let alive = true;
    setLoading(true);
    setError(null);
    setNotice(null);
    setToken(null);
    applyHold(null);
    setSelected(null);
    setReviewing(false);
    setBooking(null);
    setDocuments([]);
    setRequired(null);
    setResource(null);
    setClinic(null);
    setReason("");
    async function initialize() {
      try {
        if (!resourceId && !bookingId) {
          if (alive) setLoading(false);
          return;
        }
        const context = await loadBookingContext({
          request,
          resourceId,
          bookingId,
          signal: controller.signal,
        });
        const {
          booking: draft,
          resource: selectedResource,
          clinic: currentClinic,
          documents: files,
          hold: binding,
          requiredDocumentTypes,
        } = context;
        if (!alive) return;
        setResource(selectedResource);
        setClinic(currentClinic);
        setRequired(requiredDocumentTypes);
        setBooking(draft);
        setDocuments(files);
        setReason(draft?.reason ?? "");
        setWeek(weekStart(todayInZone(currentClinic.timezone)));
        applyHold(binding);
        if (binding?.status === "ACTIVE")
          setNotice(
            "Your previous hold is still active, but its secret token is not available after a reload. Wait for it to expire before choosing a new time. Your draft and files are safe.",
          );
      } catch (cause) {
        if (alive) setError(message(cause));
      } finally {
        if (alive) setLoading(false);
      }
    }
    void initialize();
    return () => {
      alive = false;
      controller.abort();
    };
  }, [resourceId, bookingId, request, retry]);

  useEffect(() => {
    if (!booking || booking.status !== "DRAFT" || hold?.status !== "ACTIVE")
      return;
    let alive = true;
    const controller = new AbortController();
    const generation = holdGeneration.current;
    const refresh = async () => {
      if (operation.current) return;
      try {
        const value = await request<HoldMetadata>(
          `/booking/${booking.id}/hold`,
          { signal: controller.signal },
        );
        if (alive && generation === holdGeneration.current) applyHold(value);
      } catch {
        /* Submission still performs the authoritative hold validation. */
      }
    };
    const timer = window.setInterval(() => void refresh(), 15000);
    window.addEventListener("focus", refresh);
    return () => {
      alive = false;
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [booking, hold?.status, request]);

  useEffect(() => {
    if (hold?.status === "ACTIVE" && remaining === 0) {
      setHold((value) => (value ? { ...value, status: "EXPIRED" } : null));
      setSelected(null);
      setReviewing(false);
      setNotice(
        "Your hold expired. Your draft and uploaded documents are safe. Choose an available time to continue.",
      );
      refreshCalendar();
    }
  }, [hold?.status, remaining]);

  // Serialize mutations so double-clicks cannot start competing operations.
  async function run(label: string, action: () => Promise<void>, reportToControl = false) {
    if (operation.current) {
      if (reportToControl) throw new Error("Another operation is in progress.");
      return;
    }
    operation.current = true;
    setBusy(label);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (cause) {
      if (reportToControl) throw cause;
      if (mounted.current) setError(message(cause));
    } finally {
      operation.current = false;
      if (mounted.current) setBusy(null);
    }
  }
  // Hold acquisition and draft association are separate API operations.
  async function attach(owned: OwnedToken) {
    requirePermission(booking ? "update" : "create", "booking");
    const result = await request<AttachedHold>(
      booking ? `/booking/${booking.id}/hold` : "/booking/from-hold",
      { method: "POST", body: JSON.stringify(owned) },
    );
    if (!mounted.current) return;
    holdGeneration.current++;
    setBooking(result.booking);
    if (!booking) setReason(result.booking.reason ?? "");
    applyHold(result.hold);
    setReviewing(false);
    if (!booking) {
      skipEntry.current = result.booking.id;
      onDraftReady(result.booking);
    }
    setDocuments(
      await request<PatientDocument[]>(
        `/booking/${result.booking.id}/documents`,
      ),
    );
    refreshCalendar();
  }
  function acquire() {
    return run("Securing your time…", async () => {
      requirePermission(booking ? "update" : "create", "booking");
      requirePermission("update", "slot");
      if (
        !selected ||
        active ||
        (token && !hold) ||
        resource?.status !== "ONLINE"
      )
        throw new Error(
          "Select an available time and release any existing hold first.",
        );
      const result = await request<OwnedToken & { id: string }>(
        `/slots/${encodeURIComponent(selected.id)}/hold`,
        { method: "POST" },
      );
      const owned = { slotId: selected.id, holdToken: result.holdToken };
      if (!mounted.current) return;
      setToken(owned);
      applyHold(null);
      await attach(owned);
    });
  }
  function retryAttach() {
    return token
      ? run("Associating your hold…", () => attach(token))
      : Promise.resolve();
  }
  function release() {
    return run("Releasing your time…", async () => {
      requirePermission("update", "slot");
      if (!token)
        throw new Error(
          "This page does not have the hold token. The hold will expire automatically.",
        );
      try {
        await request(`/slots/${encodeURIComponent(token.slotId)}/release`, {
          method: "POST",
          body: JSON.stringify({ holdToken: token.holdToken }),
        });
      } catch (cause) {
        if (!(
          cause instanceof ApiError &&
          cause.status === 403 &&
          cause.message === "You cannot release this slot"
        ))
          throw cause;
      }
      holdGeneration.current++;
      setToken(null);
      applyHold(null);
      setSelected(null);
      setReviewing(false);
      refreshCalendar();
      setNotice(
        "The previous hold is no longer active for this token. Your draft and files are preserved.",
      );
    });
  }
  // Save, upload, review and submit use the same owned draft.
  async function saveReason() {
    requirePermission("update", "booking");
    if (!booking || booking.status !== "DRAFT")
      throw new Error("Only a draft can be edited.");
    if (reason.length > MAX_BOOKING_REASON_LENGTH)
      throw new Error("The booking reason must be 1000 characters or fewer.");
    const result = await request<PatientBooking>(`/booking/${booking.id}`, {
      method: "PATCH",
      body: JSON.stringify({ reason: reason.trim() || null }),
    });
    if (mounted.current) {
      setBooking(result);
      setReason(result.reason ?? "");
    }
  }
  function save() {
    return run("Saving booking information…", async () => {
      await saveReason();
      setNotice("Booking information saved.");
    });
  }
  function review() {
    return run("Saving your request…", async () => {
      if (!active || !token || required === null || missing.length)
        throw new Error(
          "A valid hold and all required documents are needed before review.",
        );
      await saveReason();
      if (mounted.current) setReviewing(true);
    });
  }

  function upload(docType: string, file: File, onUploadProgress: UploadProgress) {
    return run("Uploading document…", async () => {
      requirePermission("create", "document");
      if (!booking || !editable || !active || !token)
        throw new Error("Get a valid hold before uploading documents.");
      validateUpload(file);
      const form = new FormData();
      form.append("docType", docType);
      form.append("file", file);
      const path = `/booking/${booking.id}/documents`;
      async function refreshDocuments() {
        if (mounted.current) {
          const files = await request<PatientDocument[]>(path);
          if (mounted.current) setDocuments(files);
        }
      }
      try {
        await request(path, { method: "POST", body: form, onUploadProgress });
      } catch (cause) {
        // The server may have received the file before the connection failed.
        await refreshDocuments().catch(() => undefined);
        throw cause;
      }
      // A failed follow-up read does not make a confirmed upload retryable.
      await refreshDocuments().catch((cause) => {
        if (mounted.current) setError(message(cause));
      });
      setReviewing(false);
    }, true);
  }
  function remove(docId: string) {
    return run("Removing document…", async () => {
      requirePermission("delete", "document");
      if (!booking || !editable)
        throw new Error("Only a draft can remove documents.");
      await request(
        `/booking/${booking.id}/documents/${encodeURIComponent(docId)}`,
        { method: "DELETE" },
      );
      const files = await request<PatientDocument[]>(
        `/booking/${booking.id}/documents`,
      );
      if (mounted.current) {
        setDocuments(files);
        setReviewing(false);
      }
    });
  }
  function submit() {
    return run("Submitting your request…", async () => {
      if (
        !booking ||
        !token ||
        !active ||
        !reviewing ||
        missing.length ||
        required === null
      )
        throw new Error(
          "Review your complete request during an active hold before submitting.",
        );
      try {
        await saveReason();
        const result = await request<Omit<PatientBooking, "slot">>(
          `/booking/${booking.id}/submit`,
          { method: "POST", body: JSON.stringify(token) },
        );
        let detail: PatientBooking = { ...result, slot: null };
        try {
          detail = await request<PatientBooking>(`/booking/${booking.id}`);
        } catch {
          /* The successful Submit response is sufficient to acknowledge the commit. */
        }
        if (mounted.current) {
          setBooking(detail);
          applyHold(null);
          setToken(null);
          setReviewing(false);
          refreshCalendar();
        }
      } catch (cause) {
        // A lost response can follow a successful commit: read before retrying.
        const result = await request<PatientBooking>(`/booking/${booking.id}`);
        if (result.status !== "DRAFT") {
          if (mounted.current) {
            setBooking(result);
            applyHold(null);
            setToken(null);
          }
          return;
        }
        if (mounted.current) {
          setBooking(result);
          applyHold(await request<HoldMetadata>(`/booking/${booking.id}/hold`));
        }
        throw cause;
      }
    });
  }
  function choose(slot: Slot) {
    if (
      busy ||
      active ||
      (token && !hold) ||
      slot.status !== "AVAILABLE" ||
      Date.parse(slot.startAt) <= Date.now()
    )
      return;
    setSelected(slot);
    setReviewing(false);
    setError(null);
  }
  return {
    resource,
    clinic,
    booking,
    documents: canReadDocuments ? documents : [],
    required,
    reason,
    setReason,
    hold,
    token,
    remaining,
    active,
    editable,
    canEdit,
    canAssociate,
    canReserve,
    canRelease,
    canUpload,
    canRemove,
    selected,
    choose,
    week,
    setWeek,
    days,
    loading,
    busy,
    error,
    notice,
    reviewing,
    setReviewing,
    missing,
    acquire,
    retryAttach,
    release,
    save,
    review,
    upload,
    remove,
    submit,
    refreshCalendar,
    retry: () => setRetry((value) => value + 1),
  };
}

function message(cause: unknown) {
  return cause instanceof Error
    ? cause.message
    : "The request could not be completed. Please try again.";
}

export type BookingWorkspaceState = ReturnType<typeof useBookingWorkspace>;
