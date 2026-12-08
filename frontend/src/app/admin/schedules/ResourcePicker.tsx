import { IdentityAvatar } from "../../../components/ui/IdentityAvatar";
import { useEffect, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { useTranslation } from "react-i18next";
import { useAuthenticatedRequest } from "../../../api/useAuthenticatedRequest";
import { SInput } from "../../../components/ui/FormField";
import { SButton } from "../../../components/ui/SButton";
import type { Resource, ResourceList } from "../shared/clinic.types";
import { ScheduleSlotsIcon } from "./ScheduleSlotsIcon";

export function ResourcePicker({
  clinicId,
  resourceId,
  disabled,
  onSelect,
}: {
  clinicId: string;
  resourceId: string;
  disabled?: boolean;
  onSelect: (id: string) => void;
}) {
  const { t, i18n } = useTranslation();
  const request = useAuthenticatedRequest();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [rows, setRows] = useState<Resource[]>([]);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const sequence = useRef(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!open) return;
    const current = ++sequence.current;
    const abort = new AbortController();
    setLoading(true);
    setError(false);
    if (page === 1) setRows([]);
    void (async () => {
      let requestedPage = page;
      let eligible: Resource[] = [];
      let hasMore = false;
      do {
        const params = new URLSearchParams({
          q: query,
          sort: "name",
          page: String(requestedPage),
          pageSize: "100",
        });
        if (type) params.set("type", type);
        const response = await request<ResourceList>(`/resources?${params}`, {
          signal: abort.signal,
        });
        eligible = response.items.filter(
          (r) => r.clinicId === clinicId && r.status !== "RETIRED",
        );
        hasMore = response.page * response.pageSize < response.total;
        if (eligible.length || !hasMore) break;
        requestedPage++;
      } while (!abort.signal.aborted);
      if (current !== sequence.current || abort.signal.aborted) return;
      nextPage.current = requestedPage + 1;
      setRows((previous) =>
        page === 1
          ? eligible
          : [
              ...new Map(
                [...previous, ...eligible].map((r) => [r.id, r]),
              ).values(),
            ],
      );
      setMore(hasMore);
    })()
      .catch(() => {
        if (!abort.signal.aborted && current === sequence.current)
          setError(true);
      })
      .finally(() => {
        if (!abort.signal.aborted && current === sequence.current)
          setLoading(false);
      });
    return () => {
      abort.abort();
      sequence.current++;
    };
  }, [open, query, type, page, clinicId, request, retry]);
  const nextPage = useRef(2);

  return (
    <Popover.Root open={open} onOpenChange={setOpen} modal>
      <Popover.Trigger asChild>
        <SButton
          variant="secondary"
          className="wb-change-resource"
          disabled={disabled}
        >
          {t("scheduleSlots.changeResource")}
          <span className="wb-disclosure">
            <ScheduleSlotsIcon name="next" />
          </span>
        </SButton>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className="doctor-theme wb-picker"
          dir={i18n.dir()}
          align="end"
          sideOffset={8}
          collisionPadding={12}
          aria-label={t("scheduleSlots.changeResource")}
        >
          <header>
            <h2>{t("scheduleSlots.changeResource")}</h2>
            <Popover.Close
              className="wb-icon-button"
              aria-label={t("common.close")}
            >
              <ScheduleSlotsIcon name="close" />
            </Popover.Close>
          </header>
          <div className="wb-search">
            <ScheduleSlotsIcon name="search" />
            <SInput
              autoComplete="off"
              value={search}
              aria-label={t("scheduleSlots.search")}
              placeholder={t("scheduleSlots.search")}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div
            className="wb-picker-filters"
            role="group"
            aria-label={t("scheduleSlots.resourceType")}
          >
            {[
              ["", "all"],
              ["DOCTOR", "doctors"],
              ["MACHINE", "machines"],
            ].map(([value, label]) => (
              <button
                type="button"
                key={value}
                aria-pressed={type === value}
                onClick={() => {
                  setType(value);
                  setPage(1);
                }}
              >
                {t(`scheduleSlots.${label}`)}
              </button>
            ))}
          </div>
          {error && (
            <p role="alert">
              {t("scheduleSlots.loadFailed")}{" "}
              <button type="button" onClick={() => setRetry((r) => r + 1)}>
                {t("common.retry")}
              </button>
            </p>
          )}
          <div className="wb-resource-results" aria-busy={loading}>
            {rows.map((resource) => (
              <button
                type="button"
                className="wb-resource-row"
                key={resource.id}
                aria-pressed={resource.id === resourceId}
                disabled={loading || disabled}
                onClick={() => {
                  onSelect(resource.id);
                  setOpen(false);
                }}
              >
                <IdentityAvatar
                  name={resource.name}
                  src={resource.avatarUrl}
                  type={resource.type}
                  size={36}
                />
                <span className="wb-resource-row-copy">
                  <strong dir="auto">{resource.name}</strong>
                  <small>
                    {t(`scheduleSlots.${resource.type.toLowerCase()}`)}
                  </small>
                </span>
                <small
                  className={`wb-resource-state wb-resource-state-${resource.status.toLowerCase()}`}
                >
                  {t(`scheduleSlots.resourceStatus.${resource.status}`)}
                </small>
                {resource.id === resourceId && (
                  <ScheduleSlotsIcon name="selected" />
                )}
              </button>
            ))}
            {loading && <p role="status">{t("common.loading")}</p>}
            {!loading && !error && !rows.length && (
              <p>{t("scheduleSlots.noResults")}</p>
            )}
          </div>
          {more && (
            <SButton
              variant="secondary"
              loading={loading}
              onClick={() => setPage(nextPage.current)}
            >
              {t("scheduleSlots.loadMore")}
            </SButton>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

