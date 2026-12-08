import { useTranslation } from "react-i18next";
import { localizeError } from "../../i18n/errors";
import { useEffect, useState } from "react";

import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { InlineState } from "../../components/ui/InlineState";
import { SAvatar } from "../../components/ui/SAvatar";
import { SButton } from "../../components/ui/SButton";
import type { AdminUserDetail } from "./admin-users.types";
import { useAuth } from "../../auth/AuthContext";
import AdminUserRolesEditor from "./AdminUserRolesEditor";
import AdminUserProfileEditor from "./AdminUserProfileEditor";
import AdminUserDeleteControl from "./AdminUserDeleteControl";

interface AdminUserDetailPanelProps {
  userId: string;
  onClose: () => void;
  onUserUpdated?: (updatedUser: AdminUserDetail) => void;
  onUserDeleted?: (userId: string) => void;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export default function AdminUserDetailPanel({
  userId,
  onClose,
  onUserUpdated,
  onUserDeleted,
}: AdminUserDetailPanelProps) {
  const { t, i18n } = useTranslation();
  const authenticatedRequest = useAuthenticatedRequest();
  const [user, setUser] = useState<AdminUserDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const { user: currentUser, hasPermission, refreshUser } = useAuth();
  const canEditProfile = hasPermission("update", "user");
  const canEditRoles =
    hasPermission("read", "role") &&
    hasPermission("read", "permission") &&
    hasPermission("update", "user") &&
    hasPermission("update", "role");

  function handleUserSaved(updatedUser: AdminUserDetail) {
    setUser(updatedUser);
    onUserUpdated?.(updatedUser);
    if (updatedUser.id === currentUser?.id) {
      if (updatedUser.locale !== currentUser.locale) {
        void i18n.changeLanguage(updatedUser.locale);
      }

      void refreshUser().catch(() => undefined);
    }
  }
  useEffect(() => {
    let active = true;

    async function loadUser() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const userResponse = await authenticatedRequest<AdminUserDetail>(
          `/admin/users/${userId}`,
        );

        if (active) {
          setUser(userResponse);
        }
      } catch (error) {
        if (!active) {
          return;
        }

        if (error instanceof ApiError) {
          setErrorMessage(localizeError(error));
        } else if (error instanceof Error) {
          setErrorMessage(localizeError(error));
        } else {
          setErrorMessage(t("interface.loadUserError"));
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadUser();

    return () => {
      active = false;
    };
  }, [authenticatedRequest, userId]);

  return (
    <section
      aria-label={t("interface.userDetails")}
      style={{
        marginTop: "20px",
        padding: "20px",
        background: "var(--color-surface)",
        border: "1px solid var(--color-divider)",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          marginBottom: "16px",
        }}
      >
        <h2
          style={{
            margin: 0,
            fontSize: "18px",
          }}
        >
          {t("interface.userDetails")}
        </h2>

        <SButton type="button" variant="secondary" onClick={onClose}>
          {t("interface.close")}
        </SButton>
      </div>

      {isLoading && <InlineState type="loading" />}

      {errorMessage && <InlineState type="error" message={errorMessage} />}

      {user && !isLoading && (
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              marginBottom: "20px",
            }}
          >
            <SAvatar
              initials={getInitials(user.full_name)}
              src={user.avatar_url}
              alt={t("interface.avatarAlt", { name: user.full_name })}
              size={48}
            />

            <div>
              <strong>{user.full_name}</strong>

              <div className="mut">{user.email}</div>
            </div>
          </div>

          <dl
            style={{
              display: "grid",
              gridTemplateColumns: "minmax(140px, 180px) 1fr",
              gap: "10px",
              margin: 0,
            }}
          >
            <dt>{t("interface.roles")}</dt>
            <dd style={valueStyle}>
              {user.roles
                .map((role) => t(`shell.roles.${role}`, { defaultValue: role }))
                .join(", ")}
            </dd>

            <dt>{t("interface.language")}</dt>
            <dd style={valueStyle}>{user.locale.toUpperCase()}</dd>

            <dt>{t("interface.twoFactor")}</dt>
            <dd style={valueStyle}>
              {t(
                user.twofa_enabled ? "interface.enabled" : "interface.disabled",
              )}
            </dd>

            <dt>{t("interface.connectedAccounts")}</dt>
            <dd style={valueStyle}>
              {user.connected_accounts.length > 0
                ? user.connected_accounts.join(", ")
                : t("interface.none")}
            </dd>

            <dt>{t("interface.membership")}</dt>
            <dd style={valueStyle}>
              {user.clinic_memberships.length > 0
                ? user.clinic_memberships
                    .map(
                      (membership) =>
                        `${membership.clinic.name} — ${t(`shell.roles.${membership.staff_role.toLowerCase()}`, { defaultValue: membership.staff_role })}`,
                    )
                    .join(", ")
                : t("interface.patientMembership")}
            </dd>

            <dt>{t("interface.created")}</dt>
            <dd style={valueStyle}>
              {new Date(user.created_at).toLocaleString(i18n.language)}
            </dd>
          </dl>
          {canEditProfile && (
            <AdminUserProfileEditor
              key={`profile-${user.id}`}
              user={user}
              onSaved={handleUserSaved}
            />
          )}

          {canEditRoles && (
            <AdminUserRolesEditor
              key={`roles-${user.id}`}
              user={user}
              onSaved={handleUserSaved}
            />
          )}

          {onUserDeleted && (
            <AdminUserDeleteControl
              key={`delete-${user.id}`}
              user={user}
              onDeleted={onUserDeleted}
            />
          )}
        </div>
      )}
    </section>
  );
}

const valueStyle: React.CSSProperties = {
  margin: 0,
  fontWeight: 600,
};

