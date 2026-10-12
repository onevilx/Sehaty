export interface ApiErrorPayload {
  message?: string | string[];
  error?: string;
  statusCode?: number;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly details?: ApiErrorPayload,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

const configuredApiUrl = import.meta.env.VITE_API_URL as
  | string
  | undefined;

const API_BASE_URL = (
  configuredApiUrl ??
  (import.meta.env.DEV
    ? "http://localhost:3000"
    : "/api")
).replace(/\/$/, "");

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  accessToken?: string | null,
): Promise<T> {
  const headers = new Headers(options.headers);

  const isFormData =
    typeof FormData !== "undefined" &&
    options.body instanceof FormData;

  if (
    options.body &&
    !isFormData &&
    !headers.has("Content-Type")
  ) {
    headers.set(
      "Content-Type",
      "application/json",
    );
  }

  if (accessToken) {
    headers.set(
      "Authorization",
      `Bearer ${accessToken}`,
    );
  }

  const response = await fetch(
    `${API_BASE_URL}${path}`,
    {
      ...options,
      headers,
      credentials: "include",
    },
  );

  const payload = (
    await response
      .json()
      .catch(() => undefined)
  ) as ApiErrorPayload | T | undefined;

  if (!response.ok) {
    const errorPayload =
      payload as ApiErrorPayload | undefined;

    const message = Array.isArray(
      errorPayload?.message,
    )
      ? errorPayload.message.join(", ")
      : errorPayload?.message ??
        errorPayload?.error ??
        "Request failed";

    throw new ApiError(
      message,
      response.status,
      errorPayload,
    );
  }

  return payload as T;
}