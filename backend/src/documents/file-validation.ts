import { UnsupportedMediaTypeException } from '@nestjs/common';

const ALLOWED_MIMES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);

// Inspect actual bytes, including Office ZIP structure, rather than extensions.
export async function detectDocumentType(buffer: Buffer, declaredMime: string) {
  const { fileTypeFromBuffer } = await import('file-type');
  let detected;
  try {
    detected = await fileTypeFromBuffer(buffer);
  } catch {
    throw new UnsupportedMediaTypeException(
      'File content is invalid or truncated',
    );
  }
  if (!detected || !ALLOWED_MIMES.has(detected.mime)) {
    throw new UnsupportedMediaTypeException(
      'Only PDF, JPEG, PNG, and DOCX files are allowed',
    );
  }
  if (detected.mime !== declaredMime) {
    throw new UnsupportedMediaTypeException(
      'File content does not match its declared type',
    );
  }
  return detected;
}
