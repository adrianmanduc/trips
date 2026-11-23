import { isAxiosError } from "axios";

import { HTTP_STATUS_CODES } from "./http-status-codes";

export const isHttpClientError = isAxiosError;

export type HttpErrorCategory =
  | "badRequest"
  | "conflict"
  | "forbidden"
  | "generic"
  | "network"
  | "notFound"
  | "rateLimit"
  | "server"
  | "unauthorized"
  | "validation";

export function getHttpErrorCategory(error: unknown): HttpErrorCategory {
  if (!isHttpClientError(error)) {
    return "generic";
  }

  const status = error.response?.status;

  if (!status) {
    return "network";
  }

  if (status === HTTP_STATUS_CODES.BAD_REQUEST) {
    return "badRequest";
  }

  if (status === HTTP_STATUS_CODES.UNAUTHORIZED) {
    return "unauthorized";
  }

  if (status === HTTP_STATUS_CODES.FORBIDDEN) {
    return "forbidden";
  }

  if (status === HTTP_STATUS_CODES.NOT_FOUND) {
    return "notFound";
  }

  if (status === HTTP_STATUS_CODES.CONFLICT) {
    return "conflict";
  }

  if (status === HTTP_STATUS_CODES.VALIDATION_ERROR) {
    return "validation";
  }

  if (status === HTTP_STATUS_CODES.TOO_MANY_REQUESTS) {
    return "rateLimit";
  }

  if (status >= HTTP_STATUS_CODES.SERVER_ERROR) {
    return "server";
  }

  return "generic";
}