import "server-only";

import { NextResponse } from "next/server";

import { HTTP_STATUS_CODES } from "@/lib/http";
import { Logger } from "@/lib/logger";

import { ApiError } from "./errors";
import { enforceRateLimit, getClientIp } from "./rate-limit";
import { getRequestOrigin, isSameOriginRequest } from "./request";
import { validate } from "./validate";

import type { RateLimitProfile } from "./rate-limit";
import type { z } from "zod";

type ContextBase = {
  baseUrl: string
};

/** Dynamic route segments, as Next passes them to a route handler. */
export type RouteParams = Record<string, string | string[] | undefined>;

/** The second argument Next passes to a route handler. */
type NextRouteContext = { params: Promise<RouteParams> };

type HandlerArgs<TData, TContext> = {
  request: Request,
  data: TData,
  context: TContext,
  params: RouteParams
};

export type RouteHandler = (request: Request, routeContext?: NextRouteContext) => Promise<Response>;

type SharedOptions<TContext extends object> = {
  createContext?: (request: Request) => Promise<TContext> | TContext,
  /** Maximum JSON body size in bytes. Defaults to 64 KB. */
  maxBodyBytes?: number,
  /**
   * Rate limit profile. Keyed by `context.userId` when the context provides
   * one, otherwise by client IP.
   */
  rateLimit?: RateLimitProfile,
  /**
   * Turns a feature's own errors (thrown by its use-cases) into `ApiError`s.
   * Anything it returns unchanged is treated as unexpected (500).
   */
  mapError?: (error: unknown) => unknown
};

type ApiRouteHandlerOptionsWithSchema<TSchema extends z.ZodTypeAny, TContext extends object> = SharedOptions<TContext> & {
  schema: TSchema
};

type ApiRouteHandlerOptionsWithoutSchema<TContext extends object> = SharedOptions<TContext> & {
  schema?: undefined
};

const UUID_SEGMENT = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

function getRateLimitKey(request: Request, context: object): string {
  const userId = (context as { userId?: unknown }).userId;

  return typeof userId === "string" ? `user:${userId}` : `ip:${getClientIp(request)}`;
}

function getRouteName(request: Request): string {
  const { pathname } = new URL(request.url);

  return `${request.method} ${pathname.replaceAll(UUID_SEGMENT, ":id")}`;
}

/**
 * Wraps a route handler with a same-origin check for writes, context
 * creation, rate limiting, body validation and uniform error responses:
 * `{ error, details? }` with the matching status.
 */
export function routeHandler<TSchema extends z.ZodTypeAny, TExtraCtx extends object = object>(
  options: ApiRouteHandlerOptionsWithSchema<TSchema, TExtraCtx>,
  handler: (args: HandlerArgs<z.infer<TSchema>, ContextBase & TExtraCtx>) => Promise<Response>
): RouteHandler;
export function routeHandler<TExtraCtx extends object = object>(
  options: ApiRouteHandlerOptionsWithoutSchema<TExtraCtx>,
  handler: (args: HandlerArgs<undefined, ContextBase & TExtraCtx>) => Promise<Response>
): RouteHandler;
export function routeHandler<TSchema extends z.ZodTypeAny, TExtraCtx extends object = object>(
  options: ApiRouteHandlerOptionsWithSchema<TSchema, TExtraCtx> | ApiRouteHandlerOptionsWithoutSchema<TExtraCtx>,
  handler: (args: HandlerArgs<z.infer<TSchema> | undefined, ContextBase & TExtraCtx>) => Promise<Response>
) {
  return async (request: Request, routeContext?: NextRouteContext): Promise<Response> => {
    try {
      // Every route is cookie-authenticated or anonymous, so cross-site writes
      // are never legitimate.
      if (!isSameOriginRequest(request)) {
        throw ApiError.forbidden("Cross-origin request rejected");
      }

      const baseUrl = getRequestOrigin(request);
      const extra = options.createContext ? await options.createContext(request) : ({} as TExtraCtx);
      const context = { baseUrl, ...extra };

      if (options.rateLimit) {
        await enforceRateLimit(
          options.rateLimit,
          getRateLimitKey(request, context),
          getRouteName(request),
        );
      }

      const data = options.schema
        ? await validate(request, options.schema, options.maxBodyBytes)
        : undefined;

      const params = routeContext ? await routeContext.params : {};

      return await handler({ context, data, params, request });
    } catch (caught) {
      const err = options.mapError ? options.mapError(caught) : caught;

      if (err instanceof ApiError) {
        return NextResponse.json(
          { error: err.message, details: err.details },
          { headers: err.headers, status: err.status },
        );
      }

      Logger.error("Unhandled API route error", { data: { error: err } });

      return NextResponse.json({ error: "Internal Server Error" }, { status: HTTP_STATUS_CODES.SERVER_ERROR });
    }
  };
}
