import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { InlineState } from "../../components/ui/InlineState";
import { SButton } from "../../components/ui/SButton";
import { localizeError } from "../../i18n/errors";
import type { AdminRolesResponse } from "./admin-roles.types";
import type { AdminUserDetail } from "./admin-users.types";

interface AdminUserRolesEditorProps {
  user: AdminUserDetail;
  onSaved: (updatedUser: AdminUserDetail) => void;
}
export default function AdminUserRolesEditor({
  user,
  onSaved,
}: AdminUserRolesEditorProps) {
  const { t } = useTranslation();
  const request = useAuthenticatedRequest();
  const [roles, setRoles] = useState<AdminRolesResponse["roles"]>([]);
  const [selectedNames, setSelectedNames] = useState<string[]>([...user.roles]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSelectedNames([...user.roles]);
  }, [user.id, user.roles]);
  useEffect(() => {
    let active = true;

    async function loadRoles() {
      setIsLoading(true);
      setLoadError(null);
      try {
        const response = await request<AdminRolesResponse>("/admin/roles");
        if (active) {
          setRoles(response.roles);
        }
      } catch (error) {
        if (active) {
          setLoadError(localizeError(error, "interface.loadRolesError"));
        }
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
  }, [request]);
  const selectedRoleIds = roles
    .filter((role) => selectedNames.includes(role.name))
    .map((role) => role.id);
  const validSelection =
    selectedNames.length > 0 && selectedRoleIds.length === selectedNames.length;
  const hasChanges =
    selectedNames.length !== user.roles.length ||
    selectedNames.some((name) => !user.roles.some((role) => role === name));

  function toggleRole(name: string, checked: boolean) {
    setSelectedNames((current) =>
      checked ? [...current, name] : current.filter((role) => role !== name),
    );
    setSaved(false);
    setSaveError(null);
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving || !validSelection || !hasChanges) {
      return;
    }
    setIsSaving(true);
    setSaveError(null);
    setSaved(false);
    let updatedUser: AdminUserDetail;
    try {
      updatedUser = await request<AdminUserDetail>(
        `/admin/users/${user.id}/roles`,
        {
          method: "PATCH",
          body: JSON.stringify({
            role_ids: selectedRoleIds,
          }),
        },
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        setSaveError(t("interface.apiErrors.forbidden"));
      } else if (
        error instanceof ApiError &&
        error.status === 409 &&
        error.message === "Cannot remove the final application admin"
      ) {
        setSaveError(t("interface.userRoleEditor.lastAdmin"));
      } else {
        setSaveError(
          localizeError(error, "interface.userRoleEditor.saveError"),
        );
      }
      return;
    } finally {
      setIsSaving(false);
    }
    onSaved(updatedUser);
    setSaved(true);
  }
  if (isLoading) {
    return <InlineState type="loading" />;
  }
  if (loadError) {
    return <InlineState type="error" message={loadError} />;
  }
  if (roles.length === 0) {
    return (
      <InlineState type="empty" density="compact" title={t("interface.userRoleEditor.empty")} />
    );
  }
  return (
    <form onSubmit={submit} style={{ marginTop: "24px" }}>
      <fieldset
        disabled={isSaving}
        style={{
          border: "1px solid var(--color-divider)",
          padding: "16px",
          margin: "0 0 12px",
        }}
      >
        <legend>{t("interface.userRoleEditor.title")}</legend>

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "16px",
          }}
        >
          {roles.map((role) => (
            <label
              key={role.id}
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <input
                type="checkbox"
                checked={selectedNames.includes(role.name)}
                onChange={(event) => {
                  toggleRole(role.name, event.target.checked);
                }}
              />

              {t(`shell.roles.${role.name}`, {
                defaultValue: role.name,
              })}
            </label>
          ))}
        </div>
      </fieldset>
      {selectedNames.length === 0 && (
        <p role="alert">{t("interface.userRoleEditor.choose")}</p>
      )}
      {saveError && <p role="alert">{saveError}</p>}
      {saved && <p role="status">{t("interface.userRoleEditor.saved")}</p>}
      <SButton
        type="submit"
        loading={isSaving}
        disabled={!validSelection || !hasChanges}
      >
        {t("interface.userRoleEditor.save")}
      </SButton>
    </form>
  );
}

