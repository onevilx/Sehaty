import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useRef, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";

import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
import { SButton } from "../../components/ui/SButton";
import { localizeError } from "../../i18n/errors";
import type { AdminUserDetail } from "./admin-users.types";

interface AdminUserDeleteControlProps {
  user: AdminUserDetail;
  onDeleted: (userId: string) => void;
}

export default function AdminUserDeleteControl({
  user,
  onDeleted,
}: AdminUserDeleteControlProps) {
  const { t, i18n } = useTranslation();
  const request = useAuthenticatedRequest();
  const { user: currentUser, hasPermission } = useAuth();
  const [open, setOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const deletionLock = useRef(false);

  const allowed = Boolean(
    currentUser &&
    currentUser.id !== user.id &&
    hasPermission("delete", "user"),
  );

  async function confirmDelete() {
    if (!allowed || deletionLock.current) return;

    deletionLock.current = true;
    setIsDeleting(true);
    setErrorMessage(null);

    try {
      await request<void>(`/admin/users/${user.id}`, { method: "DELETE" });
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        setErrorMessage(t("interface.apiErrors.forbidden"));
      } else if (
        error instanceof ApiError &&
        error.status === 409 &&
        error.message === "Cannot delete the final application admin"
      ) {
        setErrorMessage(t("interface.userDeletion.lastAdmin"));
      } else if (
        error instanceof ApiError &&
        error.status === 409 &&
        [
          "User has linked clinic or workflow records and cannot be deleted",
          "User has linked records and cannot be deleted",
        ].includes(error.message)
      ) {
        setErrorMessage(t("interface.userDeletion.blocked"));
      } else if (
        error instanceof ApiError &&
        error.status === 409 &&
        error.message === "User data changed concurrently. Please retry"
      ) {
        setErrorMessage(t("interface.userDeletion.retry"));
      } else {
        setErrorMessage(localizeError(error, "interface.userDeletion.error"));
      }

      return;
    } finally {
      deletionLock.current = false;
      setIsDeleting(false);
    }

    setOpen(false);
    onDeleted(user.id);
  }

  if (!allowed) return null;

  return (
    <div style={{ marginTop: "24px" }}>
      <AlertDialog.Root
        open={open}
        onOpenChange={(nextOpen) => {
          if (deletionLock.current) return;
          setErrorMessage(null);
          setOpen(nextOpen);
        }}
      >
        <AlertDialog.Trigger asChild>
          <SButton variant="destructive">
            {t("interface.userDeletion.trigger")}
          </SButton>
        </AlertDialog.Trigger>

        <AlertDialog.Portal>
          <AlertDialog.Overlay style={overlayStyle} />
          <AlertDialog.Content
            dir={i18n.dir()}
            style={dialogStyle}
            onEscapeKeyDown={(event) => {
              if (deletionLock.current) event.preventDefault();
            }}
          >
            <AlertDialog.Title style={{ margin: "0 0 12px", fontSize: "20px" }}>
              {t("interface.userDeletion.title")}
            </AlertDialog.Title>
            <AlertDialog.Description
              style={{ margin: "0 0 20px", lineHeight: 1.6 }}
            >
              {t("interface.userDeletion.description", {
                name: user.full_name,
                email: user.email,
              })}
            </AlertDialog.Description>

            {errorMessage && <p role="alert">{errorMessage}</p>}

            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                justifyContent: "flex-end",
                gap: "8px",
              }}
            >
              <AlertDialog.Cancel asChild>
                <SButton variant="secondary" disabled={isDeleting}>
                  {t("account.actions.cancel")}
                </SButton>
              </AlertDialog.Cancel>
              <SButton
                variant="destructive"
                loading={isDeleting}
                onClick={() => void confirmDelete()}
              >
                {t("interface.userDeletion.confirm")}
              </SButton>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </div>
  );
}

const overlayStyle: CSSProperties = {
  position: "fixed",
  inset: 0,
  zIndex: 1000,
  background: "rgba(0, 0, 0, 0.45)",
};

const dialogStyle: CSSProperties = {
  position: "fixed",
  top: "50%",
  left: "50%",
  transform: "translate(-50%, -50%)",
  zIndex: 1001,
  width: "480px",
  maxWidth: "calc(100vw - 32px)",
  maxHeight: "calc(100dvh - 32px)",
  overflowY: "auto",
  boxSizing: "border-box",
  padding: "24px",
  background: "var(--color-surface)",
  color: "var(--color-text)",
  border: "1px solid var(--color-divider)",
  fontFamily: "var(--font-body)",
};

