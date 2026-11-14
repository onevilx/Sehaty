import { useEffect, useState } from "react";

import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { InlineState } from "../../components/ui/InlineState";
import type {
  AdminRole,
  AdminRolesResponse,
} from "./admin-roles.types";

function formatLabel(value: string): string {
  return value
    .replaceAll("_", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function AdminRolesPage() {
  const authenticatedRequest = useAuthenticatedRequest();

  const [data, setData] = useState<AdminRolesResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [savingRoleId, setSavingRoleId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadRoles() {
      setIsLoading(true);
      setErrorMessage(null);

      try {
        const response = await authenticatedRequest<AdminRolesResponse>(
          "/admin/roles",
        );

        if (active) {
          setData(response);
        }
      } catch (error) {
        if (!active) {
          return;
        }

        setErrorMessage(getErrorMessage(error, "Unable to load roles."));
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
  }, [authenticatedRequest]);

  async function togglePermission(role: AdminRole, permissionId: string) {
    if (savingRoleId || !data) {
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
                currentRole.id === updatedRole.id
                  ? updatedRole
                  : currentRole,
              ),
            }
          : current,
      );
      setSuccessMessage(
        `${formatLabel(role.name)} permissions updated successfully.`,
      );
    } catch (error) {
      setErrorMessage(
        getErrorMessage(error, "Unable to update role permissions."),
      );
    } finally {
      setSavingRoleId(null);
    }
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
        <div className="k">Admin · Roles</div>

        <h1 style={{ fontSize: "22px", margin: 0 }}>
          Roles and permissions
        </h1>

        <p className="mut" style={{ marginBottom: 0 }}>
          Enable or disable access for each application role.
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

      {data?.permissions.length === 0 ? (
        <InlineState
          type="empty"
          title="No permissions found"
          message="Seed the RBAC permissions before managing roles."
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
                <th style={headerStyle}>Permission</th>

                {data?.roles.map((role) => (
                  <th key={role.id} style={centeredHeaderStyle}>
                    {formatLabel(role.name)}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>
              {data?.permissions.map((permission) => (
                <tr key={permission.id}>
                  <td style={cellStyle}>
                    <strong>{formatLabel(permission.resource)}</strong>
                    <span className="mut" style={{ marginInlineStart: "8px" }}>
                      {formatLabel(permission.action)}
                    </span>
                  </td>

                  {data.roles.map((role) => {
                    const checked = role.permission_ids.includes(permission.id);
                    const label = `${formatLabel(role.name)}: ${formatLabel(
                      permission.action,
                    )} ${formatLabel(permission.resource)}`;

                    return (
                      <td key={role.id} style={centeredCellStyle}>
                        <input
                          type="checkbox"
                          aria-label={label}
                          checked={checked}
                          disabled={savingRoleId !== null}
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
          Saving permission change…
        </p>
      )}
    </div>
  );
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError || error instanceof Error) {
    return error.message;
  }

  return fallback;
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
