export function getDocumentFileFormat(mimeType: string) {
  return (
    (
      {
        "application/pdf": "PDF",
        "image/jpeg": "JPG",
        "image/png": "PNG",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
          "DOCX",
      } as Record<string, string>
    )[mimeType] ?? "FILE"
  );
}

