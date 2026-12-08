import { IdentityLabel } from "../../../components/ui/IdentityAvatar";
import { useAuth } from "../../../auth/AuthContext";
import { localizeError } from "../../../i18n/errors";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useBeforeUnload, useBlocker } from "react-router";
import * as Dialog from "@radix-ui/react-dialog";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../../api/api-client";
import { useAuthenticatedRequest } from "../../../api/useAuthenticatedRequest";
import { SButton, SButtonLink } from "../../../components/ui/SButton";
import { FormField, SInput } from "../../../components/ui/FormField";
import type { StaffRole } from "../shared/clinic.types";
import type {
  AdminUserListItem,
  AdminUsersResponse,
} from "../admin-users.types";
import type { Clinic, ClinicMember } from "../shared/clinic.types";
import { StaffIcon, StaffIdentity, StaffRoleSelector } from "./StaffVisuals";
import {
  linkedResources,
  type ClinicStaffState,
  type StaffSnapshot,
} from "./useClinicStaff";

export type StaffIntent =
  | { mode: "add" }
  | { mode: "details" | "role" | "remove"; member: ClinicMember };
type Review =
  | "role"
  | "remove"
  | "linked"
  | "lastAdmin"
  | "notFound"
  | "exists"
  | "denied"
  | "request"
  | "findFailed"
  | "stale"
  | "refresh"
  | null;
export function StaffWorkspace({
  intent,
  clinic,
  directory,
  onClose,
  onSuccess,
  onOpenMember,
}: {
  intent: StaffIntent;
  clinic: Clinic;
  directory: ClinicStaffState;
  onClose: () => void;
  onSuccess: (message: string) => void;
  onOpenMember: (member: ClinicMember) => void;
}) {
  const { t, i18n } = useTranslation();
  const { hasPermission } = useAuth();
  const canAdd =
    hasPermission("create", "clinic_member") && hasPermission("read", "user");
  const canUpdate = hasPermission("update", "clinic_member");
  const canRemove = hasPermission("delete", "clinic_member");
  const request = useAuthenticatedRequest();
  const [pane, setPane] = useState(
    intent.mode === "add" ? "add" : intent.mode === "role" ? "role" : "details",
  );
  const target = intent.mode === "add" ? null : intent.member;
  const member =
    target && directory.data?.members.find((item) => item.id === target.id);
  const [email, setEmail] = useState("");
  const [account, setAccount] = useState<AdminUserListItem | null>(null);
  const [draftRole, setDraftRole] = useState<StaffRole | "">(
    (target?.staffRole as StaffRole) ?? "",
  );
  const [emailError, setEmailError] = useState(false);
  const [roleError, setRoleError] = useState(false);
  const [busy, setBusy] = useState<"lookup" | "save" | "remove" | null>(null);
  const lock = useRef(false);
  const [review, setReview] = useState<Review>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [existing, setExisting] = useState<ClinicMember | null>(null);
  const [committed, setCommitted] = useState<"add" | "role" | "remove" | null>(
    null,
  );
  const [discard, setDiscard] = useState(false);
  const origin = useRef(document.activeElement as HTMLElement | null);
  const dirty =
    pane === "add"
      ? Boolean(email || account || draftRole)
      : pane === "role" &&
        draftRole !== (member?.staffRole ?? target?.staffRole);
  const blocker = useBlocker(() => Boolean(busy || dirty));
  useBeforeUnload((event) => {
    if (busy || dirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  const writable =
    !busy &&
    !directory.loading &&
    !directory.error &&
    Boolean(directory.data) &&
    !committed;
  const user =
    pane === "add"
      ? account && {
          id: account.id,
          fullName: account.full_name,
          email: account.email,
          avatarUrl: account.avatar_url,
        }
      : (member?.user ?? target?.user);
  const resources =
    user && directory.data ? linkedResources(directory.data, user.id) : [];
  const catalog = resources.length
    ? `/admin/resources?type=DOCTOR&status=${resources[0].status}&resourceId=${encodeURIComponent(resources[0].id)}`
    : "/admin/resources?type=DOCTOR";
  function guard(
    snapshot: StaffSnapshot,
    current: ClinicMember,
    kind: "role" | "remove",
  ): Review {
    if (
      current.staffRole === "ADMIN" &&
      (kind === "remove" || draftRole !== "ADMIN") &&
      snapshot.members.filter((item) => item.staffRole === "ADMIN").length <= 1
    )
      return "lastAdmin";
    if (kind === "remove" || draftRole !== "DOCTOR") {
      if (snapshot.resources === null) {
        setErrorMessage(t("adminStaff.assignmentFailedHint"));
        return "request";
      }
      if (linkedResources(snapshot, current.user.id).length) return "linked";
    }
    return null;
  }
  function beginRemove() {
    if (!canRemove) return;
    if (!member || !directory.data) {
      setReview("stale");
      return;
    }
    setReview(guard(directory.data, member, "remove") ?? "remove");
  }
  const initialized = useRef(false);
  useEffect(() => {
    if (!initialized.current) {
      initialized.current = true;
      if (intent.mode === "remove") beginRemove();
    }
  });
  function close() {
    if (lock.current) return;
    if (dirty) setDiscard(true);
    else onClose();
  }
  function cancel() {
    if (pane === "role") {
      setPane("details");
      setDraftRole((member?.staffRole ?? target?.staffRole) as StaffRole);
      setReview(null);
    } else close();
  }
  async function findAccount() {
    if (!canAdd || lock.current) return;
    const normalized = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setEmailError(true);
      document.getElementById("staff-account-email")?.focus();
      return;
    }
    lock.current = true;
    setBusy("lookup");
    setEmailError(false);
    setAccount(null);
    setDraftRole("");
    setErrorMessage("");
    try {
      let found: AdminUserListItem | undefined;
      for (let page = 1; ; page++) {
        const query = new URLSearchParams({
          q: normalized,
          page: String(page),
          pageSize: "100",
        });
        const result = await request<AdminUsersResponse>(
          `/admin/users?${query}`,
        );
        found = result.items.find(
          (item) => item.email.toLowerCase() === normalized,
        );
        if (found || result.page * result.pageSize >= result.total) break;
      }
      if (!found) {
        setReview("notFound");
        return;
      }
      const snapshot = await directory.reload();
      if (!snapshot) {
        setErrorMessage(t("adminStaff.refreshFailed"));
        setReview("findFailed");
        return;
      }
      const duplicate = snapshot.members.find(
        (item) => item.user.id === found.id,
      );
      if (duplicate) {
        setExisting(duplicate);
        setReview("exists");
        return;
      }
      setEmail(normalized);
      setAccount(found);
    } catch (cause) {
      setReview(
        cause instanceof ApiError && [401, 403].includes(cause.status)
          ? "denied"
          : "findFailed",
      );
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }
  function reviewRole() {
    if (!canUpdate) return;
    if (!draftRole) {
      setRoleError(true);
      return;
    }
    if (!member || !directory.data) {
      setReview("stale");
      return;
    }
    setErrorMessage("");
    setReview(guard(directory.data, member, "role") ?? "role");
  }
  function success(kind: "add" | "role" | "remove") {
    onSuccess(
      t(
        `adminStaff.${kind === "add" ? "added" : kind === "role" ? "updated" : "removed"}`,
      ),
    );
  }
  async function save(kind: "add" | "role" | "remove") {
    if (
      lock.current ||
      !writable ||
      !(kind === "add" ? canAdd : kind === "role" ? canUpdate : canRemove) ||
      (kind === "add" && !account) ||
      (kind !== "remove" && !draftRole)
    )
      return;
    lock.current = true;
    setBusy(kind === "remove" ? "remove" : "save");
    setErrorMessage("");
    let didWrite = false;
    try {

      const snapshot = await directory.reload();
      if (!snapshot) {
        setErrorMessage(t("adminStaff.refreshFailed"));
        setReview("request");
        return;
      }
      if (kind === "add") {
        const duplicate = snapshot.members.find(
          (item) => item.user.id === account!.id,
        );
        if (duplicate) {
          setExisting(duplicate);
          setReview("exists");
          return;
        }
      } else {
        const current = snapshot.members.find((item) => item.id === target?.id);
        if (!current || current.staffRole !== member?.staffRole) {
          setReview("stale");
          return;
        }
        const protectedState = guard(snapshot, current, kind);
        if (protectedState) {
          setReview(protectedState);
          return;
        }
        if (kind === "role" && current.staffRole === draftRole) {
          setErrorMessage(t("adminStaff.unchanged"));
          setReview("stale");
          return;
        }
      }
      didWrite = true;
      if (kind === "add")
        await request("/clinic/members", {
          method: "POST",
          body: JSON.stringify({ email: account!.email, staffRole: draftRole }),
        });
      else
        await request(`/clinic/members/${encodeURIComponent(target!.id)}`, {
          method: kind === "remove" ? "DELETE" : "PATCH",
          ...(kind === "role"
            ? { body: JSON.stringify({ staffRole: draftRole }) }
            : {}),
        });
      setCommitted(kind);
      const refreshed = await directory.reload();
      if (refreshed) success(kind);
      else setReview("refresh");
    } catch (cause) {
      const refreshed = didWrite ? await directory.reload() : directory.data;
      setErrorMessage(localizeError(cause, "adminStaff.requestHint"));
      const code = cause instanceof ApiError ? cause.status : 0;
      if (!refreshed) setReview("refresh");
      else if ([401, 403].includes(code)) setReview("denied");
      else if (
        code === 409 &&
        /final clinic admin/i.test((cause as Error).message)
      )
        setReview("lastAdmin");
      else if (code === 409 && kind === "add") {
        const duplicate = refreshed.members.find(
          (item) => item.user.id === account?.id,
        );
        setExisting(duplicate ?? null);
        setReview(duplicate ? "exists" : "request");
      } else if (code === 404) setReview(kind === "add" ? "notFound" : "stale");
      else setReview("request");
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }
  async function retryRefresh() {
    if (lock.current) return;
    lock.current = true;
    setBusy("save");
    try {
      const refreshed = await directory.reload();
      if (refreshed) {
        if (committed) success(committed);
        else setReview(null);
      }
    } finally {
      lock.current = false;
      setBusy(null);
    }
  }
  function restoreFocus(event: Event) {
    event.preventDefault();
    if (origin.current?.isConnected) origin.current.focus();
    else
      document.querySelector<HTMLInputElement>(".staff-search input")?.focus();
  }
  const title = t(
    `adminStaff.${pane === "add" ? "addTitle" : pane === "role" ? "roleTitle" : "details"}`,
  );
  return (
    <>
      <Dialog.Root
        open
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay
            className={`staff-overlay ${review || discard || blocker.state === "blocked" ? "staff-parent-obscured" : ""}`}
          />
          <Dialog.Content
            className={`doctor-theme staff-controls ${pane === "role" ? "staff-dialog staff-role-dialog" : "staff-drawer"} ${review || discard || blocker.state === "blocked" ? "staff-parent-obscured" : ""}`}
            dir={i18n.dir()}
            onCloseAutoFocus={restoreFocus}
            onEscapeKeyDown={(event) => {
              if (busy) event.preventDefault();
            }}
            onPointerDownOutside={(event) => {
              if (busy) event.preventDefault();
            }}
          >
            <header className="staff-overlay-header">
              <Dialog.Title>{title}</Dialog.Title>
              <button
                type="button"
                className="staff-close"
                onClick={close}
                disabled={Boolean(busy)}
                aria-label={t("adminStaff.close")}
              >
                <StaffIcon name="close" />
              </button>
            </header>
            <Dialog.Description className="shell-sr-only">
              {t(pane === "add" ? "adminStaff.addHint" : "adminStaff.roleSync")}
            </Dialog.Description>
            <div className="staff-overlay-body" aria-busy={Boolean(busy)}>
              {(Boolean(directory.error) ||
                directory.data?.resources === null) &&
                !busy && (
                  <div className="staff-data-error" role="alert">
                    <p>
                      {t(
                        directory.error
                          ? "adminStaff.refreshFailed"
                          : "adminStaff.assignmentFailedHint",
                      )}
                    </p>
                    <SButton
                      variant="secondary"
                      onClick={() => void retryRefresh()}
                    >
                      {t("adminStaff.retry")}
                    </SButton>
                  </div>
                )}
              {pane === "add" ? (
                <>
                  <p>{t("adminStaff.addHint")}</p>
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void findAccount();
                    }}
                    noValidate
                    className="staff-lookup"
                  >
                    <FormField
                      label={t("adminStaff.email")}
                      htmlFor="staff-account-email"
                    >
                      <SInput
                        id="staff-account-email"
                        type="email"
                        dir="ltr"
                        autoComplete="email"
                        value={email}
                        maxLength={254}
                        placeholder={t("adminStaff.emailPlaceholder")}
                        aria-invalid={emailError || undefined}
                        aria-describedby={
                          emailError ? "staff-email-error" : undefined
                        }
                        disabled={Boolean(busy || committed) || !canAdd}
                        onChange={(event) => {
                          setEmail(event.target.value);
                          setEmailError(false);
                          setAccount(null);
                          setDraftRole("");
                        }}
                      />
                    </FormField>
                    {emailError && (
                      <p
                        id="staff-email-error"
                        className="staff-field-error"
                        role="alert"
                      >
                        {t("adminStaff.emailRequired")}
                      </p>
                    )}
                    <SButton
                      variant="secondary"
                      type="submit"
                      className="staff-find"
                      loading={busy === "lookup"}
                      disabled={Boolean(busy || committed) || !canAdd}
                      icon={<StaffIcon name="find" />}
                    >
                      {t("adminStaff.find")}
                    </SButton>
                  </form>
                  {account && (
                    <div className="staff-account-preview" role="status">
                      <StaffIdentity
                        user={{
                          id: account.id,
                          fullName: account.full_name,
                          email: account.email,
                          avatarUrl: account.avatar_url,
                        }}
                        size={48}
                      />
                    </div>
                  )}
                  <h3 className="staff-role-label">
                    {t("adminStaff.chooseRole")}
                  </h3>
                  <StaffRoleSelector
                    value={draftRole}
                    onChange={(role) => {
                      setDraftRole(role);
                      setRoleError(false);
                    }}
                    disabled={!account || !writable || !canAdd}
                    error={roleError}
                  />
                  {roleError && (
                    <p
                      id="staff-role-error"
                      className="staff-field-error"
                      role="alert"
                    >
                      {t("adminStaff.roleRequired")}
                    </p>
                  )}
                  <dl className="staff-facts staff-add-clinic">
                    <div>
                      <dt>{t("adminStaff.clinic")}</dt>
                      <dd>{clinic.name}</dd>
                    </div>
                  </dl>
                  <p>{t("adminStaff.registeredHint")}</p>
                </>
              ) : (
                <>
                  {user && (
                    <StaffIdentity
                      user={user}
                      size={pane === "role" ? 48 : 56}
                    />
                  )}
                  {!member && <p role="alert">{t("adminStaff.staleHint")}</p>}
                  {pane === "role" ? (
                    <>
                      <dl className="staff-facts">
                        <div>
                          <dt>{t("adminStaff.currentRole")}</dt>
                          <dd>
                            {t(
                              `adminStaff.roles.${member?.staffRole ?? target?.staffRole}`,
                            )}
                          </dd>
                        </div>
                      </dl>
                      <StaffRoleSelector
                        value={draftRole}
                        onChange={setDraftRole}
                        disabled={!writable || !canUpdate}
                      />
                      <p>{t("adminStaff.roleSync")}</p>
                    </>
                  ) : (
                    <>
                      <section className="staff-detail-section">
                        <h3>{t("adminStaff.membership")}</h3>
                        <dl className="staff-facts">
                          <div>
                            <dt>{t("adminStaff.role")}</dt>
                            <dd>
                              {t(
                                `adminStaff.roles.${member?.staffRole ?? target?.staffRole}`,
                              )}
                            </dd>
                          </div>
                          <div>
                            <dt>{t("adminStaff.clinic")}</dt>
                            <dd>{clinic.name}</dd>
                          </div>
                        </dl>
                        <SButtonLink
                          variant="ghost"
                          className="staff-detail-link"
                          to="/admin/users"
                        >
                          {t("adminStaff.account")}
                          <StaffIcon name="next" />
                        </SButtonLink>
                        <SButtonLink
                          variant="ghost"
                          className="staff-detail-link"
                          to="/admin/roles"
                        >
                          {t("adminStaff.permissions")}
                          <StaffIcon name="next" />
                        </SButtonLink>
                      </section>
                      {(member?.staffRole === "DOCTOR" ||
                        resources.length > 0) && (
                        <section className="staff-detail-section">
                          <h3>{t("adminStaff.doctorAssignment")}</h3>
                          {directory.data?.resources === null ? (
                            <p role="alert">
                              {t("adminStaff.assignmentFailed")}
                            </p>
                          ) : resources.length ? (
                            resources.map((resource) => (
                              <div
                                key={resource.id}
                                className="staff-assigned-resource"
                              >
                                <strong dir="auto">
                                  <IdentityLabel
                                    name={resource.name}
                                    src={resource.avatarUrl}
                                    size={28}
                                    type={resource.type}
                                  />
                                </strong>
                                <span>
                                  {t("adminStaff.assigned")} ·{" "}
                                  {t(`catalog.statusLabels.${resource.status}`)}
                                </span>
                              </div>
                            ))
                          ) : (
                            <p>{t("adminStaff.noResource")}</p>
                          )}
                          <SButtonLink to={catalog} variant="secondary">
                            {t("adminStaff.catalog")}
                            <StaffIcon name="next" />
                          </SButtonLink>
                        </section>
                      )}
                    </>
                  )}
                </>
              )}
              {busy && (
                <p className="staff-saving" role="status">
                  {t(
                    `adminStaff.${busy === "lookup" ? "finding" : busy === "remove" ? "removing" : "saving"}`,
                  )}
                </p>
              )}
            </div>
            <footer className="staff-overlay-actions">
              {pane === "details" ? (
                <>
                  <SButton
                    disabled={!writable || !canUpdate || !member}
                    onClick={() => {
                      setPane("role");
                      setDraftRole(member!.staffRole as StaffRole);
                    }}
                  >
                    {t("adminStaff.changeRole")}
                  </SButton>
                  <SButton
                    variant="ghost"
                    className="staff-danger"
                    disabled={!writable || !canRemove || !member}
                    onClick={beginRemove}
                    icon={<StaffIcon name="remove" />}
                  >
                    {t("adminStaff.remove")}
                  </SButton>
                </>
              ) : (
                <>
                  <SButton
                    variant="secondary"
                    disabled={Boolean(busy)}
                    onClick={cancel}
                  >
                    {t("adminStaff.cancel")}
                  </SButton>
                  <SButton
                    className="staff-commit"
                    loading={busy === "save"}
                    disabled={
                      !writable ||
                      !(pane === "add" ? canAdd : canUpdate) ||
                      (pane === "add" && !account) ||
                      (pane === "role" &&
                        (!member || draftRole === member.staffRole))
                    }
                    onClick={() => {
                      if (pane === "add") {
                        if (!draftRole) {
                          setRoleError(true);
                          return;
                        }
                        void save("add");
                      } else reviewRole();
                    }}
                  >
                    {t(
                      pane === "add"
                        ? "adminStaff.addStaff"
                        : "adminStaff.review",
                    )}
                  </SButton>
                </>
              )}
            </footer>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <StaffAlert
        open={Boolean(review)}
        title={t(
          `adminStaff.${review === "role" ? "confirmRole" : review === "remove" ? "removeTitle" : review === "linked" ? "linkedTitle" : review === "refresh" ? "loadFailed" : `${review}Title`}`,
        )}
        onClose={() => {
          if (!lock.current) setReview(null);
        }}
        busy={Boolean(busy)}
        className={
          review === "role" || review === "remove"
            ? "staff-confirmation"
            : review === "linked"
              ? "staff-linked-dialog"
              : ""
        }
        actions={
          <>
            {review === "lastAdmin" ? (
              <SButton onClick={() => setReview(null)}>
                {t("adminStaff.back")}
              </SButton>
            ) : (
              <>
                <SButton
                  variant="secondary"
                  disabled={Boolean(busy)}
                  onClick={() => setReview(null)}
                >
                  {t("adminStaff.cancel")}
                </SButton>
                {review === "role" || review === "remove" ? (
                  <SButton
                    className={`staff-commit ${review === "remove" ? "staff-remove-commit" : ""}`}
                    loading={Boolean(busy)}
                    disabled={
                      !writable ||
                      !(review === "remove" ? canRemove : canUpdate)
                    }
                    onClick={() => void save(review)}
                  >
                    {t(
                      review === "remove"
                        ? "adminStaff.confirmRemove"
                        : "adminStaff.save",
                    )}
                  </SButton>
                ) : review === "linked" ? (
                  <SButtonLink to={catalog}>
                    {t("adminStaff.openResource")}
                  </SButtonLink>
                ) : review === "exists" && existing ? (
                  <SButton onClick={() => onOpenMember(existing)}>
                    {t("adminStaff.details")}
                  </SButton>
                ) : review === "refresh" ? (
                  <SButton
                    loading={Boolean(busy)}
                    onClick={() => void retryRefresh()}
                  >
                    {t("adminStaff.retry")}
                  </SButton>
                ) : (
                  review !== "denied" && (
                    <SButton
                      disabled={Boolean(busy)}
                      onClick={() => {
                        setReview(null);
                        if (review === "notFound" || review === "findFailed")
                          setTimeout(
                            () =>
                              document
                                .getElementById("staff-account-email")
                                ?.focus(),
                            0,
                          );
                      }}
                    >
                      {t("adminStaff.retry")}
                    </SButton>
                  )
                )}
              </>
            )}
          </>
        }
      >
        {(review === "role" || review === "remove" || review === "linked") &&
          user && <StaffIdentity user={user} size={48} />}
        {review === "role" ? (
          <>
            <dl className="staff-facts">
              <div>
                <dt>{t("adminStaff.currentRole")}</dt>
                <dd>{t(`adminStaff.roles.${member?.staffRole}`)}</dd>
              </div>
              <div>
                <dt>{t("adminStaff.newRole")}</dt>
                <dd>{t(`adminStaff.roles.${draftRole}`)}</dd>
              </div>
            </dl>
            <p>{t("adminStaff.confirmRoleHint")}</p>
          </>
        ) : review === "remove" ? (
          <>
            <p className="staff-remove-hint">{t("adminStaff.removeHint")}</p>
            <p>{t("adminStaff.retainHint")}</p>
          </>
        ) : review === "linked" ? (
          <div className="staff-linked-warning">
            <strong>{t("adminStaff.linkedLabel")}</strong>
            <p>{t("adminStaff.linkedHint")}</p>
            {resources.map((resource) => (
              <strong key={resource.id} dir="auto">
                <IdentityLabel
                  name={resource.name}
                  src={resource.avatarUrl}
                  size={28}
                  type={resource.type}
                />
              </strong>
            ))}
          </div>
        ) : (
          <>
            {["notFound", "exists", "denied", "request", "findFailed"].includes(
              review ?? "",
            ) && <StaffIcon name="alert" />}
            <p>
              {t(
                `adminStaff.${review === "refresh" ? "refreshFailed" : `${review}Hint`}`,
              )}
            </p>
            {errorMessage && review !== "denied" && (
              <p className="staff-field-error">{errorMessage}</p>
            )}
          </>
        )}
        {busy && (
          <p role="status">
            {t(busy === "remove" ? "adminStaff.removing" : "adminStaff.saving")}
          </p>
        )}
      </StaffAlert>
      <StaffAlert
        open={discard || blocker.state === "blocked"}
        title={t(busy ? "adminStaff.busyTitle" : "adminStaff.discardTitle")}
        onClose={() => {
          setDiscard(false);
          if (blocker.state === "blocked") blocker.reset();
        }}
        actions={
          <>
            <SButton
              variant="secondary"
              onClick={() => {
                setDiscard(false);
                if (blocker.state === "blocked") blocker.reset();
              }}
            >
              {t("adminStaff.keep")}
            </SButton>
            {!busy && (
              <SButton
                onClick={() => {
                  setDiscard(false);
                  if (blocker.state === "blocked") blocker.proceed();
                  else onClose();
                }}
              >
                {t("adminStaff.discard")}
              </SButton>
            )}
          </>
        }
      >
        <p>{t(busy ? "adminStaff.busyHint" : "adminStaff.discardHint")}</p>
      </StaffAlert>
    </>
  );
}
function StaffAlert({
  open,
  title,
  children,
  actions,
  onClose,
  busy = false,
  className = "",
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  actions: ReactNode;
  onClose: () => void;
  busy?: boolean;
  className?: string;
}) {
  const { t, i18n } = useTranslation();
  const { hasPermission } = useAuth();
  const canAdd =
    hasPermission("create", "clinic_member") && hasPermission("read", "user");
  const canUpdate = hasPermission("update", "clinic_member");
  const canRemove = hasPermission("delete", "clinic_member");
  const content = useRef<HTMLDivElement>(null);
  return (
    <AlertDialog.Root
      open={open}
      onOpenChange={(value) => {
        if (!value && !busy) onClose();
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="staff-overlay staff-alert-overlay" />
        <AlertDialog.Content
          ref={content}
          onOpenAutoFocus={(event) => {
            event.preventDefault();
            content.current
              ?.querySelector<HTMLButtonElement>("button")
              ?.focus();
          }}
          className={`doctor-theme staff-controls staff-dialog staff-alert ${className}`}
          dir={i18n.dir()}
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
          }}
        >
          <header className="staff-overlay-header">
            <AlertDialog.Title>{title}</AlertDialog.Title>
            <button
              type="button"
              className="staff-close"
              disabled={busy}
              onClick={onClose}
              aria-label={t("adminStaff.close")}
            >
              <StaffIcon name="close" />
            </button>
          </header>
          <AlertDialog.Description asChild>
            <div className="staff-overlay-body">{children}</div>
          </AlertDialog.Description>
          <footer className="staff-overlay-actions">{actions}</footer>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

