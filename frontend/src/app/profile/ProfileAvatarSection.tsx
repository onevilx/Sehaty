import { localizeError } from "../../i18n/errors";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
import type { AuthUser } from "../../auth/types";
import { SAvatar } from "../../components/ui/SAvatar";
import { SButton } from "../../components/ui/SButton";
import "../../styles/account.css";

const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024;

const ALLOWED_AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];

function getInitials(fullName: string): string {
  return (
    fullName
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "U"
  );
}

export default function ProfileAvatarSection() {
  const { user, replaceUser } = useAuth();

  const { t } = useTranslation();

  const authenticatedRequest = useAuthenticatedRequest();

  const inputRef = useRef<HTMLInputElement>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [isSaving, setIsSaving] = useState(false);

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null);
      return;
    }

    const objectUrl = URL.createObjectURL(selectedFile);

    setPreviewUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [selectedFile]);

  if (!user) {
    return null;
  }

  function resetSelection() {
    setSelectedFile(null);

    if (inputRef.current) {
      inputRef.current.value = "";
    }
  }

  function clearMessages() {
    setErrorMessage(null);
    setSuccessMessage(null);
  }

  function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    clearMessages();

    if (!file) {
      resetSelection();
      return;
    }

    if (!ALLOWED_AVATAR_TYPES.includes(file.type)) {
      setErrorMessage(t("account.avatar.invalidType"));

      resetSelection();
      return;
    }

    if (file.size > MAX_AVATAR_SIZE_BYTES) {
      setErrorMessage(t("account.avatar.tooLarge"));

      resetSelection();
      return;
    }

    setSelectedFile(file);
  }

  function handleError(error: unknown) {
    if (error instanceof ApiError) {
      setErrorMessage(localizeError(error));
    } else if (error instanceof Error) {
      setErrorMessage(localizeError(error));
    } else {
      setErrorMessage(t("account.avatar.updateError"));
    }
  }

  async function uploadAvatar() {
    if (!selectedFile || isSaving) {
      return;
    }

    setIsSaving(true);
    clearMessages();

    const formData = new FormData();

    formData.append("avatar", selectedFile);

    try {
      const updatedUser = await authenticatedRequest<AuthUser>(
        "/users/me/avatar",
        {
          method: "POST",
          body: formData,
        },
      );

      replaceUser(updatedUser);
      resetSelection();

      setSuccessMessage(t("account.avatar.updated"));
    } catch (error) {
      handleError(error);
    } finally {
      setIsSaving(false);
    }
  }

  async function removeAvatar() {
    if (!user.avatar_url || isSaving) {
      return;
    }

    setIsSaving(true);
    clearMessages();

    try {
      const updatedUser = await authenticatedRequest<AuthUser>(
        "/users/me/avatar",
        {
          method: "DELETE",
        },
      );

      replaceUser(updatedUser);
      resetSelection();

      setSuccessMessage(t("account.avatar.removed"));
    } catch (error) {
      handleError(error);
    } finally {
      setIsSaving(false);
    }
  }

  const displayedAvatar = previewUrl ?? user.avatar_url;

  return (
    <section className="account-identity" aria-busy={isSaving}>
      <div className="account-identity-main">
        <SAvatar
          initials={getInitials(user.full_name)}
          src={displayedAvatar}
          alt={t("interface.avatarAlt", { name: user.full_name })}
          size={80}
          style={{
            background: "#ddec94",
            color: "#104f46",
            width: "var(--account-avatar-size, 80px)",
            height: "var(--account-avatar-size, 80px)",
            fontSize: "var(--account-avatar-font, 21.429px)",
            fontWeight: 500,
          }}
        />

        <div className="account-identity-copy">
          <strong>{user.full_name}</strong>
          <span dir="ltr">{user.email}</span>
          <div className="account-identity-roles">
            {user.roles.map((role) => (
              <span key={role}>{t(`shell.roles.${role}`, role)}</span>
            ))}
          </div>
        </div>
      </div>

      <div className="account-photo-actions">
        <label className="account-photo-button" htmlFor="profile-avatar">
          {t("account.avatar.changePhoto")}
        </label>

        <input
          ref={inputRef}
          id="profile-avatar"
          className="account-file-input"
          aria-label={t("interface.choosePicture")}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={isSaving}
          onChange={handleFileChange}
        />

        {!selectedFile && user.avatar_url && (
          <SButton
            className="account-remove-photo"
            variant="ghost"
            type="button"
            disabled={isSaving}
            onClick={removeAvatar}
          >
            {isSaving
              ? t("account.avatar.removing")
              : t("account.avatar.remove")}
          </SButton>
        )}
      </div>

      {selectedFile && (
        <div className="account-photo-selection">
          <p>{selectedFile.name}</p>

          <SButton type="button" disabled={isSaving} onClick={uploadAvatar}>
            {isSaving
              ? t("account.avatar.uploading")
              : t("account.avatar.upload")}
          </SButton>

          <SButton
            variant="secondary"
            type="button"
            disabled={isSaving}
            onClick={() => {
              resetSelection();
              clearMessages();
            }}
          >
            {t("account.actions.cancel")}
          </SButton>
        </div>
      )}

      {errorMessage && <p role="alert">{errorMessage}</p>}

      {successMessage && <p role="status">{successMessage}</p>}
    </section>
  );
}

