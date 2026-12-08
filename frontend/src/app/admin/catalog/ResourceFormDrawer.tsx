import {
  IdentityAvatar,
  IdentityLabel,
} from "../../../components/ui/IdentityAvatar";
import { useAuth } from "../../../auth/AuthContext";
import { localizeError } from "../../../i18n/errors";
import { useRef, useState, type FormEvent } from "react";
import { useBeforeUnload, useBlocker } from "react-router";
import * as Dialog from "@radix-ui/react-dialog";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../../api/api-client";
import { FormField, SInput } from "../../../components/ui/FormField";
import { SButton } from "../../../components/ui/SButton";
import type {
  ClinicMember,
  Resource,
  ResourceStatus,
} from "../shared/clinic.types";
import type { ResourceInput } from "./useResourceCatalog";
import {
  RESOURCE_STATUSES,
  CatalogIcon,
  restoreCatalogFocus,
} from "./CatalogVisuals";
import { CatalogSelect } from "./CatalogSelect";

export type CatalogEditor = {
  mode: "create" | "edit" | "status";
  resource?: Resource;
};
export function ResourceFormDrawer({
  editor,
  clinicName,
  resources,
  members,
  onClose,
  onSave,
}: {
  editor: CatalogEditor;
  clinicName: string;
  resources: Resource[];
  members: ClinicMember[];
  onClose: () => void;
  onSave: (
    id: string | undefined,
    input: Partial<ResourceInput>,
  ) => Promise<Resource>;
}) {
  const { t, i18n } = useTranslation();
  const { hasPermission } = useAuth();
  const canSave = hasPermission(
    editor.mode === "create" ? "create" : "update",
    "resource",
  );
  const initial = {
    name: editor.resource?.name ?? "",
    type: editor.resource?.type ?? ("DOCTOR" as Resource["type"]),
    duration: editor.resource ? String(editor.resource.avgServiceMin) : "",
    status: editor.resource?.status ?? ("ONLINE" as ResourceStatus),
    userId: editor.resource?.userId ?? "",
  };
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const opener = useRef(
    document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null,
  );
  const [error, setError] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [review, setReview] = useState(false);
  const [discard, setDiscard] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const blocker = useBlocker(() => dirty && !saving.current);
  useBeforeUnload((event) => {
    if (dirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  const assignedElsewhere = new Set(
    resources
      .filter((resource) => resource.id !== editor.resource?.id)
      .map((resource) => resource.userId)
      .filter(Boolean),
  );
  const eligible = members.filter(
    (member) =>
      member.staffRole === "DOCTOR" && !assignedElsewhere.has(member.user.id),
  );
  const assignmentOptions = [
    { value: "_none", label: t("scheduleSlots.unassigned") },
    ...eligible.map((member) => ({
      value: member.user.id,
      label: member.user.fullName,
      avatarUrl: member.user.avatarUrl ?? null,
    })),
  ];
  if (
    draft.userId &&
    !eligible.some((member) => member.user.id === draft.userId)
  )
    assignmentOptions.push({
      value: draft.userId,
      label: t("scheduleSlots.assignmentUnavailable"),
    });
  const creating = editor.mode === "create";
  const title = t(
    creating ? "catalog.addResourceTitle" : "catalog.editResource",
  );
  const nameError = submitted && !draft.name.trim();
  const durationError =
    submitted &&
    (!/^\d+$/.test(draft.duration) ||
      Number(draft.duration) < 1 ||
      Number(draft.duration) > 2147483647);
  function close() {
    if (saving.current) return;
    if (dirty) setDiscard(true);
    else onClose();
  }
  async function save() {
    if (!canSave || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const input: Partial<ResourceInput> = {
        name: draft.name.trim(),
        avgServiceMin: Number(draft.duration),
        ...(creating ? { type: draft.type, status: draft.status } : {}),
        ...(draft.type === "DOCTOR" ? { userId: draft.userId || null } : {}),
      };
      await onSave(editor.resource?.id, input);
      onClose();
    } catch (cause) {
      setError(localizeError(cause, "catalog.saveFailed"));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSave) return;
    setSubmitted(true);
    if (
      !draft.name.trim() ||
      !/^\d+$/.test(draft.duration) ||
      Number(draft.duration) < 1 ||
      Number(draft.duration) > 2147483647
    )
      return;
    if (creating) void save();
    else setReview(true);
  }
  return (
    <>
      <Dialog.Root
        open
        onOpenChange={(open) => {
          if (!open) close();
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay
            className="catalog-overlay"
            onPointerDown={(event) => {
              if (event.target === event.currentTarget) close();
            }}
          />
          <Dialog.Content
            className="doctor-theme catalog-drawer catalog-controls"
            dir={i18n.dir()}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              restoreCatalogFocus(opener.current, editor.resource?.id);
            }}
            onInteractOutside={(event) => {
              event.preventDefault();
            }}
          >
            <header>
              <Dialog.Title>{title}</Dialog.Title>
              <button
                type="button"
                className="catalog-close"
                aria-label={t("common.close")}
                onClick={close}
                disabled={busy}
              >
                <CatalogIcon name="close" />
              </button>
              <Dialog.Description className="sr-only">
                {clinicName} · {t("catalog.configuration")}
              </Dialog.Description>
            </header>
            <form onSubmit={submit} noValidate>
              <div className="catalog-form-body">
                {creating ? (
                  <fieldset
                    className="catalog-type-selector"
                    disabled={busy || !canSave}
                  >
                    <legend>{t("catalog.resourceType")}</legend>
                    <div>
                      {(["DOCTOR", "MACHINE"] as const).map((type) => (
                        <label
                          key={type}
                          className={
                            draft.type === type
                              ? "catalog-type-selected"
                              : undefined
                          }
                        >
                          <input
                            type="radio"
                            name="resource-type"
                            checked={draft.type === type}
                            onChange={() =>
                              setDraft((value) => ({
                                ...value,
                                type,
                                userId: "",
                              }))
                            }
                          />
                          <CatalogIcon
                            name={
                              type === "DOCTOR" ? "typeDoctor" : "typeMachine"
                            }
                          />
                          <span>
                            {t(`scheduleSlots.${type.toLowerCase()}`)}
                          </span>
                          {draft.type === type && <CatalogIcon name="check" />}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                ) : (
                  <div className="catalog-form-identity">
                    <IdentityAvatar
                      name={editor.resource?.name}
                      src={editor.resource?.avatarUrl}
                      type={draft.type}
                      size={40}
                    />
                    <div>
                      <strong>{editor.resource?.name}</strong>
                      <span>
                        {t(`scheduleSlots.${draft.type.toLowerCase()}`)}
                      </span>
                    </div>
                  </div>
                )}
                <FormField
                  label={t("catalog.resourceName")}
                  htmlFor="catalog-name"
                >
                  <SInput
                    id="catalog-name"
                    value={draft.name}
                    dir="auto"
                    disabled={busy || !canSave}
                    aria-required="true"
                    placeholder={t(
                      draft.type === "DOCTOR"
                        ? "catalog.enterDoctorName"
                        : "catalog.enterMachineName",
                    )}
                    autoComplete="off"
                    aria-invalid={Boolean(nameError)}
                    aria-describedby={
                      nameError ? "catalog-name-error" : undefined
                    }
                    onChange={(event) =>
                      setDraft((value) => ({
                        ...value,
                        name: event.target.value,
                      }))
                    }
                  />
                  {nameError && (
                    <span
                      id="catalog-name-error"
                      className="catalog-field-error"
                    >
                      {t("catalog.nameRequired")}
                    </span>
                  )}
                </FormField>
                <FormField
                  label={t("catalog.duration")}
                  htmlFor="catalog-duration"
                >
                  <SInput
                    id="catalog-duration"
                    type="number"
                    min="1"
                    max="2147483647"
                    step="1"
                    inputMode="numeric"
                    placeholder={t("catalog.enterMinutes")}
                    value={draft.duration}
                    disabled={busy || !canSave}
                    aria-required="true"
                    aria-invalid={Boolean(durationError)}
                    aria-describedby={
                      durationError ? "catalog-duration-error" : undefined
                    }
                    onChange={(event) =>
                      setDraft((value) => ({
                        ...value,
                        duration: event.target.value,
                      }))
                    }
                  />
                  {durationError && (
                    <span
                      id="catalog-duration-error"
                      className="catalog-field-error"
                    >
                      {t("catalog.durationRequired")}
                    </span>
                  )}
                </FormField>
                {creating && (
                  <FormField
                    label={t("catalog.initialStatus")}
                    htmlFor="catalog-status"
                  >
                    <CatalogSelect
                      field
                      id="catalog-status"
                      label={t("catalog.initialStatus")}
                      disabled={busy || !canSave}
                      value={draft.status}
                      options={RESOURCE_STATUSES.map((value) => ({
                        value,
                        label: t(`catalog.statusLabels.${value}`),
                      }))}
                      onChange={(value) =>
                        setDraft((previous) => ({
                          ...previous,
                          status: value as ResourceStatus,
                        }))
                      }
                    />
                  </FormField>
                )}
                {draft.type === "DOCTOR" && (
                  <FormField
                    label={t("catalog.assignedDoctorOptional")}
                    htmlFor="catalog-assignment"
                  >
                    <CatalogSelect
                      field
                      id="catalog-assignment"
                      label={t("catalog.assignedDoctorOptional")}
                      disabled={busy || !canSave}
                      value={draft.userId || "_none"}
                      options={assignmentOptions}
                      onChange={(value) =>
                        setDraft((previous) => ({
                          ...previous,
                          userId: value === "_none" ? "" : value,
                        }))
                      }
                    />
                    <p className="catalog-hint">
                      {t("catalog.chooseClinicDoctor")}
                    </p>
                    {!eligible.length && (
                      <p className="catalog-hint">{t("catalog.noEligible")}</p>
                    )}
                  </FormField>
                )}
                {error && creating && (
                  <p role="alert" className="catalog-field-error">
                    {error}
                  </p>
                )}
              </div>
              <footer>
                <SButton variant="secondary" disabled={busy} onClick={close}>
                  {t("common.cancel")}
                </SButton>
                <SButton type="submit" loading={busy} disabled={!canSave}>
                  {t(
                    creating
                      ? "catalog.createResource"
                      : "catalog.reviewChanges",
                  )}
                </SButton>
              </footer>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <AlertDialog.Root
        open={review}
        onOpenChange={(open) => {
          if (!saving.current) setReview(open);
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="catalog-overlay catalog-confirm-overlay" />
          <AlertDialog.Content
            className="doctor-theme catalog-confirm catalog-controls"
            dir={i18n.dir()}
          >
            <header>
              <AlertDialog.Title>{t("catalog.reviewTitle")}</AlertDialog.Title>
              <AlertDialog.Cancel asChild>
                <button
                  type="button"
                  className="catalog-close"
                  aria-label={t("common.close")}
                  disabled={busy || !canSave}
                >
                  <CatalogIcon name="close" />
                </button>
              </AlertDialog.Cancel>
            </header>
            <AlertDialog.Description className="sr-only">
              {t("catalog.reviewDescription")}
            </AlertDialog.Description>
            <strong className="catalog-review-name">
              <IdentityLabel
                name={draft.name.trim()}
                src={editor.resource?.avatarUrl}
                type={draft.type}
              />
            </strong>
            <dl className="catalog-review-values">
              {draft.name.trim() !== initial.name && (
                <div>
                  <dt>{t("catalog.resourceName")}</dt>
                  <dd>{draft.name.trim()}</dd>
                </div>
              )}
              <div>
                <dt>{t("catalog.serviceTimeShort")}</dt>
                <dd>
                  {new Intl.NumberFormat(
                    i18n.language.startsWith("ar")
                      ? "ar-u-nu-arab"
                      : i18n.language,
                  ).format(Number(draft.duration))}
                </dd>
              </div>
              {draft.type === "DOCTOR" && draft.userId !== initial.userId && (
                <div>
                  <dt>{t("catalog.assignedDoctorShort")}</dt>
                  <dd>
                    {
                      assignmentOptions.find(
                        (option) => option.value === (draft.userId || "_none"),
                      )?.label
                    }
                  </dd>
                </div>
              )}
            </dl>
            {error && (
              <p role="alert" className="catalog-field-error">
                {error}
              </p>
            )}
            <footer>
              <AlertDialog.Cancel asChild>
                <SButton variant="secondary" disabled={busy}>
                  {t("common.cancel")}
                </SButton>
              </AlertDialog.Cancel>
              <SButton
                disabled={!canSave}
                onClick={() => void save()}
                loading={busy}
              >
                {t("catalog.saveChanges")}
              </SButton>
            </footer>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
      <AlertDialog.Root
        open={discard || blocker.state === "blocked"}
        onOpenChange={(open) => {
          if (!open) {
            setDiscard(false);
            if (blocker.state === "blocked") blocker.reset();
          }
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="catalog-overlay catalog-confirm-overlay" />
          <AlertDialog.Content
            className="doctor-theme catalog-confirm catalog-controls"
            dir={i18n.dir()}
          >
            <header>
              <AlertDialog.Title>{t("catalog.discardTitle")}</AlertDialog.Title>
            </header>
            <AlertDialog.Description>
              {t("catalog.discardDescription")}
            </AlertDialog.Description>
            <footer>
              <AlertDialog.Cancel asChild>
                <SButton variant="secondary">
                  {t("catalog.keepEditing")}
                </SButton>
              </AlertDialog.Cancel>
              <SButton
                onClick={() => {
                  setDiscard(false);
                  if (blocker.state === "blocked") blocker.proceed();
                  else onClose();
                }}
              >
                {t("catalog.discard")}
              </SButton>
            </footer>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  );
}

