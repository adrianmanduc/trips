import axios from "axios";

import { appConfig } from "@/config";
import { Logger } from "@/lib/logger";
import { sleep } from "@/utils/common";

import { HTTP_STATUS_CODES } from "./http-status-codes";

import type {
  CreateHttpClientConfig,
  HttpClient,
  HttpClientConfig,
  HttpClientInstance,
  HttpClientLoopGuardConfig,
  HttpClientResponse
} from "./types";

const defaultLoopGuard: HttpClientLoopGuardConfig = {
  cooldownMs: 30_000,
  maxConsecutiveFailures: 5,
  maxRequests: 20,
  windowMs: 10_000
};

const MAX_LOOP_GUARD_KEYS = 200;

const RETRYABLE_STATUS_CODES = new Set<number>([
  HTTP_STATUS_CODES.TOO_MANY_REQUESTS,
  HTTP_STATUS_CODES.BAD_GATEWAY,
  HTTP_STATUS_CODES.SERVICE_UNAVAILABLE,
  HTTP_STATUS_CODES.GATEWAY_TIMEOUT,
]);

/** Only transient failures are retried: network errors, 429 and gateway/unavailable errors. */
function isRetryableError(error: unknown): boolean {
  if (!axios.isAxiosError(error)) {
    return false;
  }

  // Cancelled requests are intentional and must not be repeated.
  if (axios.isCancel(error)) {
    return false;
  }

  return !error.response || RETRYABLE_STATUS_CODES.has(error.response.status);
}

const defaultOptions: CreateHttpClientConfig = {
  timeout: appConfig.httpClient.requestTimeout,
  headers: {
    Accept: "application/json",
    "Content-Type": "application/json"
  },
  retries: 0,
  retryDelay: 500
};

/**
 * Creates the app's HTTP client: Axios with JSON defaults, retries with
 * exponential backoff for transient failures only, and (in the browser) a
 * loop guard that stops a runaway request loop.
 *
 * @example
 * ```typescript
 * const client = createHttpClient({ retries: 2 });
 * const { data } = await client.get<{ data: Trip }>("/api/trips/<id>");
 * ```
 */
export function createHttpClient(argOptions: CreateHttpClientConfig = {}): HttpClient {
  const axiosConfig: CreateHttpClientConfig = {
    ...defaultOptions,
    ...argOptions,
    headers: {
      ...defaultOptions.headers,
      ...argOptions.headers,
    },
  };

  const { loopGuard, retries = 0, retryDelay = 500 } = axiosConfig;
  const instance: HttpClientInstance = axios.create(axiosConfig);

  // --- Loop guard: per "METHOD path" circuit breaker, browser only ---
  const loopGuardConfig: HttpClientLoopGuardConfig | null
    = typeof window === "undefined" || loopGuard === false
      ? null
      : { ...defaultLoopGuard, ...loopGuard };
  const loopGuardState = new Map<string, { blockedUntil: number, failures: number, timestamps: number[] }>();

  const getLoopGuardKey = (config: HttpClientConfig) =>
    `${(config.method || "GET").toUpperCase()} ${(config.url || "").split("?")[0]}`;

  const tripLoopGuard = (key: string, reason: string) => {
    const state = loopGuardState.get(key);
    if (!state) {
      return;
    }

    state.blockedUntil = Date.now() + (loopGuardConfig?.cooldownMs ?? 0);
    state.failures = 0;
    state.timestamps = [];
    Logger.error(`Loop guard tripped for ${key}: ${reason}`);
  };

  const assertLoopGuardOpen = (config: HttpClientConfig) => {
    if (!loopGuardConfig) {
      return;
    }

    const key = getLoopGuardKey(config);
    const now = Date.now();

    // Keep the state map bounded: drop idle endpoints once it grows large.
    if (loopGuardState.size > MAX_LOOP_GUARD_KEYS) {
      for (const [stateKey, entry] of loopGuardState) {
        const isIdle = entry.blockedUntil <= now
          && entry.timestamps.every(timestamp => now - timestamp > loopGuardConfig.windowMs);
        if (isIdle && stateKey !== key) {
          loopGuardState.delete(stateKey);
        }
      }
    }

    let state = loopGuardState.get(key);
    if (!state) {
      state = { blockedUntil: 0, failures: 0, timestamps: [] };
      loopGuardState.set(key, state);
    }

    if (state.blockedUntil > now) {
      throw new HttpClientLoopGuardError(key);
    }

    state.timestamps = state.timestamps.filter(timestamp => now - timestamp <= loopGuardConfig.windowMs);

    if (state.timestamps.length >= loopGuardConfig.maxRequests) {
      tripLoopGuard(key, "too many requests in a short window");
      throw new HttpClientLoopGuardError(key);
    }

    state.timestamps.push(now);
  };

  const recordLoopGuardResult = (config: HttpClientConfig, ok: boolean) => {
    if (!loopGuardConfig) {
      return;
    }

    const key = getLoopGuardKey(config);
    const state = loopGuardState.get(key);

    if (!state) {
      return;
    }

    if (ok) {
      state.failures = 0;
      return;
    }

    state.failures += 1;

    if (state.failures >= loopGuardConfig.maxConsecutiveFailures) {
      tripLoopGuard(key, "too many consecutive failures");
    }
  };

  const requestWithRetries = async <R = unknown>(config: HttpClientConfig, retryCount = 0, delay = 500): Promise<HttpClientResponse<R>> => {
    assertLoopGuardOpen(config);

    try {
      const response = await requestAttempt<R>(config, retryCount, delay);
      recordLoopGuardResult(config, true);
      return response;
    } catch (error) {
      recordLoopGuardResult(config, false);
      throw error;
    }
  };

  const requestAttempt = async <R = unknown>(config: HttpClientConfig, retryCount = 0, delay = 500): Promise<HttpClientResponse<R>> => {
    try {
      return await instance({
        ...config,
        headers: { ...instance.defaults.headers.common, ...config.headers },
      });
    } catch (error) {
      if (retryCount && isRetryableError(error)) {
        await sleep(delay);
        return requestAttempt(config, retryCount - 1, delay * 2);
      }

      throw error;
    }
  };

  return {
    get: <R = unknown>(url: string, config?: HttpClientConfig) => requestWithRetries<R>({ ...config, method: "GET", url }, retries, retryDelay),
    post: <R = unknown>(url: string, data?: unknown, config?: HttpClientConfig) => requestWithRetries<R>({ ...config, data, method: "POST", url }, retries, retryDelay),
    put: <R = unknown>(url: string, data?: unknown, config?: HttpClientConfig) => requestWithRetries<R>({ ...config, data, method: "PUT", url }, retries, retryDelay),
    patch: <R = unknown>(url: string, data?: unknown, config?: HttpClientConfig) => requestWithRetries<R>({ ...config, data, method: "PATCH", url }, retries, retryDelay),
    delete: <R = unknown>(url: string, config?: HttpClientConfig) => requestWithRetries<R>({ ...config, method: "DELETE", url }, retries, retryDelay),
    /** The underlying Axios instance, for tests and adapters. */
    getInstance: () => instance,
  };
}

/** Thrown without sending a request when the loop guard has blocked an endpoint. */
export class HttpClientLoopGuardError extends Error {
  constructor(endpoint: string) {
    super(`Requests to ${endpoint} are temporarily blocked after repeated failures`);
    this.name = "HttpClientLoopGuardError";
  }
}
