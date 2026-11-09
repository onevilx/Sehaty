import { useEffect, useRef, useState, type ChangeEvent } from "react";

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
      setErrorMessage("Choose a JPEG, PNG, or WebP image.");

      resetSelection();
      return;
    }

    if (file.size > MAX_AVATAR_SIZE_BYTES) {
      setErrorMessage("The image must be 5 MB or smaller.");

      resetSelection();
      return;
    }

    setSelectedFile(file);
  }

  function handleError(error: unknown) {
    if (error instanceof ApiError) {
      setErrorMessage(error.message);
    } else if (error instanceof Error) {
      setErrorMessage(error.message);
    } else {
      setErrorMessage("Unable to update your avatar.");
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

      setSuccessMessage("Avatar updated successfully.");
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

      setSuccessMessage("Avatar removed successfully.");
    } catch (error) {
      handleError(error);
    } finally {
      setIsSaving(false);
    }
  }

  const displayedAvatar = previewUrl ?? user.avatar_url;

  return (
    <section className="account-card account-avatar" aria-busy={isSaving}>
      <h2>Profile picture</h2>

      <div className="account-avatar-controls">
        <SAvatar
          initials={getInitials(user.full_name)}
          src={displayedAvatar}
          alt={`${user.full_name}'s avatar`}
          size={96}
        />

        <div>
          <label htmlFor="profile-avatar">Choose a new picture</label>

          <input
            ref={inputRef}
            id="profile-avatar"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={isSaving}
            onChange={handleFileChange}
          />
        </div>
      </div>
      {selectedFile && (
        <div className="account-actions">
          <p>{selectedFile.name}</p>

          <SButton type="button" disabled={isSaving} onClick={uploadAvatar}>
            {isSaving ? "Uploading..." : "Upload avatar"}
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
            Cancel
          </SButton>
        </div>
      )}

      {!selectedFile && user.avatar_url && (
        <SButton
          variant="secondary"
          type="button"
          disabled={isSaving}
          onClick={removeAvatar}
        >
          {isSaving ? "Removing..." : "Remove avatar"}
        </SButton>
      )}

      {errorMessage && <p role="alert">{errorMessage}</p>}

      {successMessage && <p role="status">{successMessage}</p>}
    </section>
  );
}
