import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
import ProfileAvatarSection from "./ProfileAvatarSection";
import { FormField, SInput } from "../../components/ui/FormField";
import { SButton } from "../../components/ui/SButton";
import "../../styles/account.css";

import type { AppLocale, AuthUser, UpdateProfileInput } from "../../auth/types";

export default function ProfilePage() {
  const { user, replaceUser } = useAuth();

  const authenticatedRequest = useAuthenticatedRequest();

  const { i18n } = useTranslation();

  const [fullName, setFullName] = useState("");

  const [locale, setLocale] = useState<AppLocale>("en");

  const [isSaving, setIsSaving] = useState(false);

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

      await i18n.changeLanguage(updatedUser.locale);

      setSuccessMessage("Profile updated successfully.");
    } catch (error) {
      if (error instanceof ApiError) {
        setErrorMessage(error.message);
      } else if (error instanceof Error) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage("Unable to update your profile.");
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section className="account-page">
      <header className="account-page-heading">
        <h1>Profile</h1>
      </header>
      <ProfileAvatarSection />

      <form
        className="account-card account-form"
        onSubmit={handleSubmit}
        aria-busy={isSaving}
      >
        <FormField label="Full name" htmlFor="profile-full-name">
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

        <FormField label="Email" htmlFor="profile-email">
          <SInput id="profile-email" type="email" value={user.email} readOnly />
        </FormField>

        <div className="account-role-field">
          <span>Roles</span>
          <p className="account-roles">
            {user.roles.map((role) => (
              <span key={role}>{role}</span>
            ))}
          </p>
        </div>

        <FormField label="Preferred language" htmlFor="profile-locale">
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
            <option value="en">English</option>

            <option value="fr">Français</option>

            <option value="ar">العربية</option>
          </select>
        </FormField>

        {errorMessage && <p role="alert">{errorMessage}</p>}

        {successMessage && <p role="status">{successMessage}</p>}

        <SButton
          type="submit"
          disabled={isSaving || !hasChanges || normalizedFullName.length < 2}
        >
          {isSaving ? "Saving..." : "Save changes"}
        </SButton>
      </form>
    </section>
  );
}
