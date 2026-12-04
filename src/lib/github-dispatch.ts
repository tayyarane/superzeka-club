import { getEnv } from "@/lib/env";

const DEFAULT_WORKFLOW_FILE = "autonomous-cron.yml";

export interface WorkflowDispatchResult {
  configured: boolean;
  dispatched: boolean;
  repo?: string;
  workflow?: string;
  error?: string;
}

/**
 * `GITHUB_PAT` ve `GITHUB_REPO` (örn. `tayyarane/superzeka-club`) env değişkenleri tanımlıysa
 * GitHub Actions `workflow_dispatch` API'sini doğrudan tetikler.
 * Tanımlı değilse `{ configured: false, dispatched: false }` döndürür; mevcut akış korunur.
 */
export async function tryTriggerGithubNewsroomWorkflow(
  ref = "main"
): Promise<WorkflowDispatchResult> {
  const [pat, repo, workflowFile] = await Promise.all([
    getEnv("GITHUB_PAT"),
    getEnv("GITHUB_REPO"),
    getEnv("GITHUB_WORKFLOW_FILE"),
  ]);

  if (!pat || !repo) {
    return { configured: false, dispatched: false };
  }

  const workflow = workflowFile || DEFAULT_WORKFLOW_FILE;
  const endpoint = `https://api.github.com/repos/${repo}/actions/workflows/${encodeURIComponent(
    workflow
  )}/dispatches`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${pat}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "SuperZekaClub-Admin/2.0",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ref }),
      signal: AbortSignal.timeout(12_000),
    });

    if (res.status === 204 || res.ok) {
      return {
        configured: true,
        dispatched: true,
        repo,
        workflow,
      };
    }

    const detail = await res.text().catch(() => "");
    return {
      configured: true,
      dispatched: false,
      repo,
      workflow,
      error: `GitHub workflow_dispatch HTTP ${res.status}: ${detail.slice(0, 180)}`,
    };
  } catch (err) {
    return {
      configured: true,
      dispatched: false,
      repo,
      workflow,
      error:
        err instanceof Error
          ? err.message
          : "GitHub workflow_dispatch bağlantı hatası",
    };
  }
}
