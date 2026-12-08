import { IdentityLabel } from "../../../components/ui/IdentityAvatar";
import { useAuth } from "../../../auth/AuthContext";
import { localizeError } from "../../../i18n/errors";
import { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../../api/api-client";
import { SButton } from "../../../components/ui/SButton";
import type { Resource, ResourceStatus } from "../shared/clinic.types";
import type { ResourceInput } from "./useResourceCatalog";
import {
  CatalogIcon,
  RESOURCE_STATUSES,
  restoreCatalogFocus,
} from "./CatalogVisuals";

export function ResourceStatusDialog({
  resource,
  onClose,
  onSave,
}: {
  resource: Resource;
  onClose: () => void;
  onSave: (id: string, input: Partial<ResourceInput>) => Promise<Resource>;
}) {
  const { t, i18n } = useTranslation();
  const { hasPermission } = useAuth();
  const canUpdate = hasPermission("update", "resource");
  const [candidate, setCandidate] = useState<ResourceStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const lock = useRef(false);
  const opener = useRef(
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  function cancel() {
    if (lock.current) return;
    if (candidate) {
      setCandidate(null);
      setError("");
    } else onClose();
  }
  async function save() {
    if (!canUpdate || !candidate || lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await onSave(resource.id, { status: candidate });
      onClose();
    } catch (cause) {
      setError(localizeError(cause, "catalog.saveFailed"));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open) cancel();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="catalog-overlay" />
        <Dialog.Content
          className={`doctor-theme catalog-confirm catalog-controls catalog-status-dialog${candidate ? " catalog-status-review" : ""}`}
          dir={i18n.dir()}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            restoreCatalogFocus(opener.current, resource.id);
          }}
        >
          <header>
            <Dialog.Title>
              {t(
                candidate
                  ? "catalog.confirmStatusTitle"
                  : "catalog.changeStatusTitle",
              )}
            </Dialog.Title>
            <button
              type="button"
              className="catalog-close"
              aria-label={t("common.close")}
              disabled={busy}
              onClick={cancel}
            >
              <CatalogIcon name="close" />
            </button>
          </header>
          <Dialog.Description className="sr-only">
            {t("catalog.statusHint")}
          </Dialog.Description>
          <strong className="catalog-review-name">
            <IdentityLabel
              name={resource.name}
              src={resource.avatarUrl}
              size={28}
              type={resource.type}
            />
          </strong>
          <dl className="catalog-review-values">
            <div>
              <dt>{t("catalog.currentStatus")}</dt>
              <dd>{t(`catalog.statusLabels.${resource.status}`)}</dd>
            </div>
            {candidate && (
              <div>
                <dt>{t("catalog.newStatus")}</dt>
                <dd>{t(`catalog.statusLabels.${candidate}`)}</dd>
              </div>
            )}
          </dl>
          {!candidate && (
            <div
              className="catalog-status-choices"
              role="group"
              aria-label={t("catalog.resourceStatus")}
            >
              {RESOURCE_STATUSES.map((status) => (
                <button
                  type="button"
                  key={status}
                  aria-pressed={status === resource.status}
                  disabled={!canUpdate}
                  onClick={() => setCandidate(status)}
                >
                  {t(`catalog.statusLabels.${status}`)}
                </button>
              ))}
            </div>
          )}
          {error && (
            <p role="alert" className="catalog-field-error">
              {error}
            </p>
          )}
          <footer>
            <SButton variant="secondary" onClick={cancel} disabled={busy}>
              {t("common.cancel")}
            </SButton>
            {candidate && (
              <SButton
                disabled={!canUpdate}
                loading={busy}
                onClick={() => void save()}
              >
                {t("catalog.changeStatus")}
              </SButton>
            )}
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

