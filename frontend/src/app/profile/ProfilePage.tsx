import { localizeError } from "../../i18n/errors";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";

import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
import { FormField, SInput } from "../../components/ui/FormField";
import { SButton } from "../../components/ui/SButton";
import { LANGUAGES } from "../../i18n/languages";
import AccountSettingsShell from "../account/AccountSettingsShell";
import { CircleTab } from "../../circle/CircleTab";
import "../../styles/account.css";

import type { AppLocale, AuthUser, UpdateProfileInput } from "../../auth/types";

export default function ProfilePage() {
  const { user, replaceUser } = useAuth();
  const authenticatedRequest = useAuthenticatedRequest();
  const { i18n, t } = useTranslation();
  const [searchParams] = useSearchParams();
  const isPreferences = searchParams.get("section") === "preferences";
  const isCircle = searchParams.get("section") === "circle";

  const [fullName, setFullName] = useState("");
  const [locale, setLocale] = useState<AppLocale>("en");
  const [isSaving, setIsSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      return;
    }

    setFullName(user.full_name);
    setLocale(user.locale);
  }, [user]);

  if (!user) {
    return null;
  }

  const normalizedFullName = fullName.trim();
  const hasChanges =
    normalizedFullName !== user.full_name || locale !== user.locale;

  function clearMessages() {
    setErrorMessage(null);
    setSuccessMessage(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSaving || !hasChanges || normalizedFullName.length < 2) {
      return;
    }

    setIsSaving(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    const languageChanged = locale !== user.locale;

    const input: UpdateProfileInput = {
      full_name: normalizedFullName,
      locale,
    };

    try {
      const updatedUser = await authenticatedRequest<AuthUser>("/users/me", {
        method: "PATCH",
        body: JSON.stringify(input),
      });

      replaceUser(updatedUser);
      setFullName(updatedUser.full_name);
      setLocale(updatedUser.locale);
      if (languageChanged) await i18n.changeLanguage(updatedUser.locale);
      setSuccessMessage(t("account.profile.updated"));
      setIsEditing(false);
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(localizeError(error));
      } else if (error instanceof Error) {
        setErrorMessage(localizeError(error));
      } else {
        setErrorMessage(t("account.profile.updateError"));
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <AccountSettingsShell
      activeSection={
        isCircle ? "circle" : isPreferences ? "preferences" : "profile"
      }
    >
      {isCircle ? (
        <CircleTab />
      ) : (
        <section className="account-card account-section">
          <div className="account-section-heading">
            <h2>
              {isPreferences
                ? t("account.preferences.title")
                : t("account.profile.title")}
            </h2>
            <p>
              {isPreferences
                ? t("account.preferences.description")
                : t("account.profile.description")}
            </p>
          </div>

          {isPreferences ? (
            <form
              className="account-section-controls account-edit-form"
              onSubmit={handleSubmit}
              aria-busy={isSaving}
            >
              <h3>{t("account.preferences.languageTitle")}</h3>

              <FormField
                label={t("account.fields.preferredLanguage")}
                htmlFor="profile-locale"
              >
                <select
                  className="account-input"
                  id="profile-locale"
                  name="locale"
                  value={locale}
                  disabled={isSaving}
                  onChange={(event) => {
                    setLocale(event.target.value as AppLocale);
                    clearMessages();
                  }}
                >
                  {LANGUAGES.map(({ code, label }) => (
                    <option key={code} value={code} lang={code}>
                      {label}
                    </option>
                  ))}
                </select>
              </FormField>

              <p className="account-field-help">
                {t("account.preferences.languageHelp")}
              </p>

              {errorMessage && <p role="alert">{errorMessage}</p>}
              {successMessage && <p role="status">{successMessage}</p>}

              <SButton
                type="submit"
                disabled={
                  isSaving || !hasChanges || normalizedFullName.length < 2
                }
              >
                {isSaving
                  ? t("account.actions.saving")
                  : t("account.actions.saveChanges")}
              </SButton>
            </form>
          ) : (
            <div className="account-section-controls">
              <div className="account-section-toolbar">
                <h3>{t("account.profile.accountInformation")}</h3>
                {!isEditing && (
                  <SButton
                    variant="secondary"
                    type="button"
                    onClick={() => {
                      clearMessages();
                      setIsEditing(true);
                    }}
                  >
                    {t("account.actions.editProfile")}
                  </SButton>
                )}
              </div>

              {isEditing ? (
                <form
                  className="account-edit-form"
                  noValidate
                  onSubmit={handleSubmit}
                  aria-busy={isSaving}
                >
                  <FormField
                    label={t("account.fields.fullName")}
                    htmlFor="profile-full-name"
                  >
                    <SInput
                      id="profile-full-name"
                      name="full_name"
                      type="text"
                      value={fullName}
                      minLength={2}
                      maxLength={100}
                      required
                      disabled={isSaving}
                      autoComplete="name"
                      onChange={(event) => {
                        setFullName(event.target.value);
                        clearMessages();
                      }}
                    />
                  </FormField>

                  <div className="account-form-actions">
                    <SButton
                      type="submit"
                      disabled={
                        isSaving || !hasChanges || normalizedFullName.length < 2
                      }
                    >
                      {isSaving
                        ? t("account.actions.saving")
                        : t("account.actions.saveChanges")}
                    </SButton>
                    <SButton
                      variant="secondary"
                      type="button"
                      disabled={isSaving}
                      onClick={() => {
                        setFullName(user.full_name);
                        clearMessages();
                        setIsEditing(false);
                      }}
                    >
                      {t("account.actions.cancel")}
                    </SButton>
                  </div>
                </form>
              ) : (
                <dl className="account-detail-list">
                  <div>
                    <dt>{t("account.fields.fullName")}</dt>
                    <dd>{user.full_name}</dd>
                  </div>
                  <div>
                    <dt>{t("account.fields.email")}</dt>
                    <dd>{user.email}</dd>
                    <p>{t("account.profile.emailHelp")}</p>
                  </div>
                  <div>
                    <dt>{t("account.fields.role")}</dt>
                    <dd>
                      {user.roles
                        .map((role) => t(`shell.roles.${role}`, role))
                        .join(", ")}
                    </dd>
                  </div>
                </dl>
              )}

              {errorMessage && <p role="alert">{errorMessage}</p>}
              {successMessage && <p role="status">{successMessage}</p>}
            </div>
          )}
        </section>
      )}
    </AccountSettingsShell>
  );
}

