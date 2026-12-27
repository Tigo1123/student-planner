const configuredApiUrl = import.meta.env.VITE_API_URL;

if (!configuredApiUrl) {
  throw new Error("VITE_API_URL must be configured before Student Planner can start.");
}

const API_URL = configuredApiUrl.replace(/\/$/, "");

// A wrong password is also answered with 401, but says nothing about an existing session.
const SESSION_INDEPENDENT_CODES = new Set(["INVALID_CREDENTIALS"]);
let onUnauthenticated = null;

export function setUnauthenticatedHandler(handler) {
  onUnauthenticated = handler;
}

export class ApiError extends Error {
  constructor(message, code = "REQUEST_FAILED", details = [], status = null) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.details = details;
    this.status = status;
  }
}

export async function apiRequest(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      credentials: "include",
      headers: {
        ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
        ...options.headers,
      },
    });
  } catch {
    throw new ApiError("Unable to reach the Student Planner server.", "NETWORK_ERROR");
  }

  const payload = response.status === 204
    ? null
    : await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401 && !SESSION_INDEPENDENT_CODES.has(payload?.error?.code)) onUnauthenticated?.();
    throw new ApiError(
      payload?.error?.message || (response.status === 429
        ? "Too many attempts. Please try again later."
        : "The request could not be completed."),
      payload?.error?.code,
      payload?.error?.details,
      response.status,
    );
  }

  return payload;
}
