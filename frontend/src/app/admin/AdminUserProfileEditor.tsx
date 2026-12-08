import { useEffect, useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import type { AppLocale, UpdateProfileInput } from "../../auth/types";
import { FormField, SInput } from "../../components/ui/FormField";
import { SButton } from "../../components/ui/SButton";
import { localizeError } from "../../i18n/errors";
import { LANGUAGES } from "../../i18n/languages";
import type { AdminUserDetail } from "./admin-users.types";

interface AdminUserProfileEditorProps {
  user: AdminUserDetail;
  onSaved: (updatedUser: AdminUserDetail) => void;
}

export default function AdminUserProfileEditor({
  user,
  onSaved,
}: AdminUserProfileEditorProps) {
  const { t } = useTranslation();
  const request = useAuthenticatedRequest();
  const formId = useId();

  const [fullName, setFullName] = useState(user.full_name);
  const [locale, setLocale] = useState<AppLocale>(user.locale);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setFullName(user.full_name);
    setLocale(user.locale);
  }, [user.id, user.full_name, user.locale]);

  const normalizedName = fullName.trim();

  const validName = normalizedName.length >= 2 && normalizedName.length <= 100;

  const hasChanges =
    normalizedName !== user.full_name || locale !== user.locale;

  function clearMessages() {
    setErrorMessage(null);
    setSaved(false);
  }

  function resetForm() {
    setFullName(user.full_name);
    setLocale(user.locale);
    clearMessages();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSaving || !hasChanges || !validName) {
      return;
    }

    const input: UpdateProfileInput = {};

    if (normalizedName !== user.full_name) {
      input.full_name = normalizedName;
    }

    if (locale !== user.locale) {
      input.locale = locale;
    }

    setIsSaving(true);
    clearMessages();

    let updatedUser: AdminUserDetail;

    try {
      updatedUser = await request<AdminUserDetail>(`/admin/users/${user.id}`, {
        method: "PATCH",
        body: JSON.stringify(input),
      });
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        setErrorMessage(t("interface.apiErrors.forbidden"));
      } else {
        setErrorMessage(
          localizeError(error, "interface.userProfileEditor.saveError"),
        );
      }

      return;
    } finally {
      setIsSaving(false);
    }

    onSaved(updatedUser);
    setSaved(true);
  }

  return (
    <form
      onSubmit={submit}
      aria-labelledby={`${formId}-title`}
      aria-busy={isSaving}
      style={{ marginTop: "24px" }}
    >
      <h3 id={`${formId}-title`}>{t("interface.userProfileEditor.title")}</h3>

      <fieldset
        disabled={isSaving}
        style={{
          border: 0,
          padding: 0,
          margin: 0,
          minWidth: 0,
          display: "grid",
          gap: "16px",
          maxWidth: "480px",
        }}
      >
        <FormField
          label={t("account.fields.fullName")}
          htmlFor={`${formId}-name`}
          error={
            !validName
              ? t("interface.userProfileEditor.invalidName")
              : undefined
          }
        >
          <SInput
            id={`${formId}-name`}
            name="full_name"
            value={fullName}
            required
            minLength={2}
            maxLength={100}
            aria-invalid={!validName}
            onChange={(event) => {
              setFullName(event.target.value);
              clearMessages();
            }}
          />
        </FormField>

        <FormField
          label={t("account.fields.preferredLanguage")}
          htmlFor={`${formId}-locale`}
        >
          <select
            id={`${formId}-locale`}
            name="locale"
            value={locale}
            onChange={(event) => {
              const selected = LANGUAGES.find(
                (language) => language.code === event.target.value,
              );

              if (selected) {
                setLocale(selected.code);
                clearMessages();
              }
            }}
            style={{
              width: "100%",
              padding: "8px 11px",
              border: "1px solid var(--color-divider)",
              background: "var(--color-bg)",
              color: "var(--color-text)",
              font: "inherit",
            }}
          >
            {LANGUAGES.map((language) => (
              <option key={language.code} value={language.code}>
                {language.label}
              </option>
            ))}
          </select>
        </FormField>

        {errorMessage && <p role="alert">{errorMessage}</p>}

        {saved && <p role="status">{t("interface.userProfileEditor.saved")}</p>}

        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: "8px",
          }}
        >
          <SButton
            type="submit"
            loading={isSaving}
            disabled={!hasChanges || !validName}
          >
            {t("account.actions.saveChanges")}
          </SButton>

          <SButton
            type="button"
            variant="secondary"
            disabled={!hasChanges}
            onClick={resetForm}
          >
            {t("account.actions.cancel")}
          </SButton>
        </div>
      </fieldset>
    </form>
  );
}

