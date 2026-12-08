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

const configuredApiUrl = import.meta.env.VITE_API_URL as string | undefined;

const API_BASE_URL = (
  configuredApiUrl ?? (import.meta.env.DEV ? "https://localhost/api" : "/api")
).replace(/\/$/, "");

export function getApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;

  return `${API_BASE_URL}${normalizedPath}`;
}

export interface ApiRequestOptions extends RequestInit {
  onUploadProgress?: (percent: number | null) => void;
}

function uploadForm(
  url: string,
  { method = "POST", signal, onUploadProgress }: ApiRequestOptions,
  headers: Headers,
  body: FormData,
) {
  return new Promise<Response>((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const xhr = new XMLHttpRequest();
    const abort = () => xhr.abort();
    xhr.open(method, url);
    xhr.withCredentials = true;
    headers.forEach((value, name) => xhr.setRequestHeader(name, value));
    xhr.upload.onprogress = (event) => onUploadProgress?.(
      event.lengthComputable && event.total > 0
        ? Math.round(100 * event.loaded / event.total)
        : null,
    );
    xhr.onload = () => {
      const withoutBody = [204, 205, 304].includes(xhr.status);
      resolve(new Response(withoutBody ? null : xhr.responseText, { status: xhr.status }));
    };
    xhr.onerror = () => reject(new TypeError("Failed to fetch"));
    xhr.onabort = () => reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    xhr.onloadend = () => signal?.removeEventListener("abort", abort);
    signal?.addEventListener("abort", abort, { once: true });
    xhr.send(body);
  });
}

export async function apiRequest<T>(
  path: string,
  { onUploadProgress, ...options }: ApiRequestOptions = {},
  accessToken?: string | null,
): Promise<T> {
  const headers = new Headers(options.headers);

  const isFormData =
    typeof FormData !== "undefined" && options.body instanceof FormData;

  if (options.body && !isFormData && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const url = getApiUrl(path);
  const response = onUploadProgress && options.body instanceof FormData
    ? await uploadForm(url, { ...options, onUploadProgress }, headers, options.body)
    : await fetch(url, { ...options, headers, credentials: "include" });

  const payload = (await response.json().catch(() => undefined)) as
    ApiErrorPayload | T | undefined;

  if (!response.ok) {
    const errorPayload = payload as ApiErrorPayload | undefined;

    const message = Array.isArray(errorPayload?.message)
      ? errorPayload.message.join(", ")
      : (errorPayload?.message ?? errorPayload?.error ?? "Request failed");

    throw new ApiError(message, response.status, errorPayload);
  }

  return payload as T;
}

