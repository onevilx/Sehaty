import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import uploadIcon from "../../assets/shared/file-upload.svg";
import { SButton } from "./SButton";
import "./FileUpload.css";

export type UploadProgress = (percent: number | null) => void;

interface FileUploadProps {
  id?: string;
  label: string;
  accept: string;
  requirements: string;
  disabled?: boolean;
  density?: "compact" | "comfortable";
  submitLabel?: string;
  failureHint?: string;
  validate: (file: File) => void;
  formatError: (error: unknown) => string;
  onUpload: (file: File, onProgress: UploadProgress) => Promise<void>;
}

type UploadState =
  | { stage: "idle" }
  | { stage: "selected" | "uploading" | "success"; file: File }
  | { stage: "invalid"; message: string }
  | { stage: "failed"; file: File; message: string };

export function FileUpload({
  id,
  label,
  accept,
  requirements,
  disabled = false,
  density = "compact",
  submitLabel,
  failureHint,
  validate,
  formatError,
  onUpload,
}: FileUploadProps) {
  const { t } = useTranslation();
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const requirementsId = `${inputId}-requirements`;
  const input = useRef<HTMLInputElement>(null);
  const inFlight = useRef(false);
  const [state, setState] = useState<UploadState>({ stage: "idle" });
  const [progress, setProgress] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);
  const uploading = state.stage === "uploading";

  async function upload(file: File) {
    if (disabled || inFlight.current) return;
    inFlight.current = true;
    setProgress(null);
    setState({ stage: "uploading", file });
    try {
      await onUpload(file, setProgress);
      setState({ stage: "success", file });
    } catch (error) {
      setState({ stage: "failed", file, message: formatError(error) });
    } finally {
      inFlight.current = false;
    }
  }

  function choose(file: File | undefined) {
    if (!file || disabled || inFlight.current) return;
    try {
      validate(file);
    } catch (error) {
      setState({ stage: "invalid", message: formatError(error) });
      return;
    }
    if (submitLabel) setState({ stage: "selected", file });
    else void upload(file);
  }

  return (
    <div
      className={`file-upload file-upload--${density}`}
      data-dragging={dragging}
      onDragOver={(event) => {
        event.preventDefault();
        if (!disabled && !uploading) setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setDragging(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        choose(event.dataTransfer.files[0]);
      }}
      aria-busy={uploading || undefined}
    >
      <input
        ref={input}
        id={inputId}
        type="file"
        accept={accept}
        aria-label={label}
        aria-describedby={requirementsId}
        hidden
        disabled={disabled || uploading}
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          choose(file);
        }}
      />
      <div className="file-upload__intro">
        <span className="file-upload__icon"><img src={uploadIcon} alt="" /></span>
        <div>
          <p><strong>{t(density === "compact" ? "fileUpload.add" : "fileUpload.drop")}</strong></p>
          <p id={requirementsId} className="file-upload__requirements">{requirements}</p>
        </div>
      </div>
      <div className="file-upload__actions">
        <SButton
          aria-describedby={requirementsId}
          disabled={disabled || uploading}
          onClick={() => input.current?.click()}
        >
          {t("fileUpload.choose")}
        </SButton>
        {state.stage === "selected" && submitLabel && (
          <SButton variant="secondary" disabled={disabled} onClick={() => void upload(state.file)}>
            {submitLabel}
          </SButton>
        )}
        {state.stage === "failed" && (
          <SButton variant="secondary" disabled={disabled} onClick={() => void upload(state.file)}>
            {t("fileUpload.retry")}
          </SButton>
        )}
      </div>
      {"file" in state && (
        <p className="file-upload__filename"><bdi>{state.file.name}</bdi></p>
      )}
      {uploading && (
        <>
          <p role="status">{t("fileUpload.uploading")}</p>
          <progress
            className="file-upload__progress"
            max={100}
            value={progress ?? undefined}
            aria-label={t("fileUpload.uploading")}
          />
        </>
      )}
      {state.stage === "success" && <p role="status">{t("fileUpload.success")}</p>}
      {"message" in state && (
        <p role="alert">{state.message} {state.stage === "failed" && failureHint}</p>
      )}
    </div>
  );
}

