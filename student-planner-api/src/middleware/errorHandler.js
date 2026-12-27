import { env } from "../config/env.js";
import { HttpError } from "../utils/httpError.js";

export function notFound(request, _response, next) {
  next(new HttpError(404, "NOT_FOUND", `Route ${request.method} ${request.path} was not found.`));
}

// Express and its body parser report requests they cannot read with a type and a 4xx status.
// Match them explicitly: other libraries' errors may carry a status that is not about this request.
function toRequestError(error) {
  if (error?.type === "entity.too.large") return new HttpError(413, "REQUEST_TOO_LARGE", "The request is too large.");
  if (["charset.unsupported", "encoding.unsupported"].includes(error?.type)) {
    return new HttpError(415, "UNSUPPORTED_REQUEST", "The request format is not supported.");
  }
  const isUnreadable = ["entity.parse.failed", "request.aborted", "request.size.invalid"].includes(error?.type)
    || (error?.status === 400 && (error instanceof URIError || String(error.code).startsWith("Z_"))); // Z_: broken compression
  return isUnreadable ? new HttpError(400, "INVALID_REQUEST", "The request could not be read.") : error;
}

export function errorHandler(originalError, request, response, _next) {
  const error = toRequestError(originalError);
  const isKnownError = error instanceof HttpError;
  const status = isKnownError ? error.status : 500;
  const payload = {
    error: {
      code: isKnownError ? error.code : "INTERNAL_ERROR",
      message: isKnownError ? error.message : "An unexpected error occurred.",
    },
  };

  if (isKnownError && error.details) payload.error.details = error.details;
  if (!isKnownError) {
    if (env.NODE_ENV === "production") {
      console.error("Unhandled request error.", {
        method: request.method,
        path: request.path,
        name: error?.name || "Error",
      });
    } else {
      console.error(error);
    }
  }

  response.status(status).json(payload);
}
