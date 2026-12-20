import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { Prisma } from "@prisma/client";
import { getCurrentUser, type CurrentUser } from "./session";
import { logger } from "./logger";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = "Resource") => new HttpError(404, `${what} not found`);
export const badRequest = (message: string, details?: unknown) => new HttpError(400, message, details);

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status });
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw badRequest("Invalid JSON body");
  }
}

export function handleError(e: unknown, req?: Request) {
  if (e instanceof ZodError) {
    const issues = e.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    const first = issues[0];
    return json(
      { error: first ? `${first.path ? first.path + ": " : ""}${first.message}` : "Validation failed", issues },
      400,
    );
  }
  if (e instanceof HttpError) {
    return json({ error: e.message, details: e.details }, e.status);
  }
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === "P2002") {
      const target = (e.meta?.target as string[] | undefined)?.join(", ");
      return json({ error: `A record with the same ${target ?? "value"} already exists` }, 409);
    }
    if (e.code === "P2025") return json({ error: "Record not found" }, 404);
    if (e.code === "P2003") return json({ error: "Invalid reference to a related record" }, 400);
  }
  logger.error("Unhandled API error", {
    method: req?.method,
    url: req?.url,
    error: e instanceof Error ? e.message : String(e),
    stack: e instanceof Error ? e.stack : undefined,
  });
  return json({ error: "Internal server error" }, 500);
}

type RouteCtx<P> = { params: Promise<P> };
type Handler<P> = (req: Request, ctx: { user: CurrentUser; params: P }) => Promise<Response> | Response;

/** Wraps a route handler with authentication + uniform error handling. */
export function withAuth<P extends Record<string, string> = Record<string, string>>(fn: Handler<P>) {
  return async (req: Request, ctx: RouteCtx<P>) => {
    try {
      const user = await getCurrentUser();
      if (!user) return json({ error: "Unauthorized" }, 401);
      const params = ctx?.params ? await ctx.params : ({} as P);
      return await fn(req, { user, params });
    } catch (e) {
      return handleError(e, req);
    }
  };
}
