import { useAuth } from "../../../auth/AuthContext";
import { localizeError } from "../../../i18n/errors";
import { useEffect, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { ApiError } from "../../../api/api-client";
import { FormField, SInput } from "../../../components/ui/FormField";
import { SButton } from "../../../components/ui/SButton";
import type { Schedule, ScheduleInput } from "./schedule-slots.types";
import { TIME } from "./schedule-slots-calendar";

export function requestMessage(error: unknown, fallback: string): string {
  return localizeError(error, fallback);
}

export function ScheduleEditor({
  day,
  schedule,
  busy,
  onDirty,
  onCancel,
  onSave,
  onRemove,
}: {
  day: number;
  schedule?: Schedule;
  busy: boolean;
  onDirty: (dirty: boolean) => void;
  onCancel: () => void;
  onSave: (input: ScheduleInput, id?: string) => Promise<unknown>;
  onRemove: (id: string) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const { hasPermission } = useAuth();
  const canSave = hasPermission(schedule ? "update" : "create", "schedule");
  const canRemove = hasPermission("delete", "schedule");
  const [start, setStart] = useState(schedule?.startTime ?? "");
  const [end, setEnd] = useState(schedule?.endTime ?? "");
  const [error, setError] = useState("");
  const [removing, setRemoving] = useState(false);
  useEffect(() => {
    onDirty(
      start !== (schedule?.startTime ?? "") ||
        end !== (schedule?.endTime ?? ""),
    );
  }, [start, end, schedule, onDirty]);
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!canSave || busy) return;
    if (!TIME.test(start) || !TIME.test(end) || start >= end) {
      setError(t("scheduleSlots.invalidTimes"));
      return;
    }
    setError("");
    try {
      await onSave(
        { dayOfWeek: day, startTime: start, endTime: end },
        schedule?.id,
      );
      onCancel();
    } catch (cause) {
      setError(requestMessage(cause, t("scheduleSlots.saveFailed")));
    }
  }
  return (
    <div className="wb-editor">
      {removing ? (
        <div className="wb-delete-confirm">
          <strong>{t("scheduleSlots.removeRule")}</strong>
          <p>{t("scheduleSlots.slotsStay")}</p>
          <div className="wb-editor-actions">
            <SButton
              variant="secondary"
              loading={busy}
              disabled={!canRemove}
              onClick={async () => {
                try {
                  if (!canRemove || busy) return;
                  await onRemove(schedule!.id);
                  onCancel();
                } catch (cause) {
                  setError(
                    requestMessage(cause, t("scheduleSlots.saveFailed")),
                  );
                }
              }}
            >
              {t("scheduleSlots.remove")}
            </SButton>
            <SButton
              variant="ghost"
              disabled={busy}
              onClick={() => setRemoving(false)}
            >
              {t("scheduleSlots.keep")}
            </SButton>
          </div>
        </div>
      ) : (
        <form
          onSubmit={(e) => void save(e)}
          aria-label={t("scheduleSlots.editHours")}
        >
          <div className="wb-time-fields">
            <FormField
              label={t("scheduleSlots.start")}
              htmlFor={`wb-start-${day}`}
            >
              <SInput
                id={`wb-start-${day}`}
                type="time"
                step="60"
                required
                autoFocus
                dir="ltr"
                value={start}
                disabled={busy || !canSave}
                onChange={(e) => setStart(e.target.value)}
              />
            </FormField>
            <FormField label={t("scheduleSlots.end")} htmlFor={`wb-end-${day}`}>
              <SInput
                id={`wb-end-${day}`}
                type="time"
                step="60"
                required
                dir="ltr"
                value={end}
                disabled={busy || !canSave}
                onChange={(e) => setEnd(e.target.value)}
              />
            </FormField>
          </div>
          <div className="wb-editor-actions">
            <SButton type="submit" loading={busy} disabled={!canSave}>
              {t("scheduleSlots.save")}
            </SButton>
            <SButton variant="secondary" disabled={busy} onClick={onCancel}>
              {t("scheduleSlots.cancel")}
            </SButton>
            {schedule && (
              <button
                type="button"
                className="wb-text-button"
                disabled={busy || !canRemove}
                onClick={() => setRemoving(true)}
              >
                {t("scheduleSlots.remove")}
              </button>
            )}
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="wb-error">
          {error}
        </p>
      )}
    </div>
  );
}

export function DurationEditor({
  value,
  busy,
  onDirty,
  onCancel,
  onSave,
}: {
  value: number;
  busy: boolean;
  onDirty: (dirty: boolean) => void;
  onCancel: () => void;
  onSave: (value: number) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const { hasPermission } = useAuth();
  const canSave = hasPermission("update", "resource");
  const [draft, setDraft] = useState(String(value));
  const [error, setError] = useState("");
  useEffect(() => {
    onDirty(draft !== String(value));
  }, [draft, value, onDirty]);
  return (
    <form
      className="wb-duration-editor"
      aria-label={t("scheduleSlots.editDuration")}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!canSave || busy) return;
        const number = Number(draft);
        if (
          !/^\d+$/.test(draft) ||
          !Number.isInteger(number) ||
          number < 1 ||
          number > 2147483647
        ) {
          setError(t("scheduleSlots.invalidDuration"));
          return;
        }
        setError("");
        try {
          await onSave(number);
          onCancel();
        } catch (cause) {
          setError(requestMessage(cause, t("scheduleSlots.saveFailed")));
        }
      }}
    >
      <label htmlFor="wb-duration" className="shell-sr-only">
        {t("scheduleSlots.duration")}
      </label>
      <SInput
        id="wb-duration"
        type="number"
        inputMode="numeric"
        min="1"
        max="2147483647"
        step="1"
        required
        autoFocus
        dir="ltr"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        disabled={busy || !canSave}
      />
      <SButton type="submit" loading={busy} disabled={!canSave}>
        {t("scheduleSlots.save")}
      </SButton>
      <SButton variant="secondary" disabled={busy} onClick={onCancel}>
        {t("scheduleSlots.cancel")}
      </SButton>
      {error && (
        <p role="alert" className="wb-error">
          {error}
        </p>
      )}
    </form>
  );
}

