import { useEffect, useRef, useState } from "react";
import { useBeforeUnload, useBlocker } from "react-router";
import * as Dialog from "@radix-ui/react-dialog";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useTranslation } from "react-i18next";
import { useLoad } from "../../../hooks/useLoad";
import { useAuthenticatedRequest } from "../../../api/useAuthenticatedRequest";
import { ApiError } from "../../../api/api-client";
import { InlineState } from "../../../components/ui/InlineState";
import { SButton, SButtonLink } from "../../../components/ui/SButton";
import type { StaffRole } from "../shared/clinic.types";
import type { AdminUserDetail } from "./users.types";
import { UserAvatar, UserRoles, UsersIcon, UsersSelect } from "./UsersVisuals";

export type UserDrawerMode = "view" | "role" | "remove";
export function UserDetailsDrawer({
  userId,
  clinicId,
  mode = "view",
  onClose,
  onChanged,
}: {
  userId: string;
  clinicId?: string;
  mode?: UserDrawerMode;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t, i18n } = useTranslation();
  const request = useAuthenticatedRequest();
  const detail = useLoad<AdminUserDetail>(`/admin/users/${userId}`);
  const origin = useRef<HTMLElement | null>(
    document.activeElement as HTMLElement,
  );
  const [editing, setEditing] = useState(mode === "role");
  const [draftRole, setDraftRole] = useState<StaffRole>("DOCTOR");
  const initialized = useRef(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [review, setReview] = useState<"role" | "remove" | null>(
    mode === "remove" ? "remove" : null,
  );
  const [discard, setDiscard] = useState(false);
  const user = detail.data;
  const membership = user?.clinic_memberships.find(
    (item) => item.clinic.id === clinicId,
  );
  const dirty =
    editing &&
    Boolean(user) &&
    (!membership || draftRole !== membership.staff_role);
  const blocked = busy || dirty;
  const blocker = useBlocker(() => blocked);
  useBeforeUnload((event) => {
    if (blocked) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  useEffect(() => {
    if (user && !initialized.current) {
      setDraftRole(membership?.staff_role ?? "DOCTOR");
      initialized.current = true;
    }
  }, [user, membership]);
  function close() {
    if (lock.current) return;
    if (dirty) setDiscard(true);
    else onClose();
  }
  function editRole() {
    setDraftRole(membership?.staff_role ?? "DOCTOR");
    setEditing(true);
    setError("");
    setNotice("");
  }
  async function save(kind: "role" | "remove") {
    if (
      lock.current ||
      !user ||
      !clinicId ||
      detail.loading ||
      detail.error ||
      (kind === "remove" && !membership)
    )
      return;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    setReview(null);
    try {
      if (kind === "remove") {
        await request(`/clinic/members/${membership!.id}`, {
          method: "DELETE",
        });
      } else if (membership) {
        await request(`/clinic/members/${membership.id}`, {
          method: "PATCH",
          body: JSON.stringify({ staffRole: draftRole }),
        });
      } else {
        await request("/clinic/members", {
          method: "POST",
          body: JSON.stringify({ email: user.email, staffRole: draftRole }),
        });
      }
      setEditing(false);
      setNotice(
        t(
          kind === "remove"
            ? "adminUsers.membershipRemoved"
            : "adminUsers.clinicRoleSaved",
        ),
      );
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : t("adminUsers.staffSaveFailed"),
      );
    } finally {
      // A response can be lost after commit. Reload authoritative membership and
      // roles before another attempt, including when the mutation reports failure.
      await detail.reload();
      onChanged();
      lock.current = false;
      setBusy(false);
    }
  }
  function submitRole() {
    if (draftRole === "ADMIN" || membership?.staff_role === "ADMIN")
      setReview("role");
    else void save("role");
  }
  const disabled = busy || detail.loading || detail.error || !clinicId;
  return (
    <>
      <Dialog.Root
        open
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="users-drawer-overlay" />
          <Dialog.Content
            className="doctor-theme users-controls users-drawer"
            dir={i18n.dir()}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (origin.current?.isConnected) origin.current.focus();
              else
                document
                  .querySelector<HTMLInputElement>(".users-search input")
                  ?.focus();
            }}
            onEscapeKeyDown={(event) => {
              if (busy) event.preventDefault();
            }}
            onPointerDownOutside={(event) => {
              if (busy) event.preventDefault();
            }}
          >
            <header className="users-drawer-header">
              <Dialog.Title>{t("adminUsers.details")}</Dialog.Title>
              <button
                type="button"
                className="users-close"
                disabled={busy}
                onClick={close}
                aria-label={t("adminUsers.closeDetails")}
              >
                <UsersIcon name="close" />
              </button>
            </header>
            <Dialog.Description className="shell-sr-only">
              {t("adminUsers.detailsDescription")}
            </Dialog.Description>
            <div
              className="users-drawer-body"
              aria-busy={busy || detail.loading}
            >
              {detail.loading && !user && <InlineState type="loading" />}
              {detail.error && (
                <InlineState
                  type="error"
                  title={t("adminUsers.detailFailed")}
                  action={{
                    label: t("common.retry"),
                    onClick: () => void detail.reload(),
                  }}
                />
              )}
              {error && (
                <p role="alert" className="users-staff-error">
                  {error}
                </p>
              )}
              {notice && (
                <p role="status" className="users-staff-notice">
                  {notice}
                </p>
              )}
              {user && (
                <>
                  <div className="users-drawer-identity">
                    <UserAvatar user={user} size={62} />
                    <div>
                      <h3 dir="auto">{user.full_name}</h3>
                      <bdi>{user.email}</bdi>
                    </div>
                  </div>
                  <dl className="users-facts">
                    <div>
                      <dt>{t("adminUsers.preferredLanguage")}</dt>
                      <dd>{t(`adminUsers.language.${user.locale}`)}</dd>
                    </div>
                  </dl>
                  <section className="users-detail-section">
                    <h3>{t("adminUsers.applicationAccess")}</h3>
                    <div className="users-access-roles">
                      <UserRoles roles={user.roles} />
                    </div>
                    <p>{t("adminUsers.staffSyncHint")}</p>
                    <SButtonLink
                      to="/admin/roles"
                      variant="ghost"
                      className="users-staff-link"
                      aria-disabled={busy}
                      onClick={(event) => {
                        if (busy) event.preventDefault();
                      }}
                    >
                      {t("adminUsers.rolePermissions")}
                      <UsersIcon name="next" />
                    </SButtonLink>
                    <p>{t("adminUsers.permissionsHint")}</p>
                  </section>
                  <section className="users-detail-section">
                    <h3>{t("adminUsers.membership")}</h3>
                    <dl className="users-facts">
                      <div>
                        <dt>{t("adminUsers.membershipStatus")}</dt>
                        <dd>
                          {t(
                            !clinicId
                              ? "adminUsers.unknownMembership"
                              : membership
                                ? "adminUsers.member"
                                : "adminUsers.notMember",
                          )}
                        </dd>
                      </div>
                      {membership && (
                        <div>
                          <dt>{t("adminUsers.clinicRole")}</dt>
                          <dd>
                            {t(
                              `adminUsers.role.${membership.staff_role.toLowerCase()}`,
                            )}
                          </dd>
                        </div>
                      )}
                    </dl>
                    {editing ? (
                      <form
                        className="users-role-editor"
                        aria-label={t("adminUsers.manageClinicRole")}
                        onSubmit={(event) => {
                          event.preventDefault();
                          submitRole();
                        }}
                      >
                        <label htmlFor="users-clinic-role">
                          {t("adminUsers.clinicRole")}
                        </label>
                        <UsersSelect
                          id="users-clinic-role"
                          label={t("adminUsers.clinicRole")}
                          value={draftRole}
                          onChange={(value) => {
                            setDraftRole(value as StaffRole);
                            setError("");
                          }}
                          disabled={disabled}
                          options={["DOCTOR", "RECEPTIONIST", "ADMIN"].map(
                            (value) => ({
                              value,
                              label: t(
                                `adminUsers.role.${value.toLowerCase()}`,
                              ),
                            }),
                          )}
                        />
                        <p>
                          {t(
                            membership
                              ? "adminUsers.changeStaffHint"
                              : "adminUsers.assignStaffHint",
                          )}
                        </p>
                        <div className="users-account-actions">
                          <SButton
                            type="submit"
                            loading={busy}
                            disabled={disabled || !dirty}
                          >
                            {t("adminUsers.saveClinicRole")}
                          </SButton>
                          <SButton
                            variant="secondary"
                            disabled={busy}
                            onClick={() => {
                              setEditing(false);
                              setError("");
                            }}
                          >
                            {t("common.cancel")}
                          </SButton>
                        </div>
                      </form>
                    ) : (
                      <div className="users-membership-actions">
                        <SButton
                          variant="secondary"
                          disabled={disabled}
                          onClick={editRole}
                        >
                          {t(
                            membership
                              ? "adminUsers.manageClinicRole"
                              : "adminUsers.assignClinicRole",
                          )}
                        </SButton>
                        {membership && (
                          <SButton
                            variant="ghost"
                            className="users-delete"
                            disabled={disabled}
                            onClick={() => setReview("remove")}
                            icon={<UsersIcon name="trash" />}
                          >
                            {t("adminUsers.removeFromClinic")}
                          </SButton>
                        )}
                      </div>
                    )}
                    {membership?.staff_role === "DOCTOR" && (
                      <div className="users-resource-link">
                        <SButtonLink
                          to="/admin/resources?type=DOCTOR"
                          variant="ghost"
                          className="users-staff-link"
                          aria-disabled={busy}
                          onClick={(event) => {
                            if (busy) event.preventDefault();
                          }}
                        >
                          {t("adminUsers.doctorResources")}
                          <UsersIcon name="next" />
                        </SButtonLink>
                        <p>{t("adminUsers.resourcesHint")}</p>
                      </div>
                    )}
                  </section>
                  <section className="users-detail-section">
                    <h3>{t("adminUsers.accountActions")}</h3>
                    <div className="users-account-actions">
                      <SButton
                        variant="secondary"
                        disabled
                        title={t("adminUsers.actionsUnavailable")}
                        icon={<UsersIcon name="edit" />}
                      >
                        {t("adminUsers.editUser")}
                      </SButton>
                    </div>
                    <p>{t("adminUsers.registeredAccountsHint")}</p>
                  </section>
                </>
              )}
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <AlertDialog.Root
        open={Boolean(
          review &&
          user &&
          !detail.loading &&
          !detail.error &&
          clinicId &&
          (review !== "remove" || membership),
        )}
        onOpenChange={(open) => {
          if (!open) setReview(null);
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="users-confirm-overlay" />
          <AlertDialog.Content
            className="doctor-theme users-controls users-confirm-dialog"
            dir={i18n.dir()}
          >
            <AlertDialog.Title>
              {t(
                review === "remove"
                  ? "adminUsers.removeStaffTitle"
                  : "adminUsers.reviewAdminTitle",
              )}
            </AlertDialog.Title>
            <AlertDialog.Description>
              {t(
                review === "remove"
                  ? "adminUsers.removeStaffHint"
                  : "adminUsers.reviewAdminHint",
                {
                  name: user?.full_name,
                  role: t(`adminUsers.role.${draftRole.toLowerCase()}`),
                },
              )}
            </AlertDialog.Description>
            <div className="users-account-actions">
              <AlertDialog.Cancel asChild>
                <SButton variant="secondary">{t("common.cancel")}</SButton>
              </AlertDialog.Cancel>
              <SButton
                variant={review === "remove" ? "destructive" : "primary"}
                disabled={disabled}
                onClick={() => void save(review!)}
              >
                {t(
                  review === "remove"
                    ? "adminUsers.removeFromClinic"
                    : "adminUsers.confirmRole",
                )}
              </SButton>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
      <AlertDialog.Root
        open={discard || blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open) {
            setDiscard(false);
            if (blocker.state === "blocked") blocker.reset();
          }
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="users-confirm-overlay" />
          <AlertDialog.Content
            className="doctor-theme users-controls users-confirm-dialog"
            dir={i18n.dir()}
          >
            <AlertDialog.Title>
              {t(
                busy
                  ? "scheduleSlots.requestInProgress"
                  : "scheduleSlots.discardTitle",
              )}
            </AlertDialog.Title>
            <AlertDialog.Description>
              {t(
                busy
                  ? "scheduleSlots.waitForRequest"
                  : "scheduleSlots.discardHint",
              )}
            </AlertDialog.Description>
            <div className="users-account-actions">
              <AlertDialog.Cancel asChild>
                <SButton variant="secondary">
                  {t("scheduleSlots.keepEditing")}
                </SButton>
              </AlertDialog.Cancel>
              {!busy && (
                <SButton
                  onClick={() => {
                    setEditing(false);
                    setDiscard(false);
                    if (blocker.state === "blocked") blocker.proceed();
                    else onClose();
                  }}
                >
                  {t("scheduleSlots.discard")}
                </SButton>
              )}
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  );
}
