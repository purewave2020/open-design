// Client for the daemon's AIMIX platform-integration management API
// (Settings → 平台能力). The CLI mirror is `od platform`.

import type {
  PlatformAgentOverviewResponse,
  PlatformAgentSelfTestResponse,
  UpdatePlatformAgentConfigRequest,
  UpdatePlatformAgentConfigResponse,
} from '@open-design/contracts';

async function readError(resp: Response): Promise<string> {
  const body = await resp.json().catch(() => null) as { error?: { message?: unknown } | string } | null;
  if (body && typeof body.error === 'object' && typeof body.error?.message === 'string') return body.error.message;
  if (body && typeof body.error === 'string') return body.error;
  return `HTTP ${resp.status}`;
}

export async function fetchPlatformOverview(origin?: string): Promise<PlatformAgentOverviewResponse> {
  const query = origin ? `?origin=${encodeURIComponent(origin)}` : '';
  const resp = await fetch(`/api/platform/overview${query}`);
  if (!resp.ok) throw new Error(await readError(resp));
  return await resp.json() as PlatformAgentOverviewResponse;
}

export async function updatePlatformConfig(
  patch: UpdatePlatformAgentConfigRequest,
): Promise<UpdatePlatformAgentConfigResponse> {
  const resp = await fetch('/api/platform/config', {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(patch),
  });
  if (!resp.ok) throw new Error(await readError(resp));
  return await resp.json() as UpdatePlatformAgentConfigResponse;
}

export async function runPlatformSelfTest(): Promise<PlatformAgentSelfTestResponse> {
  const resp = await fetch('/api/platform/self-test', { method: 'POST' });
  if (!resp.ok) throw new Error(await readError(resp));
  return await resp.json() as PlatformAgentSelfTestResponse;
}
