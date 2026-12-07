import { NextRequest, NextResponse } from "next/server";

export type CronAuthResult =
  | { authorized: true }
  | { authorized: false; response: NextResponse };

/**
 * Enforces fail-closed bearer/query-param authorization for cron and revalidation endpoints.
 * Rejects all requests when CRON_SECRET is missing/empty or does not match.
 */
export function verifyCronRequestAuth(request: NextRequest): CronAuthResult {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return {
      authorized: false,
      response: NextResponse.json(
        {
          success: false,
          error: "Service unavailable: CRON_SECRET is not configured on the server.",
        },
        { status: 503 }
      ),
    };
  }

  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.startsWith("Bearer ") ? authHeader.substring(7).trim() : null;
  const keyParam =
    request.nextUrl.searchParams.get("key")?.trim() ||
    request.nextUrl.searchParams.get("secret")?.trim() ||
    null;

  if (bearerToken !== cronSecret && keyParam !== cronSecret) {
    return {
      authorized: false,
      response: NextResponse.json(
        {
          success: false,
          error: "Unauthorized: Invalid or missing cron secret.",
        },
        { status: 401 }
      ),
    };
  }

  return { authorized: true };
}
