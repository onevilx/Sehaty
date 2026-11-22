import { useTranslation } from "react-i18next";
import { localizeError } from "../../i18n/errors";
import { useEffect, useState } from "react";

import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { InlineState } from "../../components/ui/InlineState";
import { useAuth } from "../../auth/AuthContext";
import type { AdminRole, AdminRolesResponse } from "./admin-roles.types";

function formatLabel(value: string): string {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function AdminRolesPage() {
  const { t } = useTranslation();
  const roleLabel = (name: string) =>
    t(`shell.roles.${name}`, { defaultValue: formatLabel(name) });
  const actionLabel = (name: string) =>
    t(`interface.${name}`, { defaultValue: formatLabel(name) });
  const resourceLabel = (name: string) =>
    t(`interface.resources.${name}`, { defaultValue: formatLabel(name) });
  const authenticatedRequest = useAuthenticatedRequest();
  const { user, hasPermission, refreshUser } = useAuth();
  const canRead =
    hasPermission("read", "role") && hasPermission("read", "permission");
  const canEdit = hasPermission("update", "role");

  const [data, setData] = useState<AdminRolesResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [syncFailed, setSyncFailed] = useState(false);

  useEffect(() => {
    if (!canRead) return;
    let active = true;

    async function loadRoles() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const response =
          await authenticatedRequest<AdminRolesResponse>("/admin/roles");

        if (active) {
          setData(response);
        }
      } catch (error) {
        if (!active) {
          return;
        }

        setErrorMessage(localizeError(error, "interface.loadRolesError"));
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    }

    void loadRoles();

    return () => {
      active = false;
    };
  }, [authenticatedRequest, canRead]);

  async function togglePermission(role: AdminRole, permissionId: string) {
    if (savingRoleId || isLoading || !data || !canEdit || syncFailed) {
      return;
    }

    const isAssigned = role.permission_ids.includes(permissionId);
    const permissionIds = isAssigned
      ? role.permission_ids.filter((id) => id !== permissionId)
      : [...role.permission_ids, permissionId];

    setSavingRoleId(role.id);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const updatedRole = await authenticatedRequest<AdminRole>(
        `/admin/roles/${role.id}/permissions`,
        {
          method: "PATCH",
          body: JSON.stringify({
            permission_ids: permissionIds,
          }),
        },
      );

      setData((current) =>
        current
          ? {
              ...current,
              roles: current.roles.map((currentRole) =>
                currentRole.id === updatedRole.id ? updatedRole : currentRole,
              ),
            }
          : current,
      );
      setSuccessMessage(
        t("interface.permissionsUpdated", { role: roleLabel(role.name) }),
      );
      if (user?.roles.some((name) => name === updatedRole.name)) {
        try {
          await refreshUser();
        } catch {
          // The write succeeded. Do not label a failed access reload as a failed save.
          setSyncFailed(true);
        }
      }
    } catch (error) {
      setErrorMessage(localizeError(error, "interface.updateRolesError"));
    } finally {
      setSavingRoleId(null);
    }
  }

  if (!canRead) {
    return <InlineState type="403" />;
  }

  if (isLoading && !data) {
    return <InlineState type="loading" />;
  }

  if (errorMessage && !data) {
    return <InlineState type="error" message={errorMessage} />;
  }

  return (
    <div>
      <div style={{ marginBottom: "20px" }}>
        <div className="k">{t("interface.adminRoles")}</div>

        <h1 style={{ fontSize: "22px", margin: 0 }}>
          {t("interface.rolesTitle")}
        </h1>

        <p className="mut" style={{ marginBottom: 0 }}>
          {t("interface.rolesHelp")}
        </p>
      </div>

      {errorMessage && (
        <p role="alert" style={messageStyle("var(--color-danger, #b42318)")}>
          {errorMessage}
        </p>
      )}

      {successMessage && (
        <p role="status" style={messageStyle("var(--color-success, #16794b)")}>
          {successMessage}
        </p>
      )}
      {syncFailed && (
        <p role="alert">{t("interface.permissionsRefreshError")}</p>
      )}

      {data?.permissions.length === 0 ? (
        <InlineState
          type="empty"
          title={t("interface.noPermissions")}
          message={t("interface.noPermissionsHelp")}
        />
      ) : (
        <div
          style={{
            overflowX: "auto",
            background: "var(--color-surface)",
          }}
        >
          <table
            style={{
              width: "100%",
              minWidth: "680px",
              borderCollapse: "collapse",
              fontSize: "13px",
            }}
          >
            <thead>
              <tr>
                <th style={headerStyle}>{t("interface.permission")}</th>

                {data?.roles.map((role) => (
                  <th key={role.id} style={centeredHeaderStyle}>
                    {roleLabel(role.name)}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {data?.permissions.map((permission) => (
                <tr key={permission.id}>
                  <td style={cellStyle}>
                    <strong>{resourceLabel(permission.resource)}</strong>
                    <span className="mut" style={{ marginInlineStart: "8px" }}>
                      {actionLabel(permission.action)}
                    </span>
                  </td>

                  {data.roles.map((role) => {
                    const checked = role.permission_ids.includes(permission.id);
                    const label = `${roleLabel(role.name)}: ${actionLabel(permission.action)} ${resourceLabel(permission.resource)}`;

                    return (
                      <td key={role.id} style={centeredCellStyle}>
                        <input
                          type="checkbox"
                          aria-label={label}
                          checked={checked}
                          disabled={
                            isLoading ||
                            savingRoleId !== null ||
                            !canEdit ||
                            syncFailed
                          }
                          onChange={() => {
                            void togglePermission(role, permission.id);
                          }}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {savingRoleId && (
        <p className="mut" role="status">
          {t("interface.savingPermission")}
        </p>
      )}
    </div>
  );
}

function messageStyle(color: string): React.CSSProperties {
  return {
    color,
    margin: "0 0 16px",
  };
}

const headerStyle: React.CSSProperties = {
  padding: "10px 12px",
  textAlign: "start",
  borderBottom: "1px solid var(--color-divider)",
};

const centeredHeaderStyle: React.CSSProperties = {
  ...headerStyle,
  textAlign: "center",
};

const cellStyle: React.CSSProperties = {
  padding: "12px",
  borderBottom: "1px solid var(--color-divider)",
};

const centeredCellStyle: React.CSSProperties = {
  ...cellStyle,
  textAlign: "center",
};
