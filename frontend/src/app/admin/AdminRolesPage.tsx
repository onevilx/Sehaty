import { useEffect, useMemo, useRef, useState } from "react";
import { useBeforeUnload, useBlocker } from "react-router";
import { useTranslation } from "react-i18next";
import * as Accordion from "@radix-ui/react-accordion";
import * as Dialog from "@radix-ui/react-dialog";
import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { InlineState } from "../../components/ui/InlineState";
import { SButton } from "../../components/ui/SButton";
import { useAuth } from "../../auth/AuthContext";
import { localizeError } from "../../i18n/errors";
import type {
  AdminPermission,
  AdminRole,
  AdminRolesResponse,
} from "./admin-roles.types";
import {
  fallbackPermissionIcon,
  fallbackRoleIcon,
  permissionIcons,
  roleIcons,
} from "./role-icons";
import searchIcon from "../../assets/admin-roles/search.svg";
import closeIcon from "../../assets/admin-roles/close.svg";
import chevronIcon from "../../assets/admin-roles/chevron.svg";
import "../../styles/admin-roles.css";

type RoleDialog = "review" | "switch" | "discard" | "leave" | null;
const roleOrder = ["admin", "doctor", "receptionist", "patient"];
const actionOrder = ["create", "read", "update", "delete"];
const formatLabel = (value: string) =>
  value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function AdminRolesPage() {
  const { t, i18n } = useTranslation();
  const request = useAuthenticatedRequest();
  const requestRef = useRef(request);
  requestRef.current = request;
  const { user, hasPermission, refreshUser } = useAuth();
  const canRead =
    hasPermission("read", "role") && hasPermission("read", "permission");
  const canEdit = hasPermission("update", "role");
  const [data, setData] = useState<AdminRolesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [selectedId, setSelectedId] = useState("");
  const [draftIds, setDraftIds] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [expanded, setExpanded] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const [savedRoleName, setSavedRoleName] = useState<string | null>(null);
  const [syncFailed, setSyncFailed] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [writeDenied, setWriteDenied] = useState(false);
  const [dialog, setDialog] = useState<RoleDialog>(null);
  const [pendingRoleId, setPendingRoleId] = useState<string | null>(null);
  const [leaveAfterSave, setLeaveAfterSave] = useState(false);
  const [adminConfirmed, setAdminConfirmed] = useState(false);
  const returnFocus = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const selectedRoleButton = useRef<HTMLButtonElement>(null);
  const role = data?.roles.find((item) => item.id === selectedId);
  const savedIds = useMemo(() => new Set(role?.permission_ids ?? []), [role]);
  const selectedIds = useMemo(() => new Set(draftIds), [draftIds]);
  const additions = draftIds.filter((id) => !savedIds.has(id));
  const removals = [...savedIds].filter((id) => !selectedIds.has(id));
  const dirty = additions.length + removals.length > 0;
  const disabled =
    loading || saving || syncing || !canEdit || syncFailed || writeDenied;
  const blocker = useBlocker(() => canRead && (dirty || savingRef.current));
  const roleLabel = (name: string) =>
    t(`adminRoles.roleNames.${name}`, { defaultValue: formatLabel(name) });
  const resourceLabel = (name: string) =>
    t(`adminRoles.resourceNames.${name}`, {
      defaultValue: t(`interface.resources.${name}`, {
        defaultValue: formatLabel(name),
      }),
    });
  const actionLabel = (name: string) =>
    t(`interface.${name}`, { defaultValue: formatLabel(name) });
  const roleDescription = (name: string) =>
    t(`adminRoles.roleDescriptions.${name}`, {
      defaultValue: t("adminRoles.customRole"),
    });

  useBeforeUnload((event) => {
    if (dirty || savingRef.current) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  useEffect(() => {
    if (!canRead) return;
    let active = true;
    setLoading(true);
    setError(null);
    void requestRef
      .current<AdminRolesResponse>("/admin/roles")
      .then((response) => {
        if (!active) return;
        const first =
          response.roles.find((item) => item.name === "doctor") ??
          response.roles[0];
        setData(response);
        setSelectedId(first?.id ?? "");
        setDraftIds(first?.permission_ids ?? []);
        const initialGroup = response.permissions.some(
          (item) => item.resource === "booking",
        )
          ? "booking"
          : response.permissions[0]?.resource;
        setExpanded(initialGroup ? [initialGroup] : []);
      })
      .catch((cause) => {
        if (active) setError(localizeError(cause, "interface.loadRolesError"));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [canRead, revision]);

  useEffect(() => {
    if (blocker.state !== "blocked") return;
    if (savingRef.current) blocker.reset();
    else {
      returnFocus.current = document.activeElement as HTMLElement;
      setDialog("leave");
    }
  }, [blocker]);

  useEffect(() => {
    selectedRoleButton.current?.scrollIntoView?.({
      block: "nearest",
      inline: "start",
      behavior: "instant",
    });
  }, [selectedId]);

  const groups = useMemo(() => {
    const grouped = new Map<string, AdminPermission[]>();
    for (const permission of data?.permissions ?? []) {
      grouped.set(permission.resource, [
        ...(grouped.get(permission.resource) ?? []),
        permission,
      ]);
    }
    return [...grouped]
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([resource, permissions]) => ({
        resource,
        permissions: permissions.sort((left, right) => {
          const rank = (name: string) =>
            actionOrder.includes(name)
              ? actionOrder.indexOf(name)
              : actionOrder.length;
          return (
            rank(left.action) - rank(right.action) ||
            left.action.localeCompare(right.action)
          );
        }),
      }));
  }, [data]);
  const permissionsFor = (resource: string) =>
    groups.find((group) => group.resource === resource)?.permissions ?? [];
  const normalizedQuery = query.trim().toLocaleLowerCase(i18n.resolvedLanguage);
  const visibleGroups = groups.flatMap((group) => {
    if (!normalizedQuery) return [group];
    const resourceMatches = `${resourceLabel(group.resource)} ${group.resource}`
      .toLocaleLowerCase(i18n.resolvedLanguage)
      .includes(normalizedQuery);
    const permissions = resourceMatches
      ? group.permissions
      : group.permissions.filter((item) =>
          `${actionLabel(item.action)} ${item.action}`
            .toLocaleLowerCase(i18n.resolvedLanguage)
            .includes(normalizedQuery),
        );
    return permissions.length ? [{ ...group, permissions }] : [];
  });
  const roles = [...(data?.roles ?? [])].sort((left, right) => {
    const rank = (name: string) =>
      roleOrder.includes(name) ? roleOrder.indexOf(name) : roleOrder.length;
    return (
      rank(left.name) - rank(right.name) || left.name.localeCompare(right.name)
    );
  });

  function openDialog(next: RoleDialog) {
    returnFocus.current = document.activeElement as HTMLElement;
    setAdminConfirmed(false);
    setDialog(next);
  }
  function closeDialog() {
    if (savingRef.current) return;
    setDialog(null);
    setPendingRoleId(null);
    setLeaveAfterSave(false);
    if (blocker.state === "blocked") blocker.reset();
  }
  function activateRole(id: string) {
    const next = data?.roles.find((item) => item.id === id);
    if (!next) return;
    setSelectedId(id);
    setDraftIds(next.permission_ids);
    setQuery("");
    setError(null);
    setSavedRoleName(null);
  }
  function selectRole(id: string) {
    if (savingRef.current || id === selectedId) return;
    if (dirty) {
      setPendingRoleId(id);
      openDialog("switch");
    } else activateRole(id);
  }
  function changePermissions(ids: string[], checked: boolean) {
    if (disabled) return;
    setDraftIds((current) =>
      checked
        ? [...new Set([...current, ...ids])]
        : current.filter((id) => !ids.includes(id)),
    );
    setSavedRoleName(null);
    setError(null);
  }
  function discard() {
    if (dialog === "switch" && pendingRoleId) activateRole(pendingRoleId);
    else setDraftIds(role?.permission_ids ?? []);
    setError(null);
    setDialog(null);
    setPendingRoleId(null);
    if (dialog === "leave" && blocker.state === "blocked") blocker.proceed();
  }
  async function retryAccess() {
    setSyncing(true);
    try {
      await refreshUser();
      setSyncFailed(false);
      setWriteDenied(false);
    } catch {
      setSyncFailed(true);
    } finally {
      setSyncing(false);
    }
  }
  async function save() {
    if (
      !role ||
      disabled ||
      !dirty ||
      savingRef.current ||
      (role.name === "admin" && !adminConfirmed)
    )
      return;
    savingRef.current = true;
    setSaving(true);
    setError(null);
    setSavedRoleName(null);
    try {
      const updated = await request<AdminRole>(
        `/admin/roles/${role.id}/permissions`,
        {
          method: "PATCH",
          body: JSON.stringify({ permission_ids: draftIds }),
        },
      );
      setData((current) =>
        current
          ? {
              ...current,
              roles: current.roles.map((item) =>
                item.id === updated.id ? updated : item,
              ),
            }
          : current,
      );
      setDraftIds(updated.permission_ids);
      setSavedRoleName(updated.name);
      setDialog(null);
      if (user?.roles.some((name) => name === updated.name)) {
        try {
          await refreshUser();
        } catch {
          setSyncFailed(true);
        }
      }
      if (pendingRoleId) {
        const next = data?.roles.find((item) => item.id === pendingRoleId);
        if (next) {
          setSelectedId(next.id);
          setDraftIds(next.permission_ids);
          setQuery("");
        }
      }
      setPendingRoleId(null);
      if (leaveAfterSave && blocker.state === "blocked") blocker.proceed();
      setLeaveAfterSave(false);
    } catch (cause) {
      setError(localizeError(cause, "interface.updateRolesError"));
      if (cause instanceof ApiError && cause.status === 403)
        setWriteDenied(true);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  const permissionName = (id: string) => {
    const permission = data?.permissions.find((item) => item.id === id);
    return permission
      ? `${resourceLabel(permission.resource)} · ${actionLabel(permission.action)}`
      : id;
  };
  const dialogTitle =
    dialog === "review"
      ? "reviewTitle"
      : dialog === "discard"
        ? "discardTitle"
        : dialog === "leave"
          ? "leaveTitle"
          : "switchTitle";
  const changes: [string, string[]][] = [
    ["additions", additions],
    ["removals", removals],
  ];

  if (!canRead) return <InlineState type="403" />;
  return (
    <section
      className="admin-roles-page admin-controls"
      aria-labelledby="admin-roles-title"
    >
      <header className="roles-page-heading">
        <h1 id="admin-roles-title" ref={heading} tabIndex={-1}>
          {t("adminRoles.title")}
        </h1>
        <p>{t("adminRoles.subtitle")}</p>
      </header>
      {savedRoleName && (
        <p className="roles-feedback roles-feedback-success" role="status">
          {t("interface.permissionsUpdated", {
            role: roleLabel(savedRoleName),
          })}
        </p>
      )}
      {(syncFailed || writeDenied) && (
        <div className="roles-feedback roles-feedback-error" role="alert">
          <p>
            {t(
              syncFailed
                ? "interface.permissionsRefreshError"
                : "adminRoles.accessChanged",
            )}
          </p>
          <SButton
            variant="secondary"
            loading={syncing}
            onClick={() => void retryAccess()}
          >
            {t("adminRoles.reloadAccess")}
          </SButton>
        </div>
      )}
      {loading && !data ? (
        <InlineState type="loading" />
      ) : error && !data ? (
        <InlineState
          type="error"
          title={t("interface.loadRolesError")}
          message={error}
          action={{
            label: t("common.retry"),
            onClick: () => setRevision((value) => value + 1),
          }}
        />
      ) : !data?.roles.length || !data.permissions.length ? (
        <InlineState
          type="empty"
          density="compact"
          title={t("adminRoles.emptyTitle")}
          message={t("adminRoles.emptyHint")}
        />
      ) : (
        <div className="roles-workspace">
          <nav
            className="roles-directory"
            aria-label={t("adminRoles.applicationRoles")}
          >
            <h2>{t("adminRoles.applicationRoles")}</h2>
            <div className="roles-directory-list">
              {roles.map((item) => (
                <button
                  type="button"
                  key={item.id}
                  className="roles-role-card"
                  ref={item.id === selectedId ? selectedRoleButton : undefined}
                  aria-label={roleLabel(item.name)}
                  aria-pressed={item.id === selectedId}
                  disabled={saving}
                  onClick={() => selectRole(item.id)}
                >
                  <span className="roles-role-name">
                    <img
                      src={roleIcons[item.name] ?? fallbackRoleIcon}
                      alt=""
                      width={20}
                      height={20}
                    />
                    <strong>{roleLabel(item.name)}</strong>
                  </span>
                  <span>{roleDescription(item.name)}</span>
                </button>
              ))}
            </div>
            <p className="roles-membership-note">
              {t("adminRoles.membershipNote")}
            </p>
          </nav>
          {role && (
            <div
              className="roles-editor"
              aria-label={t("adminRoles.editorLabel", {
                role: roleLabel(role.name),
              })}
              aria-busy={saving}
            >
              <div className="roles-editor-intro">
                <div className="roles-editor-heading">
                  <h2>
                    <img
                      src={roleIcons[role.name] ?? fallbackRoleIcon}
                      alt=""
                      width={20}
                      height={20}
                    />
                    {roleLabel(role.name)}
                  </h2>
                  <span>
                    {t("adminRoles.assignedCount", {
                      count: role.permission_ids.length,
                    })}
                  </span>
                </div>
                <p>{roleDescription(role.name)}</p>
                <p className="roles-definition-note">
                  {t("adminRoles.definitionNote", {
                    role: roleLabel(role.name),
                  })}
                </p>
                {role.name === "admin" && (
                  <p className="roles-admin-warning">
                    {t("adminRoles.adminWarning")}
                  </p>
                )}
                {(!canEdit || writeDenied) && (
                  <p className="roles-readonly" role="note">
                    {t("adminRoles.readOnly")}
                  </p>
                )}
                <div className="roles-search">
                  <img src={searchIcon} alt="" width={19} height={19} />
                  <input
                    type="search"
                    aria-label={t("adminRoles.searchLabel")}
                    placeholder={t("adminRoles.searchPlaceholder")}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    disabled={saving}
                  />
                  {query && (
                    <button
                      type="button"
                      className="roles-icon-button"
                      onClick={() => setQuery("")}
                      aria-label={t("adminRoles.clearSearch")}
                    >
                      <img src={closeIcon} alt="" width={20} height={20} />
                    </button>
                  )}
                </div>
              </div>
              <div
                className="roles-permissions-scroll"
                tabIndex={0}
                role="region"
                aria-label={t("adminRoles.permissionGroups")}
              >
                {visibleGroups.length ? (
                  <Accordion.Root
                    type="multiple"
                    value={
                      normalizedQuery
                        ? visibleGroups.map((item) => item.resource)
                        : expanded
                    }
                    onValueChange={setExpanded}
                  >
                    {visibleGroups.map((group) => (
                      <Accordion.Item
                        key={group.resource}
                        value={group.resource}
                        className="roles-permission-group"
                      >
                        <Accordion.Header className="roles-group-heading">
                          <Accordion.Trigger className="roles-group-trigger">
                            <img
                              src={
                                permissionIcons[group.resource] ??
                                fallbackPermissionIcon
                              }
                              alt=""
                              width={18}
                              height={18}
                            />
                            <strong>{resourceLabel(group.resource)}</strong>
                            <span>
                              {t("adminRoles.groupCount", {
                                selected: permissionsFor(group.resource).filter(
                                  (item) => selectedIds.has(item.id),
                                ).length,
                                total: permissionsFor(group.resource).length,
                              })}
                            </span>
                            <img
                              className="roles-group-chevron"
                              src={chevronIcon}
                              alt=""
                              width={20}
                              height={20}
                            />
                          </Accordion.Trigger>
                        </Accordion.Header>
                        <Accordion.Content className="roles-group-content">
                          <div className="roles-group-actions">
                            <button
                              type="button"
                              disabled={
                                disabled ||
                                permissionsFor(group.resource).every((item) =>
                                  selectedIds.has(item.id),
                                )
                              }
                              aria-label={t("adminRoles.selectGroup", {
                                resource: resourceLabel(group.resource),
                              })}
                              onClick={() =>
                                changePermissions(
                                  permissionsFor(group.resource).map(
                                    (item) => item.id,
                                  ),
                                  true,
                                )
                              }
                            >
                              {t("adminRoles.selectAll")}
                            </button>
                            <button
                              type="button"
                              disabled={
                                disabled ||
                                permissionsFor(group.resource).every(
                                  (item) => !selectedIds.has(item.id),
                                )
                              }
                              aria-label={t("adminRoles.clearGroup", {
                                resource: resourceLabel(group.resource),
                              })}
                              onClick={() =>
                                changePermissions(
                                  permissionsFor(group.resource).map(
                                    (item) => item.id,
                                  ),
                                  false,
                                )
                              }
                            >
                              {t("adminRoles.clear")}
                            </button>
                          </div>
                          {group.permissions.map((permission) => (
                            <label
                              className="roles-permission"
                              key={permission.id}
                            >
                              <input
                                type="checkbox"
                                checked={selectedIds.has(permission.id)}
                                aria-label={`${roleLabel(role.name)}: ${actionLabel(permission.action)} ${resourceLabel(permission.resource)}`}
                                disabled={disabled}
                                onChange={(event) =>
                                  changePermissions(
                                    [permission.id],
                                    event.target.checked,
                                  )
                                }
                              />
                              <span>{actionLabel(permission.action)}</span>
                            </label>
                          ))}
                        </Accordion.Content>
                      </Accordion.Item>
                    ))}
                  </Accordion.Root>
                ) : (
                  <InlineState
                    type="empty"
                    density="compact"
                    title={t("adminRoles.noMatches")}
                    message={t("adminRoles.noMatchesHint")}
                    action={{
                      label: t("adminRoles.clearSearch"),
                      onClick: () => setQuery(""),
                    }}
                  />
                )}
              </div>
              <footer className="roles-editor-footer">
                <p aria-live="polite">
                  {saving
                    ? t("adminRoles.saving")
                    : dirty
                      ? t("adminRoles.changeCount", {
                          count: additions.length + removals.length,
                        })
                      : t("adminRoles.guidance")}
                </p>
                {(dirty || saving) && (
                  <div className="roles-footer-actions">
                    <SButton
                      variant="secondary"
                      disabled={!dirty || saving}
                      onClick={() => openDialog("discard")}
                    >
                      {t("adminRoles.discard")}
                    </SButton>
                    <SButton
                      disabled={!dirty || disabled}
                      onClick={() => openDialog("review")}
                    >
                      {t("adminRoles.reviewChanges")}
                    </SButton>
                  </div>
                )}
              </footer>
            </div>
          )}
        </div>
      )}
      <Dialog.Root
        open={dialog !== null}
        onOpenChange={(open) => {
          if (!open) closeDialog();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="roles-dialog-overlay" />
          <Dialog.Content
            className={`doctor-theme admin-controls roles-dialog${dialog === "review" ? " roles-review-dialog" : ""}`}
            dir={i18n.dir()}
            onEscapeKeyDown={(event) => {
              if (saving) event.preventDefault();
            }}
            onPointerDownOutside={(event) => {
              if (saving) event.preventDefault();
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const target = returnFocus.current;
              if (
                target &&
                document.contains(target) &&
                !target.matches(":disabled")
              )
                target.focus();
              else heading.current?.focus();
            }}
          >
            <header className="roles-dialog-heading">
              <Dialog.Title>{t(`adminRoles.${dialogTitle}`)}</Dialog.Title>
              <button
                type="button"
                className="roles-icon-button"
                aria-label={t("common.close")}
                disabled={saving}
                onClick={closeDialog}
              >
                <img src={closeIcon} alt="" width={20} height={20} />
              </button>
            </header>
            {dialog === "review" ? (
              <>
                <p className="roles-review-context">
                  {t("adminRoles.applicationRole")}{" "}
                  <strong>{role && roleLabel(role.name)}</strong>
                </p>
                <Dialog.Description>
                  {t("adminRoles.affectsAllUsers")}
                </Dialog.Description>
                <div className="roles-changes-list">
                  {changes.map(([label, ids]) => (
                    <section
                      className={label === "removals" ? "roles-removals" : ""}
                      key={label}
                    >
                      <h3>{t(`adminRoles.${label}`)}</h3>
                      {ids.length ? (
                        <ul>
                          {ids.map((id) => (
                            <li key={id}>{permissionName(id)}</li>
                          ))}
                        </ul>
                      ) : (
                        <p>{t("adminRoles.none")}</p>
                      )}
                    </section>
                  ))}
                </div>
                {role?.name === "admin" && (
                  <div className="roles-admin-confirmation">
                    <p>{t("adminRoles.adminConfirmationHint")}</p>
                    <label className="roles-permission">
                      <input
                        type="checkbox"
                        checked={adminConfirmed}
                        disabled={saving}
                        onChange={(event) =>
                          setAdminConfirmed(event.target.checked)
                        }
                      />
                      <span>{t("adminRoles.confirmAdmin")}</span>
                    </label>
                  </div>
                )}
                {error && (
                  <p
                    className="roles-feedback roles-feedback-error"
                    role="alert"
                  >
                    {error}
                  </p>
                )}
                <footer>
                  <SButton
                    variant="secondary"
                    disabled={saving}
                    onClick={closeDialog}
                  >
                    {t("account.actions.cancel")}
                  </SButton>
                  <SButton
                    loading={saving}
                    disabled={
                      !dirty ||
                      disabled ||
                      (role?.name === "admin" && !adminConfirmed)
                    }
                    onClick={() => void save()}
                  >
                    {saving
                      ? t("adminRoles.saving")
                      : t("adminRoles.saveChanges")}
                  </SButton>
                </footer>
              </>
            ) : (
              <>
                <Dialog.Description>
                  {t(
                    dialog === "discard"
                      ? "adminRoles.discardHint"
                      : "adminRoles.switchHint",
                  )}
                </Dialog.Description>
                <footer>
                  <SButton variant="secondary" onClick={closeDialog}>
                    {t(
                      dialog === "discard"
                        ? "account.actions.cancel"
                        : "adminRoles.stay",
                    )}
                  </SButton>
                  <SButton
                    variant={dialog === "discard" ? "primary" : "secondary"}
                    onClick={discard}
                  >
                    {t("adminRoles.discardChanges")}
                  </SButton>
                  {dialog !== "discard" && (
                    <SButton
                      disabled={disabled}
                      onClick={() => {
                        setLeaveAfterSave(dialog === "leave");
                        setAdminConfirmed(false);
                        setDialog("review");
                      }}
                    >
                      {t("adminRoles.saveChanges")}
                    </SButton>
                  )}
                </footer>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
}

