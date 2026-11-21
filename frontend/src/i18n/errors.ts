import i18n from "./index";

// Transport errors remain unchanged for status checks/debugging. Only the text
// presented to people is localized; unrecognized server text gets a safe fallback.
const messages: Record<string, string> = {
  "Schedule overlaps": "overlap",
  "Avatar upload failed": "avatarUpload",
  "Full name is invalid": "fullName",
  "Email delivery failed": "delivery",
  "Unknown permission IDs": "permissions",
  Unauthorized: "session",
  "Authentication is required": "session",
  Forbidden: "forbidden",
  "User not found": "userNotFound",
  "Email already in use": "emailInUse",
  "Email already registered": "emailInUse",
  "Invalid credentials": "credentials",
  "Invalid email or password": "credentials",
  "Invalid or expired verification code": "code",
  "Invalid verification code": "code",
  "Invalid or expired code": "code",
  "Failed to fetch": "network",
  "NetworkError when attempting to fetch resource.": "network",
};

export function localizeError(
  error: unknown,
  fallback = "common.requestFailed",
): string {
  const raw =
    typeof error === "string"
      ? error
      : error && typeof error === "object" && "message" in error
        ? String(error.message)
        : "";
  const key = messages[raw];
  if (key) return i18n.t(`interface.apiErrors.${key}`);
  return i18n.exists(fallback) ? i18n.t(fallback) : fallback;
}
