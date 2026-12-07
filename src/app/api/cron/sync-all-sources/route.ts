import { NextRequest, NextResponse } from "next/server";
import { verifyCronRequestAuth } from "@/lib/auth/cron";
import {
  dispatchGitHubSyncWorkflow,
  getGitHubDispatchDisabledReason,
  getGitHubDispatchToken,
} from "@/lib/github/dispatch";

export const dynamic = "force-dynamic";

/**
 * Automated Full Sync Cron Endpoint:
 * Dispatches the complete synchronization pipeline (data-sync.yml) to GitHub Actions runners.
 * Ingestion runs independently in GitHub Actions to preserve Cloudflare Worker CPU limits.
 */
export async function GET(request: NextRequest) {
  return handleFullSyncCron(request);
}

export async function POST(request: NextRequest) {
  return handleFullSyncCron(request);
}

async function handleFullSyncCron(request: NextRequest) {
  // 1. Fail-closed trigger authentication
  const auth = verifyCronRequestAuth(request);
  if (!auth.authorized) {
    return auth.response;
  }

  // 2. Enforce staging/non-production workflow dispatch isolation
  const disabledReason = getGitHubDispatchDisabledReason();
  if (disabledReason) {
    return NextResponse.json(
      {
        success: false,
        error: disabledReason,
        executionMode: "github_actions_runner",
      },
      { status: 403 }
    );
  }

  // 3. Verify dispatch capability
  const token = getGitHubDispatchToken();
  if (!token) {
    return NextResponse.json(
      {
        success: false,
        error:
          "Cron trigger authenticated, but GITHUB_DISPATCH_TOKEN is not configured on the server. Automated dispatch requires GITHUB_DISPATCH_TOKEN.",
        executionMode: "github_actions_runner",
      },
      { status: 503 }
    );
  }

  // 3. Dispatch data-sync workflow
  const dispatchResult = await dispatchGitHubSyncWorkflow({
    syncType: "full",
    reason: "Scheduled cron trigger: /api/cron/sync-all-sources",
  });

  if (!dispatchResult.success) {
    return NextResponse.json(
      {
        success: false,
        error: dispatchResult.error,
        executionMode: "github_actions_runner",
      },
      { status: 502 }
    );
  }

  return NextResponse.json(
    {
      success: true,
      message: "Full synchronization dispatched to GitHub Actions runner successfully.",
      executionMode: "github_actions_runner",
      workflow: dispatchResult.workflow,
      runUrl: dispatchResult.runUrl,
      timestamp: new Date().toISOString(),
    },
    { status: 202 }
  );
}
