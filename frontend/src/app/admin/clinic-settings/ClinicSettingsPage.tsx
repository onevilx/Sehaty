import { useAuth } from "../../../auth/AuthContext";
import { localizeError } from "../../../i18n/errors";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useBeforeUnload, useBlocker } from "react-router";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../../api/api-client";
import { useAdminClinic } from "../../../components/layout/AdminLayout";
import { FormField, SInput } from "../../../components/ui/FormField";
import { SButton, SButtonLink } from "../../../components/ui/SButton";
import { Skeleton } from "../../../components/ui/InlineState";
import { AdminSelect } from "../shared/AdminControls";
import { useClinicSettings } from "./useClinicSettings";
import {
  changedFields,
  timezones,
  validateClinic,
} from "./clinic-settings-form";
import { type ClinicField } from "./clinic-settings.types";
import clinicIcon from "../../../assets/admin-clinic-settings/clinic.svg";
import downIcon from "../../../assets/admin-clinic-settings/down.svg";
import closeIcon from "../../../assets/admin-clinic-settings/close.svg";
import checkIcon from "../../../assets/admin-clinic-settings/check.svg";
import toastCloseIcon from "../../../assets/admin-clinic-settings/toast-close.svg";
import "../../../styles/admin-clinic-settings.css";

export default function ClinicSettingsPage() {
  const { t, i18n } = useTranslation();
  const { hasPermission } = useAuth();
  const canUpdate = hasPermission("update", "resource");
  const adminClinic = useAdminClinic();
  const settings = useClinicSettings();
  const { saved, draft, loading, saving, problem, needsReload } = settings;
  const [errors, setErrors] = useState<Partial<Record<ClinicField, string>>>(
    {},
  );
  const [confirmTimezone, setConfirmTimezone] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [online, setOnline] = useState(() => navigator.onLine);
  const dirty = Boolean(
    saved && draft && Object.keys(changedFields(saved, draft)).length,
  );
  const blocker = useBlocker(() => saving || dirty);
  const wasSaving = useRef(false);
  useBeforeUnload((event) => {
    if (saving || dirty) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  useEffect(() => {
    const finishedSaving = wasSaving.current && !saving;
    wasSaving.current = saving;
    if (finishedSaving && blocker.state === "blocked" && !dirty)
      blocker.proceed();
  }, [blocker, saving, dirty]);
  const code = problem?.cause instanceof ApiError ? problem.cause.status : 0;
  const readOnly = !canUpdate || [401, 403, 404].includes(code);
  const disabled = loading || saving || readOnly || needsReload;
  const zones = useMemo(
    () => timezones(saved?.timezone ?? ""),
    [saved?.timezone],
  );
  function timezoneLabel(zone: string) {
    const cities: Record<string, string> = {
      "Africa/Casablanca": "casablanca",
      "Europe/Paris": "paris",
      "Europe/London": "london",
      "Asia/Dubai": "dubai",
      "Asia/Riyadh": "riyadh",
      "America/New_York": "newYork",
    };
    if (zone === "UTC") return "UTC";
    const city = cities[zone]
      ? t(`clinicSettings.${cities[zone]}`)
      : zone.split("/").pop()?.replaceAll("_", " ");
    return `${city} · ${zone}`;
  }
  function edit(field: ClinicField, value: string) {
    settings.edit(field, value);
    setErrors((previous) => ({ ...previous, [field]: undefined }));
  }
  function blur(field: ClinicField) {
    if (draft)
      setErrors((previous) => ({
        ...previous,
        [field]: validateClinic(draft)[field],
      }));
  }
  async function save() {
    if (!canUpdate) return;
    const didSave = await settings.save();
    if (didSave) {
      setConfirmTimezone(false);
      setErrors({});
      void adminClinic.reload();
    } else setConfirmTimezone(false);
  }
  function submit() {
    if (!draft || !saved || disabled || !online) return;
    const next = validateClinic(draft);
    setErrors(next);
    const first = Object.keys(next)[0];
    if (first) {
      document.getElementById(`clinic-${first}`)?.focus();
      return;
    }
    if (draft.timezone !== saved.timezone) setConfirmTimezone(true);
    else void save();
  }
  const dialog =
    blocker.state === "blocked"
      ? saving
        ? "busy"
        : "discard"
      : discard
        ? "discard"
        : confirmTimezone
          ? "timezone"
          : null;
  function dismissDialog() {
    if (saving) return;
    setDiscard(false);
    setConfirmTimezone(false);
    if (blocker.state === "blocked") blocker.reset();
  }
  function discardChanges() {
    settings.reset();
    setErrors({});
    setDiscard(false);
    setConfirmTimezone(false);
    if (blocker.state === "blocked") blocker.proceed();
  }
  const feedback = !online
    ? "offline"
    : code === 401
      ? "session"
      : code === 403
        ? "denied"
        : code === 404
          ? "notFound"
          : needsReload
            ? "reconcile"
            : problem
              ? problem.phase === "load"
                ? "load"
                : "save"
              : null;
  const initialFailure = !saved && !loading;
  const timezoneOptions = zones.map((value) => ({
    value,
    label: timezoneLabel(value),
  }));
  if (draft?.timezone && !zones.includes(draft.timezone))
    timezoneOptions.push({ value: draft.timezone, label: draft.timezone });
  const languageOptions = [
    { value: "en", label: t("clinicSettings.english") },
    { value: "fr", label: t("clinicSettings.french") },
    { value: "ar", label: t("clinicSettings.arabic") },
  ];
  if (
    draft?.defaultLanguage &&
    !languageOptions.some((item) => item.value === draft.defaultLanguage)
  )
    languageOptions.push({
      value: draft.defaultLanguage,
      label: draft.defaultLanguage,
    });
  const retry = () => {
    void settings.reload();
  };
  return (
    <section
      className="clinic-settings cs-controls"
      dir={i18n.dir()}
      aria-label={t("clinicSettings.title")}
    >
      <header className="cs-heading">
        <h1>{t("clinicSettings.title")}</h1>
        <p>{t("clinicSettings.subtitle")}</p>
      </header>
      {loading && !saved ? (
        <div
          className="cs-loading"
          role="status"
          aria-label={t("clinicSettings.loading")}
        >
          <Skeleton height="112px" />
          <div className="cs-loading-form">
            <Skeleton width="30%" height="25px" />
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} height="48px" />
            ))}
          </div>
        </div>
      ) : initialFailure ? (
        <div className="cs-load-error" role="alert">
          <h2>{t(`clinicSettings.${feedback ?? "load"}Title`)}</h2>
          <p>{t(`clinicSettings.${feedback ?? "load"}Hint`)}</p>
          {code === 401 ? (
            <SButtonLink to="/login">{t("clinicSettings.signIn")}</SButtonLink>
          ) : (
            <SButton variant="secondary" onClick={retry} disabled={!online}>
              {t("clinicSettings.retry")}
            </SButton>
          )}
        </div>
      ) : (
        saved &&
        draft && (
          <>
            <div className="cs-identity">
              <div className="cs-clinic-icon">
                <img
                  className="cs-icon"
                  data-asset="clinic"
                  src={clinicIcon}
                  alt=""
                />
              </div>
              <div className="cs-identity-copy">
                <h2 dir="auto">{saved.name}</h2>
                <p dir="auto">
                  {saved.address || t("clinicSettings.noAddress")}
                </p>
              </div>
            </div>
            <form
              className="cs-form"
              noValidate
              aria-label={t("clinicSettings.title")}
              aria-busy={saving || loading}
              onSubmit={(event) => {
                event.preventDefault();
                submit();
              }}
            >
              {feedback && (
                <div
                  className={`cs-feedback ${feedback === "denied" ? "cs-feedback-neutral" : ""}`}
                  role="alert"
                >
                  <div>
                    <strong>{t(`clinicSettings.${feedback}Title`)}</strong>
                    <p>{t(`clinicSettings.${feedback}Hint`)}</p>
                    {problem?.cause instanceof ApiError && code === 400 && (
                      <p>{localizeError(problem.cause)}</p>
                    )}
                  </div>
                  {code === 401 ? (
                    <SButtonLink to="/login" variant="ghost">
                      {t("clinicSettings.signIn")}
                    </SButtonLink>
                  ) : (
                    (needsReload || problem?.phase === "load") && (
                      <SButton
                        variant="ghost"
                        disabled={saving || loading || !online}
                        onClick={retry}
                      >
                        {t("clinicSettings.retry")}
                      </SButton>
                    )
                  )}
                </div>
              )}
              {Object.values(errors).some(Boolean) && (
                <p className="cs-validation-summary" role="alert">
                  {t("clinicSettings.validationTitle")}
                </p>
              )}
              <section
                className="cs-section cs-information"
                aria-labelledby="clinic-information-title"
              >
                <div className="cs-section-heading">
                  <h2 id="clinic-information-title">
                    {t("clinicSettings.information")}
                  </h2>
                  <p>{t("clinicSettings.informationHint")}</p>
                </div>
                <div className="cs-fields">
                  <ClinicFieldView
                    name="name"
                    label={`${t("clinicSettings.name")} *`}
                    error={errors.name}
                  >
                    <SInput
                      id="clinic-name"
                      required
                      autoComplete="organization"
                      dir="auto"
                      value={draft.name}
                      disabled={disabled}
                      onChange={(event) => edit("name", event.target.value)}
                      onBlur={() => blur("name")}
                      aria-invalid={Boolean(errors.name) || undefined}
                      aria-describedby={
                        errors.name ? "clinic-name-error" : undefined
                      }
                    />
                  </ClinicFieldView>
                  <ClinicFieldView
                    name="contactEmail"
                    label={t("clinicSettings.contactEmail")}
                    optional
                    error={errors.contactEmail}
                  >
                    <SInput
                      id="clinic-contactEmail"
                      type="email"
                      autoComplete="email"
                      dir="ltr"
                      value={draft.contactEmail}
                      disabled={disabled}
                      onChange={(event) =>
                        edit("contactEmail", event.target.value)
                      }
                      onBlur={() => blur("contactEmail")}
                      aria-invalid={Boolean(errors.contactEmail) || undefined}
                      aria-describedby={
                        errors.contactEmail
                          ? "clinic-contactEmail-error"
                          : undefined
                      }
                    />
                  </ClinicFieldView>
                  <ClinicFieldView
                    name="phone"
                    label={t("clinicSettings.phone")}
                    optional
                    error={errors.phone}
                  >
                    <SInput
                      id="clinic-phone"
                      type="tel"
                      autoComplete="tel"
                      dir="ltr"
                      value={draft.phone}
                      disabled={disabled}
                      onChange={(event) => edit("phone", event.target.value)}
                      onBlur={() => blur("phone")}
                      aria-invalid={Boolean(errors.phone) || undefined}
                      aria-describedby={
                        errors.phone ? "clinic-phone-error" : undefined
                      }
                    />
                  </ClinicFieldView>
                  <ClinicFieldView
                    name="address"
                    label={t("clinicSettings.address")}
                    optional
                  >
                    <textarea
                      id="clinic-address"
                      autoComplete="street-address"
                      dir="auto"
                      rows={2}
                      value={draft.address}
                      disabled={disabled}
                      onChange={(event) => edit("address", event.target.value)}
                    />
                  </ClinicFieldView>
                </div>
              </section>
              <section
                className="cs-section cs-regional"
                aria-labelledby="clinic-regional-title"
              >
                <div className="cs-section-heading">
                  <h2 id="clinic-regional-title">
                    {t("clinicSettings.regional")}
                  </h2>
                  <p>{t("clinicSettings.regionalHint")}</p>
                </div>
                <div className="cs-fields">
                  <ClinicFieldView
                    name="timezone"
                    label={t("clinicSettings.timezone")}
                    hint={t("clinicSettings.timezoneHint")}
                    error={errors.timezone}
                  >
                    <AdminSelect
                      id="clinic-timezone"
                      label={t("clinicSettings.timezone")}
                      value={draft.timezone}
                      onChange={(value) => edit("timezone", value)}
                      disabled={disabled}
                      options={timezoneOptions}
                      className="cs-select"
                      menuClassName="cs-controls cs-select-menu"
                      chevronIcon={
                        <img
                          data-asset="down"
                          src={downIcon}
                          className="cs-icon"
                          alt=""
                        />
                      }
                      triggerProps={{
                        "aria-invalid": Boolean(errors.timezone) || undefined,
                        "aria-describedby": errors.timezone
                          ? "clinic-timezone-error"
                          : "clinic-timezone-hint",
                      }}
                    />
                  </ClinicFieldView>
                  <ClinicFieldView
                    name="defaultLanguage"
                    label={t("clinicSettings.defaultLanguage")}
                    hint={t("clinicSettings.languageHint")}
                    error={errors.defaultLanguage}
                  >
                    <AdminSelect
                      id="clinic-defaultLanguage"
                      label={t("clinicSettings.defaultLanguage")}
                      value={draft.defaultLanguage}
                      onChange={(value) => edit("defaultLanguage", value)}
                      disabled={disabled}
                      options={languageOptions}
                      className="cs-select"
                      menuClassName="cs-controls cs-select-menu"
                      chevronIcon={
                        <img
                          data-asset="down"
                          src={downIcon}
                          className="cs-icon"
                          alt=""
                        />
                      }
                      triggerProps={{
                        "aria-invalid":
                          Boolean(errors.defaultLanguage) || undefined,
                        "aria-describedby": errors.defaultLanguage
                          ? "clinic-defaultLanguage-error"
                          : "clinic-defaultLanguage-hint",
                      }}
                    />
                  </ClinicFieldView>
                </div>
              </section>
              <footer className="cs-actions">
                <div>
                  {dirty && (
                    <span className="cs-unsaved" role="status">
                      <span aria-hidden="true" />
                      {t("clinicSettings.unsaved")}
                    </span>
                  )}
                </div>
                <div className="cs-action-buttons">
                  {dirty && (
                    <SButton
                      variant="ghost"
                      disabled={saving || loading}
                      onClick={() => setDiscard(true)}
                    >
                      {t("clinicSettings.cancel")}
                    </SButton>
                  )}
                  <SButton
                    type="submit"
                    className="cs-save"
                    disabled={!dirty || disabled || !online}
                    loading={saving}
                  >
                    {t(
                      saving ? "clinicSettings.saving" : "clinicSettings.save",
                    )}
                  </SButton>
                </div>
              </footer>
            </form>
          </>
        )
      )}
      {settings.success && (
        <div className="cs-toast" role="status">
          <img data-asset="check" src={checkIcon} className="cs-icon" alt="" />
          <p>{t("clinicSettings.success")}</p>
          <button
            type="button"
            className="cs-toast-close"
            onClick={settings.clearSuccess}
            aria-label={t("clinicSettings.dismiss")}
          >
            <img
              data-asset="toast-close"
              src={toastCloseIcon}
              className="cs-icon"
              alt=""
            />
          </button>
        </div>
      )}
      <AlertDialog.Root
        open={Boolean(dialog)}
        onOpenChange={(open) => {
          if (!open) dismissDialog();
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="cs-dialog-overlay" />
          <AlertDialog.Content
            className={`doctor-theme cs-controls cs-dialog ${dialog === "timezone" ? "cs-timezone-dialog" : ""}`}
            dir={i18n.dir()}
            onEscapeKeyDown={(event) => {
              if (saving) event.preventDefault();
            }}
          >
            <header>
              <AlertDialog.Title>
                {t(
                  `clinicSettings.${dialog === "timezone" ? "timezoneTitle" : dialog === "busy" ? "busyTitle" : "discardTitle"}`,
                )}
              </AlertDialog.Title>
              <button
                type="button"
                className="cs-dialog-close"
                disabled={saving}
                onClick={dismissDialog}
                aria-label={t("clinicSettings.close")}
              >
                <img
                  data-asset="close"
                  src={closeIcon}
                  className="cs-icon"
                  alt=""
                />
              </button>
            </header>
            <AlertDialog.Description>
              {t(
                `clinicSettings.${dialog === "timezone" ? "timezoneWarning" : dialog === "busy" ? "busyHint" : "discardHint"}`,
              )}
            </AlertDialog.Description>
            {dialog === "timezone" && saved && draft && (
              <dl className="cs-timezone-comparison">
                <div>
                  <dt>{t("clinicSettings.current")}</dt>
                  <dd>
                    <bdi>{timezoneLabel(saved.timezone)}</bdi>
                  </dd>
                </div>
                <div>
                  <dt>{t("clinicSettings.new")}</dt>
                  <dd>
                    <bdi>{timezoneLabel(draft.timezone)}</bdi>
                  </dd>
                </div>
              </dl>
            )}
            <footer>
              <AlertDialog.Cancel asChild>
                <SButton
                  variant="ghost"
                  disabled={saving}
                  onClick={dismissDialog}
                >
                  {t(
                    dialog === "timezone"
                      ? "clinicSettings.cancel"
                      : "clinicSettings.keep",
                  )}
                </SButton>
              </AlertDialog.Cancel>
              {dialog === "timezone" ? (
                <SButton
                  loading={saving}
                  disabled={!online}
                  onClick={() => void save()}
                >
                  {t("clinicSettings.confirmTimezone")}
                </SButton>
              ) : (
                dialog !== "busy" && (
                  <SButton
                    className="cs-discard-button"
                    onClick={discardChanges}
                  >
                    {t("clinicSettings.discard")}
                  </SButton>
                )
              )}
            </footer>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </section>
  );
}
function ClinicFieldView({
  name,
  label,
  optional = false,
  error,
  hint,
  children,
}: {
  name: ClinicField;
  label: string;
  optional?: boolean;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <div className={`cs-field cs-field-${name}`}>
      <FormField label={label} htmlFor={`clinic-${name}`} style={{ gap: 6 }}>
        {children}
      </FormField>
      {optional && (
        <span className="cs-optional" aria-hidden="true">
          {t("clinicSettings.optional")}
        </span>
      )}
      {error ? (
        <p className="cs-field-error" id={`clinic-${name}-error`} role="alert">
          {t(`clinicSettings.${error}`)}
        </p>
      ) : (
        hint && (
          <p className="cs-hint" id={`clinic-${name}-hint`}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}

