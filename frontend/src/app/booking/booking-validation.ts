/** Client feedback only: the backend remains authoritative for file contents and limits. */
export const MAX_BOOKING_REASON_LENGTH = 1000;
export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024;

export const DOCUMENT_FILE_ACCEPT = ".pdf,.jpg,.jpeg,.png,.docx";

const ALLOWED_DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

export function validateUpload(file: File) {
  if (file.size === 0) throw new Error("Choose a nonempty file.");
  if (file.size > MAX_DOCUMENT_SIZE_BYTES)
    throw new Error("Each file must be 10 MiB or smaller.");
  if (!ALLOWED_DOCUMENT_MIME_TYPES.includes(file.type))
    throw new Error("Choose a PDF, JPEG, PNG or DOCX file.");
}
