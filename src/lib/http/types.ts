import type {
  AxiosError, AxiosInstance, AxiosRequestConfig, AxiosResponse
} from "axios";

export type HttpClientInstance = AxiosInstance;
export type HttpClientConfig = AxiosRequestConfig;
export type CreateHttpClientConfig = HttpClientConfig & {
  /** Retries for transient failures (network, 429, 502–504), with exponential backoff. */
  retries?: number,
  retryDelay?: number,
  /** Client-side safety net against runaway request loops. Pass `false` to disable. */
  loopGuard?: false | Partial<HttpClientLoopGuardConfig>
};
export type HttpClientLoopGuardConfig = {
  /** Block the endpoint for this long once tripped. */
  cooldownMs: number,
  /** Trip after this many consecutive failed calls to the same endpoint. */
  maxConsecutiveFailures: number,
  /** Trip after this many calls to the same endpoint within `windowMs`. */
  maxRequests: number,
  windowMs: number
};
export type HttpClientResponse<R = unknown> = AxiosResponse<R>;
export type HttpClient = {
  get: <T = unknown>(url: string, config?: HttpClientConfig) => Promise<AxiosResponse<T, unknown>>,
  post: <T = unknown>(url: string, data?: unknown, config?: HttpClientConfig) => Promise<AxiosResponse<T, unknown>>,
  put: <T = unknown>(url: string, data?: unknown, config?: HttpClientConfig) => Promise<AxiosResponse<T, unknown>>,
  patch: <T = unknown>(url: string, data?: unknown, config?: HttpClientConfig) => Promise<AxiosResponse<T, unknown>>,
  delete: <T = unknown>(url: string, config?: HttpClientConfig) => Promise<AxiosResponse<T, unknown>>,
  getInstance: () => AxiosInstance
};
export type HttpClientError<T = unknown> = AxiosError<T>;
