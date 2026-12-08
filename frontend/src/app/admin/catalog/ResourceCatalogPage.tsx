import {
  IdentityAvatar,
  IdentityLabel,
} from "../../../components/ui/IdentityAvatar";
import { useAuth } from "../../../auth/AuthContext";
import { localizeError } from "../../../i18n/errors";
import { useMemo, useRef, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import * as Popover from "@radix-ui/react-popover";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useTranslation } from "react-i18next";
import { useAdminClinic } from "../../../components/layout/AdminLayout";
import { InlineState } from "../../../components/ui/InlineState";
import { SButton, SButtonLink } from "../../../components/ui/SButton";
import { SInput } from "../../../components/ui/FormField";
import { RefreshButton } from "../../../components/ui/RefreshButton";
import { ApiError } from "../../../api/api-client";
import type { Clinic, Resource } from "../shared/clinic.types";
import { useResourceCatalog } from "./useResourceCatalog";
import { ResourceFormDrawer, type CatalogEditor } from "./ResourceFormDrawer";
import { ResourceStatusDialog } from "./ResourceStatusDialog";
import { CatalogSelect } from "./CatalogSelect";
import {
  RESOURCE_STATUSES,
  CatalogIcon,
  ResourceStatusBadge,
} from "./CatalogVisuals";
import "../../../styles/admin-catalog.css";

function sortName(name: string) {
  return name
    .trim()
    .replace(
      /^(?:(?:dr|dre|dra|pr|prof)\.?\s+|(?:د\.|دكتور|الدكتور)\s*)/iu,
      "",
    );
}
export default function ResourceCatalogPage() {
  const clinic = useAdminClinic();
  const { t } = useTranslation();
  if (!clinic.data)
    return (
      <InlineState
        type={clinic.error ? "error" : "loading"}
        title={t(clinic.error ? "catalog.loadFailed" : "common.loading")}
        message={t("catalog.clinicRequired")}
        action={
          clinic.error
            ? { label: t("common.retry"), onClick: () => void clinic.reload() }
            : undefined
        }
      />
    );
  return <Catalog key={clinic.data.id} clinic={clinic.data} />;
}
function Catalog({ clinic }: { clinic: Clinic }) {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission("create", "resource");
  const canUpdate = hasPermission("update", "resource");
  const canDelete = hasPermission("delete", "resource");
  const { t, i18n } = useTranslation();
  const catalog = useResourceCatalog(clinic.id);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [editor, setEditor] = useState<CatalogEditor | null>(null);
  const [retiring, setRetiring] = useState<Resource | null>(null);
  const [retireBusy, setRetireBusy] = useState(false);
  const retirementLock = useRef(false);
  const [retireError, setRetireError] = useState("");
  const [notice, setNotice] = useState("");
  const search = params.get("q") ?? "";
  const type = params.get("type") ?? "";
  const status = params.get("status") ?? "";
  const sort = params.get("sort") ?? "name";
  const all = catalog.data?.resources ?? [];
  const members = catalog.data?.members ?? [];
  const staffById = new Map(
    members.map((member) => [member.user.id, member.user]),
  );
  const number = (value: number) =>
    new Intl.NumberFormat(
      i18n.language.startsWith("ar") ? "ar-u-nu-arab" : i18n.language,
    ).format(value);
  const rows = useMemo(() => {
    const collator = new Intl.Collator(i18n.language, {
      sensitivity: "base",
      numeric: true,
    });
    const query = search.trim().toLocaleLowerCase(i18n.language);
    return all
      .filter(
        (resource) =>
          (!query ||
            resource.name.toLocaleLowerCase(i18n.language).includes(query)) &&
          (!type || resource.type === type) &&
          (!status || resource.status === status),
      )
      .sort((a, b) =>
        sort === "duration"
          ? a.avgServiceMin - b.avgServiceMin ||
            collator.compare(sortName(a.name), sortName(b.name))
          : (sort === "nameDesc" ? -1 : 1) *
            collator.compare(sortName(a.name), sortName(b.name)),
      );
  }, [all, search, type, status, sort, i18n.language]);
  function update(key: string, value: string) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        next.delete("assignment");
        if (key !== "resourceId") next.delete("resourceId");
        return next;
      },
      { replace: true },
    );
  }
  function clearFilters() {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        for (const key of ["q", "type", "status", "assignment", "resourceId"])
          next.delete(key);
        return next;
      },
      { replace: true },
    );
  }
  function scheduleLink(resource: Resource) {
    const back = new URLSearchParams(params);
    back.set("resourceId", resource.id);
    return `/admin/schedules?${new URLSearchParams({ resourceId: resource.id, returnTo: `${location.pathname}?${back}` })}`;
  }
  function openRetirement(resource: Resource) {
    setRetireError("");
    setRetiring(resource);
  }
  async function retire() {
    if (!canDelete || !retiring || retirementLock.current) return;
    retirementLock.current = true;
    setRetireBusy(true);
    setRetireError("");
    try {
      await catalog.retire(retiring.id);
      setNotice(t("catalog.retiredSuccess"));
      setRetiring(null);
    } catch (cause) {
      setRetireError(localizeError(cause, "catalog.retireFailed"));
    } finally {
      retirementLock.current = false;
      setRetireBusy(false);
    }
  }
  const onSave = async (
    id: string | undefined,
    input: Parameters<typeof catalog.save>[1],
  ) => {
    const saved = await catalog.save(id, input);
    if (!id)
      setParams(new URLSearchParams({ resourceId: saved.id }), {
        replace: true,
      });
    else update("resourceId", saved.id);
    setNotice(t("catalog.savedSuccess"));
    return saved;
  };
  return (
    <section
      className="admin-catalog catalog-controls"
      aria-label={t("catalog.title")}
    >
      <header className="catalog-heading">
        <h1>{t("catalog.title")}</h1>
        <div className="admin-page-actions">
          <RefreshButton
            loading={catalog.loading}
            onClick={() => {
              setNotice("");
              void catalog.reload();
            }}
          />
          <SButton
            disabled={!canCreate || !catalog.data || catalog.loading}
            onClick={() => setEditor({ mode: "create" })}
          >
            {t("catalog.addResource")}
          </SButton>
        </div>
      </header>
      <div className="catalog-toolbar">
        <div className="catalog-search">
          <CatalogIcon name="search" />
          <SInput
            type="search"
            aria-label={t("catalog.search")}
            placeholder={t("catalog.search")}
            value={search}
            onChange={(event) => update("q", event.target.value)}
          />
        </div>
        <CatalogSelect
          label={t("catalog.resourceType")}
          value={type || "_all"}
          options={[
            { value: "_all", label: t("catalog.allTypes") },
            ...(["DOCTOR", "MACHINE"] as const).map((value) => ({
              value,
              label: t(
                `scheduleSlots.${value === "DOCTOR" ? "doctors" : "machines"}`,
              ),
            })),
          ]}
          onChange={(value) => update("type", value === "_all" ? "" : value)}
        />
        <CatalogSelect
          label={t("catalog.resourceStatus")}
          value={status || "_all"}
          options={[
            { value: "_all", label: t("catalog.allStatuses") },
            ...RESOURCE_STATUSES.map((value) => ({
              value,
              label: t(`catalog.statusLabels.${value}`),
            })),
          ]}
          onChange={(value) => update("status", value === "_all" ? "" : value)}
        />
        <CatalogSelect
          label={t("catalog.sortResources")}
          value={
            ["name", "nameDesc", "duration"].includes(sort) ? sort : "name"
          }
          options={["name", "nameDesc", "duration"].map((value) => ({
            value,
            label: t(`catalog.sortOptions.${value}`),
          }))}
          onChange={(value) => update("sort", value)}
          icon="sort"
        />
      </div>
      {catalog.error && catalog.data && (
        <div className="catalog-feedback" role="alert">
          {t("catalog.refreshFailed")}{" "}
          <SButton variant="ghost" onClick={() => void catalog.reload()}>
            {t("common.retry")}
          </SButton>
        </div>
      )}
      {notice && (
        <div className="catalog-feedback" role="status">
          {notice}
          <SButton variant="ghost" onClick={() => setNotice("")}>
            {t("common.close")}
          </SButton>
        </div>
      )}
      <div
        className="catalog-table-viewport"
        role="region"
        aria-label={t("catalog.directory")}
        aria-busy={catalog.loading}
        tabIndex={0}
      >
        {catalog.loading && (!catalog.data || !rows.length) ? (
          <InlineState type="loading" title={t("common.loading")} message="" />
        ) : !catalog.data ? (
          <InlineState
            type="error"
            title={t("catalog.loadFailed")}
            message={t("common.requestFailed")}
            action={{
              label: t("common.retry"),
              onClick: () => void catalog.reload(),
            }}
          />
        ) : !rows.length && catalog.error ? null : !rows.length ? (
          <InlineState
            type="empty"
            density="compact"
            title={t(all.length ? "catalog.noResults" : "catalog.emptyTitle")}
            message={t(
              all.length ? "catalog.noResultsHint" : "catalog.emptyHint",
            )}
            action={all.length ? {
              label: t("catalog.clearFilters"),
              onClick: clearFilters,
            } : canCreate ? {
              label: t("catalog.addResource"),
              onClick: () => setEditor({ mode: "create" }),
            } : undefined}
          />
        ) : (
          <table className="catalog-table" aria-label={t("catalog.directory")}>
            <colgroup>
              <col className="catalog-col-resource" />
              <col className="catalog-col-type" />
              <col className="catalog-col-status" />
              <col className="catalog-col-duration" />
              <col className="catalog-col-assigned" />
              <col className="catalog-col-actions" />
            </colgroup>
            <thead>
              <tr>
                {[
                  "resource",
                  "resourceTypeShort",
                  "status",
                  "serviceTimeShort",
                  "assignedDoctorShort",
                  "actions",
                ].map((key) => (
                  <th scope="col" key={key}>
                    {t(`catalog.${key}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((resource) => (
                <tr
                  key={resource.id}
                  data-resource-id={resource.id}
                  aria-label={resource.name}
                  className={
                    params.get("resourceId") === resource.id
                      ? "catalog-selected-row"
                      : undefined
                  }
                >
                  <th scope="row">
                    <div className="catalog-resource-identity">
                      <IdentityAvatar
                        name={resource.name}
                        src={resource.avatarUrl}
                        type={resource.type}
                        size={40}
                      />
                      <strong>{resource.name}</strong>
                    </div>
                  </th>
                  <td className="catalog-type-cell">
                    {t(`scheduleSlots.${resource.type.toLowerCase()}`)}
                  </td>
                  <td>
                    <ResourceStatusBadge status={resource.status} />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="catalog-duration-action"
                      disabled={!canUpdate}
                      aria-label={t("catalog.editDurationFor", {
                        name: resource.name,
                      })}
                      onClick={() => setEditor({ mode: "edit", resource })}
                    >
                      {number(resource.avgServiceMin)} {t("common.minutes")}
                    </button>
                  </td>
                  <td className="catalog-assigned-cell">
                    {resource.type === "MACHINE" ? (
                      "—"
                    ) : resource.userId ? (
                      <IdentityLabel
                        name={staffById.get(resource.userId)?.fullName}
                        src={
                          staffById.get(resource.userId)?.avatarUrl ??
                          resource.avatarUrl
                        }
                        size={24}
                      >
                        {staffById.get(resource.userId)?.fullName ??
                          t("scheduleSlots.assignmentUnavailable")}
                      </IdentityLabel>
                    ) : (
                      t("scheduleSlots.unassigned")
                    )}
                  </td>
                  <td>
                    <Popover.Root>
                      <Popover.Trigger asChild>
                        <button
                          type="button"
                          className="catalog-row-trigger"
                          aria-label={t("catalog.actionsFor", {
                            name: resource.name,
                          })}
                        >
                          <CatalogIcon name="more" />
                        </button>
                      </Popover.Trigger>
                      <Popover.Portal>
                        <Popover.Content
                          className="doctor-theme catalog-controls catalog-action-menu"
                          dir={i18n.dir()}
                          align="end"
                          sideOffset={6}
                          collisionPadding={12}
                          aria-label={t("catalog.actionsFor", {
                            name: resource.name,
                          })}
                        >
                          <strong>
                            <IdentityLabel
                              name={resource.name}
                              src={resource.avatarUrl}
                              type={resource.type}
                              size={24}
                            />
                          </strong>
                          <Popover.Close asChild>
                            <button
                              type="button"
                              disabled={!canUpdate}
                              onClick={() =>
                                setEditor({ mode: "edit", resource })
                              }
                            >
                              <CatalogIcon name="edit" />
                              {t("catalog.editResource")}
                            </button>
                          </Popover.Close>
                          <Popover.Close asChild>
                            <button
                              type="button"
                              disabled={!canUpdate}
                              onClick={() =>
                                setEditor({ mode: "status", resource })
                              }
                            >
                              <CatalogIcon name="status" />
                              {t("catalog.changeStatus")}
                            </button>
                          </Popover.Close>
                          <Popover.Close asChild>
                            <SButtonLink
                              className="catalog-schedule-link"
                              variant="ghost"
                              style={{
                                padding: "10px 12px",
                                textDecoration: "none",
                                justifyContent: "flex-start",
                                gap: 10,
                                border: 0,
                              }}
                              to={scheduleLink(resource)}
                            >
                              <CatalogIcon name="calendar" />
                              {t("catalog.openSchedule")}
                            </SButtonLink>
                          </Popover.Close>
                          <Popover.Close asChild>
                            <button
                              type="button"
                              className="catalog-destructive"
                              disabled={
                                !canDelete || resource.status === "RETIRED"
                              }
                              onClick={() => openRetirement(resource)}
                            >
                              <CatalogIcon name="trash" />
                              {t("catalog.retireResource")}
                            </button>
                          </Popover.Close>
                        </Popover.Content>
                      </Popover.Portal>
                    </Popover.Root>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <footer className="catalog-table-footer">
        <div aria-live="polite">
          <span>
            {catalog.data
              ? t("catalog.resultCount", {
                  count: rows.length,
                  formattedCount: number(rows.length),
                })
              : ""}
          </span>
          {(search || type || status) && (
            <SButton variant="ghost" onClick={clearFilters}>
              {t("catalog.clearFilters")}
            </SButton>
          )}
        </div>
      </footer>
      {editor &&
        catalog.data &&
        (editor.mode === "status" && editor.resource ? (
          <ResourceStatusDialog
            resource={editor.resource}
            onClose={() => setEditor(null)}
            onSave={onSave}
          />
        ) : (
          <ResourceFormDrawer
            key={`${editor.mode}:${editor.resource?.id ?? "new"}`}
            editor={editor}
            clinicName={clinic.name}
            resources={all}
            members={members}
            onClose={() => setEditor(null)}
            onSave={onSave}
          />
        ))}
      <AlertDialog.Root
        open={Boolean(retiring)}
        onOpenChange={(open) => {
          if (!open && !retirementLock.current) setRetiring(null);
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="catalog-overlay" />
          <AlertDialog.Content
            className="doctor-theme catalog-confirm catalog-controls"
            dir={i18n.dir()}
          >
            <header>
              <AlertDialog.Title>{t("catalog.retireTitle")}</AlertDialog.Title>
              <AlertDialog.Cancel asChild>
                <button
                  type="button"
                  className="catalog-close"
                  aria-label={t("common.close")}
                  disabled={retireBusy}
                >
                  <CatalogIcon name="close" />
                </button>
              </AlertDialog.Cancel>
            </header>
            <AlertDialog.Description>
              {t("catalog.retireDescription", { name: retiring?.name })}
            </AlertDialog.Description>
            {retireError && (
              <p role="alert" className="catalog-field-error">
                {retireError}
              </p>
            )}
            <footer>
              <AlertDialog.Cancel asChild>
                <SButton variant="secondary" disabled={retireBusy}>
                  {t("common.cancel")}
                </SButton>
              </AlertDialog.Cancel>
              <SButton
                disabled={!canDelete}
                loading={retireBusy}
                onClick={() => void retire()}
              >
                {t("catalog.retireResource")}
              </SButton>
            </footer>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </section>
  );
}

