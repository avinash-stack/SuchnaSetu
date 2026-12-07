import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { verifyCronRequestAuth } from "../src/lib/auth/cron";
import {
  dispatchGitHubSyncWorkflow,
  getGitHubDispatchDisabledReason,
} from "../src/lib/github/dispatch";

async function withEnv(
  overrides: Record<string, string | undefined>,
  fn: () => Promise<void>
) {
  const prev: Record<string, string | undefined> = {};
  for (const [key, val] of Object.entries(overrides)) {
    prev[key] = process.env[key];
    if (val === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = val;
    }
  }
  try {
    await fn();
  } finally {
    for (const [key, val] of Object.entries(prev)) {
      if (val === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = val;
      }
    }
  }
}

async function runTests() {
  console.log("1. Testing fail-closed CRON_SECRET enforcement...");
  await withEnv({ CRON_SECRET: undefined }, async () => {
    const req = new NextRequest("https://suchnasetu-staging.workers.dev/api/revalidate");
    const res = verifyCronRequestAuth(req);
    assert.equal(res.authorized, false);
    if (!res.authorized) assert.equal(res.response.status, 503);
  });

  await withEnv({ CRON_SECRET: "   " }, async () => {
    const req = new NextRequest("https://suchnasetu-staging.workers.dev/api/cron/sync-news");
    const res = verifyCronRequestAuth(req);
    assert.equal(res.authorized, false);
    if (!res.authorized) assert.equal(res.response.status, 503);
  });

  await withEnv({ CRON_SECRET: "staging-cron-secret" }, async () => {
    const missingAuth = verifyCronRequestAuth(
      new NextRequest("https://suchnasetu-staging.workers.dev/api/revalidate")
    );
    assert.equal(missingAuth.authorized, false);
    if (!missingAuth.authorized) assert.equal(missingAuth.response.status, 401);

    const wrongBearer = verifyCronRequestAuth(
      new NextRequest("https://suchnasetu-staging.workers.dev/api/revalidate", {
        headers: { authorization: "Bearer wrong" },
      })
    );
    assert.equal(wrongBearer.authorized, false);
    if (!wrongBearer.authorized) assert.equal(wrongBearer.response.status, 401);

    const validBearer = verifyCronRequestAuth(
      new NextRequest("https://suchnasetu-staging.workers.dev/api/revalidate", {
        headers: { authorization: "Bearer staging-cron-secret" },
      })
    );
    assert.equal(validBearer.authorized, true);

    const validQuery = verifyCronRequestAuth(
      new NextRequest("https://suchnasetu-staging.workers.dev/api/revalidate?secret=staging-cron-secret")
    );
    assert.equal(validQuery.authorized, true);
  });

  console.log("2. Testing /api/revalidate and /api/cron/* route handlers fail closed...");
  const { POST: revalidatePost } = await import("../src/app/api/revalidate/route");
  const { GET: syncNewsGet } = await import("../src/app/api/cron/sync-news/route");
  const { POST: syncAllPost } = await import("../src/app/api/cron/sync-all-sources/route");

  await withEnv({ CRON_SECRET: undefined }, async () => {
    const r1 = await revalidatePost(
      new NextRequest("https://suchnasetu-staging.workers.dev/api/revalidate", { method: "POST" })
    );
    assert.equal(r1.status, 503);

    const r2 = await syncNewsGet(
      new NextRequest("https://suchnasetu-staging.workers.dev/api/cron/sync-news")
    );
    assert.equal(r2.status, 503);

    const r3 = await syncAllPost(
      new NextRequest("https://suchnasetu-staging.workers.dev/api/cron/sync-all-sources", {
        method: "POST",
      })
    );
    assert.equal(r3.status, 503);
  });

  await withEnv({ CRON_SECRET: "staging-cron-secret" }, async () => {
    const r1 = await revalidatePost(
      new NextRequest("https://suchnasetu-staging.workers.dev/api/revalidate?secret=bad", {
        method: "POST",
      })
    );
    assert.equal(r1.status, 401);

    const r2 = await syncNewsGet(
      new NextRequest("https://suchnasetu-staging.workers.dev/api/cron/sync-news?key=bad")
    );
    assert.equal(r2.status, 401);
  });

  console.log("3. Testing staging workflow dispatch isolation (never calls GitHub API)...");
  const originalFetch = globalThis.fetch;
  let fetchCalled = false;
  globalThis.fetch = (async () => {
    fetchCalled = true;
    throw new Error("fetch must not be called when staging blocks workflow dispatch");
  }) as typeof fetch;

  try {
    await withEnv(
      {
        APP_ENV: "staging",
        GITHUB_DISPATCH_ENABLED: undefined,
        GITHUB_DISPATCH_TOKEN: "simulated-token-not-real",
        CRON_SECRET: "staging-cron-secret",
      },
      async () => {
        const blocked = await dispatchGitHubSyncWorkflow({ syncType: "news" });
        assert.equal(blocked.success, false);
        assert.match(blocked.error || "", /disabled/i);

        const cronResp = await syncNewsGet(
          new NextRequest("https://suchnasetu-staging.workers.dev/api/cron/sync-news", {
            headers: { authorization: "Bearer staging-cron-secret" },
          })
        );
        assert.equal(cronResp.status, 403);
      }
    );

    await withEnv(
      {
        APP_ENV: undefined,
        CLOUDFLARE_ENV: undefined,
        GITHUB_DISPATCH_ENABLED: "false",
        GITHUB_DISPATCH_TOKEN: "simulated-token-not-real",
      },
      async () => {
        const blocked = await dispatchGitHubSyncWorkflow({ syncType: "full" });
        assert.equal(blocked.success, false);
        assert.match(blocked.error || "", /disabled/i);
      }
    );

    await withEnv(
      {
        NODE_ENV: "production",
        APP_ENV: undefined,
        CLOUDFLARE_ENV: undefined,
        GITHUB_DISPATCH_ENABLED: undefined,
        NEXT_PUBLIC_SITE_URL: "https://suchnasetu-staging.example.workers.dev",
        GITHUB_DISPATCH_TOKEN: "simulated-token-not-real",
      },
      async () => {
        const blocked = await dispatchGitHubSyncWorkflow({ syncType: "full" });
        assert.equal(blocked.success, false);
        assert.match(blocked.error || "", /non-production origin/i);
      }
    );

    await withEnv(
      {
        NODE_ENV: "production",
        APP_ENV: undefined,
        CLOUDFLARE_ENV: undefined,
        GITHUB_DISPATCH_ENABLED: undefined,
        NEXT_PUBLIC_SITE_URL: "https://suchnasetu.in",
        SITE_URL: "https://suchnasetu.in",
        NEXT_PUBLIC_APP_URL: "https://suchnasetu.in",
      },
      async () => {
        assert.equal(getGitHubDispatchDisabledReason(), null);
      }
    );

    assert.equal(fetchCalled, false, "GitHub API fetch must never run in blocked scenarios");
  } finally {
    globalThis.fetch = originalFetch;
  }

  console.log("ALL_STAGING_CONFIG_SECURITY_TESTS_PASSED");
}

runTests().catch((err) => {
  console.error("STAGING_CONFIG_SECURITY_TEST_FAILED:", err);
  process.exit(1);
});
