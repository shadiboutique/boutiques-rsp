/**
 * BOUTIQUE RSP – Cloudflare Worker backend
 * Replaces server.ts (Express + firebase-admin) so the whole app runs on Cloudflare.
 * Uses only Web APIs + Firebase REST (Identity Toolkit + Firestore), no Node.js needed.
 *
 * Secrets / variables (Cloudflare → Worker → Settings → Variables and Secrets):
 *   FIREBASE_SERVICE_ACCOUNT_JSON  (secret, REQUIRED)  full service-account key JSON
 *   MASTER_REGISTRATION_LOCK       (secret, recommended) your own Master Code
 *   MASTER_TOKEN_SECRET            (secret, recommended) any long random string
 *   SUPPORT_WHATSAPP_NUMBER        (variable, optional)
 */

interface Env {
  ASSETS?: { fetch(request: Request): Promise<Response> };
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;
  MASTER_REGISTRATION_LOCK?: string;
  MASTER_TOKEN_SECRET?: string;
  SUPPORT_WHATSAPP_NUMBER?: string;
}

// ---- Project constants (same values as firebase-applet-config.json) ----
const PROJECT_ID = 'gen-lang-client-0973000669';
const FIRESTORE_DB_ID = 'ai-studio-62d02251-185e-4db9-b68f-c6c1609ab236';
const WEB_API_KEY = 'AIzaSyBO5C5m-aydckOtn15HSu1GIUMnlrjEFKI'; // public client key
const MASTER_LOCK_SHA256_HEX = '501487aec404222cf3acbf6cdcb00d50513abc482f8d07e2d2c40f68f2aca8c5';

const IDTK = `https://identitytoolkit.googleapis.com/v1/projects/${PROJECT_ID}`;
const FS_ROOT = `projects/${PROJECT_ID}/databases/${FIRESTORE_DB_ID}/documents`;
const FS = `https://firestore.googleapis.com/v1/${FS_ROOT}`;

class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

// ---------------------------------------------------------------- helpers
const enc = new TextEncoder();

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

function b64url(bytes: ArrayBuffer | Uint8Array): string {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (const b of arr) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function b64urlDecode(str: string): Uint8Array {
  const pad = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(pad);
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function sha256(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)));
}

// ------------------------------------------------------- master lock + token
async function verifyMasterLockCode(env: Env, candidate: string): Promise<boolean> {
  const normalized = String(candidate || '').trim();
  if (!normalized) return false;
  const override = env.MASTER_REGISTRATION_LOCK?.trim();
  const expected = override ? await sha256(override) : hexToBytes(MASTER_LOCK_SHA256_HEX);
  return timingSafeEqual(expected, await sha256(normalized));
}

function getServiceAccount(env: Env): { client_email: string; private_key: string; private_key_id?: string } | null {
  const raw = env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const sa = JSON.parse(raw);
    if (!sa.client_email || !sa.private_key) return null;
    return sa;
  } catch {
    return null;
  }
}

// Workers are stateless, so the signing secret must be stable across requests.
function signingSecret(env: Env): string {
  return (
    env.MASTER_TOKEN_SECRET ||
    getServiceAccount(env)?.private_key ||
    env.MASTER_REGISTRATION_LOCK ||
    MASTER_LOCK_SHA256_HEX
  );
}

async function hmacKey(env: Env): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', enc.encode(signingSecret(env)), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
    'verify',
  ]);
}

async function signMasterToken(env: Env, payload: { scope: string; uid?: string; exp: number }): Promise<string> {
  const encoded = b64url(enc.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(env), enc.encode(encoded));
  return `${encoded}.${b64url(sig)}`;
}

async function verifyMasterToken(env: Env, token: string, expectedUid?: string): Promise<boolean> {
  if (!token || !token.includes('.')) return false;
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) return false;
  try {
    const ok = await crypto.subtle.verify('HMAC', await hmacKey(env), b64urlDecode(sig), enc.encode(encoded));
    if (!ok) return false;
    const parsed = JSON.parse(new TextDecoder().decode(b64urlDecode(encoded))) as { uid?: string; exp: number };
    if (!parsed.exp || Date.now() > parsed.exp) return false;
    if (expectedUid && parsed.uid && parsed.uid !== expectedUid) return false;
    return true;
  } catch {
    return false;
  }
}

async function isMasterAuthorized(env: Env, request: Request, body: any, uid?: string): Promise<boolean> {
  const headerToken = request.headers.get('x-master-lock-token') || '';
  if (headerToken && (await verifyMasterToken(env, headerToken, uid))) return true;
  const bodyCode = typeof body?.masterCode === 'string' ? body.masterCode : '';
  return bodyCode ? verifyMasterLockCode(env, bodyCode) : false;
}

// Best-effort per-isolate rate limiter
const attempts = new Map<string, { count: number; resetAt: number }>();
function rateLimitOk(key: string, max = 12, windowMs = 15 * 60 * 1000): boolean {
  const now = Date.now();
  const hit = attempts.get(key);
  if (!hit || now > hit.resetAt) {
    attempts.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (hit.count >= max) return false;
  hit.count += 1;
  return true;
}

// ------------------------------------------------ Google service-account auth
let tokenCache: { token: string; exp: number } | null = null;

function pemToDer(pem: string): ArrayBuffer {
  const body = pem.replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const bin = atob(body);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function getAccessToken(env: Env): Promise<string> {
  const sa = getServiceAccount(env);
  if (!sa) throw new ApiError(422, 'ADMIN_SDK_UNCONFIGURED', ADMIN_UNCONFIGURED_MSG);

  const nowSec = Math.floor(Date.now() / 1000);
  if (tokenCache && tokenCache.exp - 60 > nowSec) return tokenCache.token;

  const header = b64url(enc.encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claims = b64url(
    enc.encode(
      JSON.stringify({
        iss: sa.client_email,
        scope: 'https://www.googleapis.com/auth/cloud-platform',
        aud: 'https://oauth2.googleapis.com/token',
        iat: nowSec,
        exp: nowSec + 3600,
      })
    )
  );
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToDer(sa.private_key.replace(/\\n/g, '\n')),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = b64url(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, enc.encode(`${header}.${claims}`)));

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${sig}`,
    }),
  });
  const data = (await res.json()) as { access_token?: string; expires_in?: number; error_description?: string };
  if (!res.ok || !data.access_token) {
    throw new ApiError(502, 'GOOGLE_AUTH_FAILED', `Google service-account auth failed: ${data.error_description || res.status}`);
  }
  tokenCache = { token: data.access_token, exp: nowSec + (data.expires_in || 3600) };
  return data.access_token;
}

const ADMIN_UNCONFIGURED_MSG =
  'Firebase Admin credentials are not configured on this server yet. Add the FIREBASE_SERVICE_ACCOUNT_JSON secret to the Cloudflare Worker.';

async function gfetch(env: Env, url: string, init: RequestInit = {}): Promise<Response> {
  const token = await getAccessToken(env);
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  return fetch(url, { ...init, headers });
}

async function googleError(res: Response): Promise<string> {
  try {
    const d = (await res.json()) as any;
    return d?.error?.message || `Google API error (${res.status})`;
  } catch {
    return `Google API error (${res.status})`;
  }
}

// ------------------------------------------------------- Firestore REST
type FsValue = Record<string, any>;

function toFs(v: unknown): FsValue {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(toFs) } };
  if (typeof v === 'object') {
    const fields: Record<string, FsValue> = {};
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (val !== undefined) fields[k] = toFs(val);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(v) };
}

function fromFs(v: FsValue): any {
  if ('nullValue' in v) return null;
  if ('booleanValue' in v) return v.booleanValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(fromFs);
  if ('mapValue' in v) return fromFsFields(v.mapValue.fields || {});
  return null;
}

function fromFsFields(fields: Record<string, FsValue>): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [k, val] of Object.entries(fields)) out[k] = fromFs(val);
  return out;
}

function docUrl(path: string): string {
  return `${FS}/${path.split('/').map(encodeURIComponent).join('/')}`;
}

function fieldPath(key: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ? key : '`' + key.replace(/\\/g, '\\\\').replace(/`/g, '\\`') + '`';
}

async function fsGet(env: Env, path: string): Promise<Record<string, any> | null> {
  const res = await gfetch(env, docUrl(path));
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(502, 'FIRESTORE_ERROR', await googleError(res));
  const d = (await res.json()) as { fields?: Record<string, FsValue> };
  return fromFsFields(d.fields || {});
}

/** Replace the whole document, or (merge=true) only the given top-level fields. */
async function fsSet(env: Env, path: string, data: Record<string, unknown>, merge = false): Promise<void> {
  const fields = (toFs(data) as any).mapValue.fields;
  let url = docUrl(path);
  if (merge) {
    const mask = Object.keys(fields)
      .map((k) => `updateMask.fieldPaths=${encodeURIComponent(fieldPath(k))}`)
      .join('&');
    url += `?${mask}`;
  }
  const res = await gfetch(env, url, { method: 'PATCH', body: JSON.stringify({ fields }) });
  if (!res.ok) throw new ApiError(502, 'FIRESTORE_ERROR', await googleError(res));
}

async function fsDelete(env: Env, path: string): Promise<void> {
  const res = await gfetch(env, docUrl(path), { method: 'DELETE' });
  if (!res.ok && res.status !== 404) throw new ApiError(502, 'FIRESTORE_ERROR', await googleError(res));
}

async function fsList(env: Env, collectionPath: string): Promise<Record<string, any>[]> {
  const out: Record<string, any>[] = [];
  let pageToken = '';
  do {
    const url = `${docUrl(collectionPath)}?pageSize=300${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`;
    const res = await gfetch(env, url);
    if (res.status === 404) return out;
    if (!res.ok) throw new ApiError(502, 'FIRESTORE_ERROR', await googleError(res));
    const d = (await res.json()) as { documents?: { fields?: Record<string, FsValue> }[]; nextPageToken?: string };
    for (const doc of d.documents || []) out.push(fromFsFields(doc.fields || {}));
    pageToken = d.nextPageToken || '';
  } while (pageToken);
  return out;
}

// ------------------------------------------------- Firebase Auth (Identity Toolkit)
interface AuthUser {
  localId: string;
  email?: string;
  disabled?: boolean;
}

async function authGetByEmail(env: Env, email: string): Promise<AuthUser | null> {
  const res = await gfetch(env, `${IDTK}/accounts:lookup`, { method: 'POST', body: JSON.stringify({ email: [email] }) });
  if (!res.ok) throw new ApiError(502, 'AUTH_ERROR', await googleError(res));
  const d = (await res.json()) as { users?: AuthUser[] };
  return d.users?.[0] || null;
}

async function authCreate(env: Env, email: string, password: string, displayName: string): Promise<AuthUser> {
  const res = await gfetch(env, `${IDTK}/accounts`, {
    method: 'POST',
    body: JSON.stringify({ email, password, displayName, emailVerified: false }),
  });
  if (!res.ok) {
    const msg = await googleError(res);
    if (msg.includes('EMAIL_EXISTS')) throw new ApiError(409, 'EMAIL_EXISTS', 'A Firebase account with this email already exists.');
    if (msg.includes('WEAK_PASSWORD')) throw new ApiError(400, 'WEAK_PASSWORD', 'Password is too weak (minimum 6 characters).');
    if (msg.includes('INVALID_EMAIL')) throw new ApiError(400, 'INVALID_EMAIL', 'That email address is not valid.');
    throw new ApiError(502, 'AUTH_ERROR', msg);
  }
  const d = (await res.json()) as AuthUser;
  return { localId: d.localId, email };
}

async function authUpdate(env: Env, body: Record<string, unknown>): Promise<void> {
  const res = await gfetch(env, `${IDTK}/accounts:update`, { method: 'POST', body: JSON.stringify(body) });
  if (!res.ok) throw new ApiError(502, 'AUTH_ERROR', await googleError(res));
}

async function authDelete(env: Env, localId: string): Promise<void> {
  const res = await gfetch(env, `${IDTK}/accounts:delete`, { method: 'POST', body: JSON.stringify({ localId }) });
  if (!res.ok) {
    const msg = await googleError(res);
    if (!msg.includes('USER_NOT_FOUND')) throw new ApiError(502, 'AUTH_ERROR', msg);
  }
}

/** Validates a Firebase ID token with Google and returns the user. */
async function verifyIdToken(idToken: string): Promise<{ uid: string; email: string }> {
  const res = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${WEB_API_KEY}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ idToken }),
  });
  if (!res.ok) throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required. Please sign in again.');
  const d = (await res.json()) as { users?: AuthUser[] };
  const user = d.users?.[0];
  if (!user || user.disabled) throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required. Please sign in again.');
  return { uid: user.localId, email: user.email || '' };
}

// ---------------------------------------------------------------- auth guard
async function requireShopOwner(env: Env, request: Request) {
  if (!getServiceAccount(env)) throw new ApiError(422, 'ADMIN_SDK_UNCONFIGURED', ADMIN_UNCONFIGURED_MSG);
  const header = request.headers.get('authorization') || '';
  const idToken = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!idToken) throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required. Please sign in again.');

  const decoded = await verifyIdToken(idToken);
  const map = await fsGet(env, `user_shops/${decoded.uid}`);
  if (!map?.shopId) throw new ApiError(401, 'FORBIDDEN', 'Only an active Shop Owner can perform this action.');
  const member = await fsGet(env, `shops/${map.shopId}/users/${decoded.uid}`);
  if (!member || member.status !== 'active' || member.role !== 'owner') {
    throw new ApiError(401, 'FORBIDDEN', 'Only an active Shop Owner can perform this action.');
  }
  return { uid: decoded.uid, email: decoded.email, shopId: map.shopId as string };
}

async function readBody(request: Request): Promise<any> {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

// ------------------------------------------------------------------- routes
async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, '');
  const method = request.method.toUpperCase();
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';

  const methodNotAllowed = (allowed: string) =>
    new Response(JSON.stringify({ ok: false, error: `Method ${method} not allowed on ${path}.` }), {
      status: 405,
      headers: { 'Content-Type': 'application/json', Allow: allowed },
    });

  try {
    // ---- health
    if (path === '/api/health') {
      if (method !== 'GET' && method !== 'HEAD') return methodNotAllowed('GET');
      const configured = Boolean(getServiceAccount(env));
      return json({
        ok: true,
        adminConfigured: configured,
        adminMessage: configured ? null : ADMIN_UNCONFIGURED_MSG,
        projectId: PROJECT_ID,
      });
    }

    // ---- verify master lock
    if (path === '/api/auth/verify-master-lock') {
      if (method !== 'POST') return methodNotAllowed('POST');
      if (!rateLimitOk(`master:${ip}`)) {
        return json({ ok: false, error: 'Too many verification attempts. Please wait 15 minutes.' }, 429);
      }
      const body = await readBody(request);
      const code = typeof body?.code === 'string' ? body.code : '';
      const uid = typeof body?.uid === 'string' ? body.uid : undefined;
      if (!(await verifyMasterLockCode(env, code))) {
        return json({ ok: false, error: 'Invalid Master Registration Lock code.' }, 401);
      }
      const masterToken = await signMasterToken(env, {
        scope: 'master_registration_lock',
        uid,
        exp: Date.now() + 10 * 60 * 1000,
      });
      return json({ ok: true, masterToken, expiresInSeconds: 600 });
    }

    // ---- bootstrap first owner
    if (path === '/api/admin/bootstrap-owner') {
      if (method !== 'POST') return methodNotAllowed('POST');
      if (!rateLimitOk(`bootstrap:${ip}`, 8)) {
        return json({ ok: false, error: 'Too many setup attempts. Try again later.' }, 429);
      }
      if (!getServiceAccount(env)) throw new ApiError(422, 'ADMIN_SDK_UNCONFIGURED', ADMIN_UNCONFIGURED_MSG);
      const body = await readBody(request);
      if (!(await isMasterAuthorized(env, request, body))) {
        return json({ ok: false, error: 'Valid Master Registration Lock verification is required.' }, 401);
      }

      const cleanEmail = String(body.email || '').trim().toLowerCase();
      const cleanShopName = String(body.shopName || 'SHADI BOUTIQUES').trim();
      const cleanOwnerName = String(body.ownerName || 'RANA ASIM').trim();
      const cleanPassword = String(body.password || '');
      let shopId =
        String(body.shopId || 'boutique-rsp')
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_-]/g, '-')
          .replace(/-+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 64) || 'boutique-rsp';

      if (!cleanEmail || cleanPassword.length < 6) {
        return json({ ok: false, error: 'Valid email and password (min 6 characters) are required.' }, 400);
      }

      let authUser = await authGetByEmail(env, cleanEmail);
      if (!authUser) {
        authUser = await authCreate(env, cleanEmail, cleanPassword, cleanOwnerName);
      } else {
        // Login already exists (earlier attempt, Google sign-in, forgotten password):
        // the Master Code holder sets the password entered in this form.
        await authUpdate(env, {
          localId: authUser.localId,
          password: cleanPassword,
          displayName: cleanOwnerName,
          disableUser: false,
        });
      }
      const uid = authUser.localId;

      let existingShop = await fsGet(env, `shops/${shopId}`);
      if (existingShop && existingShop.ownerUid !== uid) {
        // Shop ID already belongs to another owner: give this owner a new, unique shop.
        const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 6);
        shopId = `${shopId.slice(0, 50)}-${suffix}`;
        existingShop = null;
      }

      const nowIso = new Date().toISOString();
      await fsSet(
        env,
        `shops/${shopId}`,
        {
          id: shopId,
          name: cleanShopName,
          ownerUid: uid,
          ownerEmail: cleanEmail,
          createdAt: existingShop?.createdAt || nowIso,
          updatedAt: nowIso,
        },
        true
      );

      const userDoc = {
        uid,
        shopId,
        email: cleanEmail,
        name: cleanOwnerName,
        role: 'owner',
        status: 'active',
        phone: String(body.phone || '').trim(),
        title: 'Proprietor & Owner',
        permissions: 'Full unrestricted administrative, user, security & financial access',
        permissionFlags: {
          canViewFinancials: true,
          canManageInventory: true,
          canManageBookings: true,
          canManageHandoversReturns: true,
          canManageSales: true,
          canManageCustomers: true,
          canManageCustomOrders: true,
          canDeleteRecords: true,
          canManageSettings: true,
          canManageWebsite: true,
        },
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      await fsSet(env, `shops/${shopId}/users/${uid}`, userDoc);
      await fsSet(env, `user_shops/${uid}`, { uid, shopId, role: 'owner', status: 'active', updatedAt: nowIso });
      return json({ ok: true, shopId, user: userDoc });
    }

    // ---- users collection
    if (path === '/api/admin/users') {
      if (method === 'GET') {
        const caller = await requireShopOwner(env, request);
        return json({ ok: true, users: await fsList(env, `shops/${caller.shopId}/users`) });
      }
      if (method === 'POST') {
        const caller = await requireShopOwner(env, request);
        const body = await readBody(request);
        if (!(await isMasterAuthorized(env, request, body, caller.uid))) {
          return json(
            {
              ok: false,
              code: 'MASTER_LOCK_REQUIRED',
              error: 'Master Registration Lock verification is required before registering a user.',
            },
            401
          );
        }
        const cleanEmail = String(body.email || '').trim().toLowerCase();
        const cleanName = String(body.name || '').trim();
        const cleanPassword = String(body.password || '');
        const role = ['owner', 'manager', 'staff'].includes(body.role) ? body.role : 'staff';
        if (!cleanEmail || !cleanName || cleanPassword.length < 6) {
          return json({ ok: false, error: 'Name, valid email, and password (minimum 6 characters) are required.' }, 400);
        }
        const created = await authCreate(env, cleanEmail, cleanPassword, cleanName);
        const nowIso = new Date().toISOString();
        const newUserDoc = {
          uid: created.localId,
          shopId: caller.shopId,
          email: cleanEmail,
          name: cleanName,
          role,
          status: 'active',
          phone: String(body.phone || '').trim(),
          title: String(body.title || '').trim(),
          permissions: String(body.permissions || '').trim(),
          permissionFlags: body.permissionFlags || {},
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await fsSet(env, `shops/${caller.shopId}/users/${created.localId}`, newUserDoc);
        await fsSet(env, `user_shops/${created.localId}`, {
          uid: created.localId,
          shopId: caller.shopId,
          role,
          status: 'active',
          updatedAt: nowIso,
        });
        return json({ ok: true, user: newUserDoc });
      }
      return methodNotAllowed('GET, POST');
    }

    // ---- single user
    const userMatch = path.match(/^\/api\/admin\/users\/([^/]+)$/);
    if (userMatch) {
      const targetUid = decodeURIComponent(userMatch[1]);

      if (method === 'PATCH') {
        const caller = await requireShopOwner(env, request);
        const body = await readBody(request);
        if (!(await isMasterAuthorized(env, request, body, caller.uid))) {
          return json(
            {
              ok: false,
              code: 'MASTER_LOCK_REQUIRED',
              error: 'Master Registration Lock verification is required before editing a user.',
            },
            401
          );
        }
        const userPath = `shops/${caller.shopId}/users/${targetUid}`;
        const current = await fsGet(env, userPath);
        if (!current) return json({ ok: false, error: 'User account not found in this shop.' }, 404);

        const { name, role, status, phone, title, permissions, permissionFlags } = body;
        if (current.role === 'owner' && ((role && role !== 'owner') || status === 'deactivated')) {
          const all = await fsList(env, `shops/${caller.shopId}/users`);
          const activeOwners = all.filter((u) => u.role === 'owner' && u.status === 'active');
          if (activeOwners.length <= 1) {
            return json({ ok: false, error: 'Cannot downgrade or deactivate the sole active Owner.' }, 400);
          }
        }

        const nowIso = new Date().toISOString();
        const nextRole = role || current.role;
        const nextStatus = status || current.status || 'active';
        const updates: Record<string, unknown> = { role: nextRole, status: nextStatus, updatedAt: nowIso };
        if (typeof name === 'string') updates.name = name.trim();
        if (typeof phone === 'string') updates.phone = phone.trim();
        if (typeof title === 'string') updates.title = title.trim();
        if (typeof permissions === 'string') updates.permissions = permissions.trim();
        if (permissionFlags && typeof permissionFlags === 'object') updates.permissionFlags = permissionFlags;

        await fsSet(env, userPath, updates, true);
        await fsSet(
          env,
          `user_shops/${targetUid}`,
          { uid: targetUid, shopId: caller.shopId, role: nextRole, status: nextStatus, updatedAt: nowIso },
          true
        );

        const authUpdates: Record<string, unknown> = { localId: targetUid, disableUser: nextStatus === 'deactivated' };
        if (typeof name === 'string' && name.trim()) authUpdates.displayName = name.trim();
        if (nextStatus === 'deactivated') authUpdates.validSince = String(Math.floor(Date.now() / 1000));
        await authUpdate(env, authUpdates);

        return json({ ok: true, user: await fsGet(env, userPath) });
      }

      if (method === 'DELETE') {
        const caller = await requireShopOwner(env, request);
        const body = await readBody(request);
        if (!(await isMasterAuthorized(env, request, body, caller.uid))) {
          return json(
            {
              ok: false,
              code: 'MASTER_LOCK_REQUIRED',
              error: 'Master Registration Lock verification is required before removing a user.',
            },
            401
          );
        }
        if (targetUid === caller.uid) {
          return json({ ok: false, error: 'You cannot delete your own active Owner account.' }, 400);
        }
        const userPath = `shops/${caller.shopId}/users/${targetUid}`;
        const target = await fsGet(env, userPath);
        if (!target) return json({ ok: false, error: 'User account not found.' }, 404);
        if (target.role === 'owner') {
          const all = await fsList(env, `shops/${caller.shopId}/users`);
          if (all.filter((u) => u.role === 'owner' && u.status === 'active').length <= 1) {
            return json({ ok: false, error: 'Cannot remove the sole active Owner account.' }, 400);
          }
        }
        await fsDelete(env, userPath);
        await fsDelete(env, `user_shops/${targetUid}`);
        await authDelete(env, targetUid);
        return json({ ok: true });
      }
      return methodNotAllowed('PATCH, DELETE');
    }

    // ---- website webhook relay
    if (path === '/api/website/webhook') {
      if (method !== 'POST') return methodNotAllowed('POST');
      const { webhookUrl, payload } = await readBody(request);
      if (!webhookUrl || !/^https?:\/\//i.test(webhookUrl)) {
        return json({ ok: false, error: 'Valid https:// webhook URL required.' }, 400);
      }
      try {
        const r = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload || {}),
        });
        return json({ ok: r.ok, status: r.status });
      } catch (err) {
        return json({ ok: false, error: err instanceof Error ? err.message : 'External website webhook failed.' }, 422);
      }
    }

    // ---- WhatsApp support redirect
    if (path === '/api/support/whatsapp') {
      const digits = (env.SUPPORT_WHATSAPP_NUMBER || '923285502671').replace(/\D/g, '');
      const msg = encodeURIComponent('Assalam-o-Alaikum! I need assistance with SHADI BOUTIQUES.');
      return Response.redirect(`https://wa.me/${digits}?text=${msg}`, 302);
    }

    return json({ ok: false, error: 'API endpoint not found.' }, 404);
  } catch (err) {
    if (err instanceof ApiError) {
      return json({ ok: false, code: err.code, error: err.message }, err.status);
    }
    return json({ ok: false, code: 'BAD_REQUEST', error: err instanceof Error ? err.message : String(err) }, 400);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/')) return handleApi(request, env);
    if (env.ASSETS) return env.ASSETS.fetch(request);
    return new Response('Not found', { status: 404 });
  },
};
