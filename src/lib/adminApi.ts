import { UserPermissionFlags, UserProfile, UserRole } from '../types';

const BASE_URL = (import.meta.env.VITE_CLOUD_FUNCTIONS_BASE_URL || '').replace(/\/+$/, '');

function apiUrl(path: string): string {
  if (BASE_URL) {
    // Cloud function maps /auth/... & /admin/... directly
    return `${BASE_URL}${path.replace(/^\/api/, '')}`;
  }
  return path;
}

function isHtmlPayload(res: Response, text: string): boolean {
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  const trimmed = text.trim().toLowerCase();
  return (
    ct.includes('text/html') ||
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<html') ||
    trimmed.includes('<title>starting server')
  );
}

const STATIC_HOST_MESSAGE =
  'The boutique backend (/api) is not running on this host. Deploy the included Cloudflare Worker (see DEPLOY-CLOUDFLARE.md) or set VITE_CLOUD_FUNCTIONS_BASE_URL. You can still sign in with an App Password.';

async function parseJsonSafe(res: Response) {
  const text = await res.text();
  // Static hosts (Cloudflare assets, GitHub Pages...) answer POST /api/* with an empty/plain 404 or 405.
  const looksJson = (res.headers.get('content-type') || '').toLowerCase().includes('json');
  if ((res.status === 404 || res.status === 405) && !looksJson) {
    return { ok: false, staticHost: true, error: STATIC_HOST_MESSAGE };
  }
  if (isHtmlPayload(res, text)) {
    const isBooting = text.toLowerCase().includes('starting server');
    if (res.status === 404 || res.status === 405) {
      return {
        ok: false,
        staticHost: true,
        error: STATIC_HOST_MESSAGE,
      };
    }
    return {
      ok: false,
      isHtmlWarmup: isBooting || res.status === 502 || res.status === 503 || res.status === 504,
      error: isBooting
        ? 'The boutique server is starting up. Please wait 2–3 seconds and try again.'
        : `Server returned an unexpected HTML page (HTTP ${res.status}). Please retry in a moment.`,
    };
  }
  try {
    return JSON.parse(text);
  } catch {
    return {
      ok: false,
      error: text.slice(0, 200) || `Request failed (${res.status})`,
    };
  }
}

async function fetchApiJson(path: string, init?: RequestInit, maxRetries = 7) {
  const delays = [800, 1200, 1500, 2000, 2500, 3000, 3500];
  let lastResult: { ok: boolean; error?: string; [key: string]: any } = {
    ok: false,
    error: 'Unable to reach boutique backend server.',
  };

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const res = await fetch(apiUrl(path), init);
      const parsed = await parseJsonSafe(res);
      const shouldRetry =
        attempt < maxRetries &&
        !parsed?.staticHost &&
        (parsed?.isHtmlWarmup || res.status === 502 || res.status === 503 || res.status === 504);

      // Avoid retrying intentional JSON 503 from ADMIN_SDK_UNCONFIGURED
      if (parsed?.code === 'ADMIN_SDK_UNCONFIGURED' || parsed?.staticHost) {
        return parsed;
      }

      if (!shouldRetry) {
        if (parsed && typeof parsed === 'object' && 'isHtmlWarmup' in parsed) {
          delete parsed.isHtmlWarmup;
        }
        return parsed;
      }
      lastResult = parsed;
    } catch (err) {
      lastResult = {
        ok: false,
        error: err instanceof Error ? err.message : 'Network connection failed. Please retry.',
      };
      if (attempt >= maxRetries) {
        return lastResult;
      }
    }
    await new Promise((resolve) => setTimeout(resolve, delays[attempt] || 1500));
  }

  return lastResult;
}

export async function checkServerHealth(): Promise<{
  ok: boolean;
  adminConfigured: boolean;
  staticHost?: boolean;
  adminMessage?: string | null;
}> {
  try {
    return await fetchApiJson('/api/health', undefined, 0);
  } catch {
    return { ok: false, adminConfigured: false, adminMessage: 'Backend unreachable.' };
  }
}

export async function verifyMasterLockBackend(
  code: string,
  uid?: string
): Promise<{ ok: boolean; masterToken?: string; error?: string }> {
  return await fetchApiJson('/api/auth/verify-master-lock', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, uid }),
  });
}

export async function bootstrapOwnerBackend(params: {
  masterToken: string;
  shopName: string;
  shopId?: string;
  ownerName: string;
  email: string;
  password: string;
  phone?: string;
}): Promise<{ ok: boolean; shopId?: string; user?: UserProfile; code?: string; error?: string }> {
  return await fetchApiJson('/api/admin/bootstrap-owner', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-master-lock-token': params.masterToken,
    },
    body: JSON.stringify({
      shopName: params.shopName,
      shopId: params.shopId,
      ownerName: params.ownerName,
      email: params.email,
      password: params.password,
      phone: params.phone,
    }),
  });
}

export async function fetchShopUsersBackend(
  idToken: string
): Promise<{ ok: boolean; users?: UserProfile[]; code?: string; error?: string }> {
  return await fetchApiJson('/api/admin/users', {
    headers: { Authorization: `Bearer ${idToken}` },
  });
}

export async function createShopUserBackend(
  idToken: string,
  masterToken: string,
  payload: {
    email: string;
    password: string;
    name: string;
    role: UserRole;
    phone?: string;
    title?: string;
    permissions?: string;
    permissionFlags?: Partial<UserPermissionFlags>;
  }
): Promise<{ ok: boolean; user?: UserProfile; code?: string; error?: string }> {
  return await fetchApiJson('/api/admin/users', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      'x-master-lock-token': masterToken,
    },
    body: JSON.stringify(payload),
  });
}

export async function updateShopUserBackend(
  idToken: string,
  masterToken: string,
  targetUid: string,
  payload: {
    name?: string;
    role?: UserRole;
    status?: 'active' | 'deactivated';
    phone?: string;
    title?: string;
    permissions?: string;
    permissionFlags?: Partial<UserPermissionFlags>;
  }
): Promise<{ ok: boolean; user?: UserProfile; code?: string; error?: string }> {
  return await fetchApiJson(`/api/admin/users/${encodeURIComponent(targetUid)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
      'x-master-lock-token': masterToken,
    },
    body: JSON.stringify(payload),
  });
}

export async function deleteShopUserBackend(
  idToken: string,
  masterToken: string,
  targetUid: string
): Promise<{ ok: boolean; code?: string; error?: string }> {
  return await fetchApiJson(`/api/admin/users/${encodeURIComponent(targetUid)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'x-master-lock-token': masterToken,
    },
  });
}

export async function relayWebsiteWebhook(webhookUrl: string, payload: unknown): Promise<{ ok: boolean; error?: string }> {
  return await fetchApiJson(
    '/api/website/webhook',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhookUrl, payload }),
    },
    1
  );
}
