import { onRequest } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';
import { initializeApp, getApp } from 'firebase-admin/app';
import { getAuth, type UserRecord } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import express from 'express';
import cors from 'cors';
import crypto from 'crypto';

initializeApp();

const MASTER_LOCK_SECRET = defineSecret('MASTER_REGISTRATION_LOCK');
const MASTER_TOKEN_SECRET = defineSecret('MASTER_TOKEN_SECRET');
const DESIGNATED_DB_ID = 'ai-studio-62d02251-185e-4db9-b68f-c6c1609ab236';
const FALLBACK_SHA256_HEX = '501487aec404222cf3acbf6cdcb00d50513abc482f8d07e2d2c40f68f2aca8c5';

function getDb() {
  return getFirestore(getApp(), DESIGNATED_DB_ID);
}

function verifyLock(candidate: string): boolean {
  const clean = String(candidate || '').trim();
  if (!clean) return false;
  let secretValue = '';
  try {
    secretValue = MASTER_LOCK_SECRET.value()?.trim() || '';
  } catch {
    secretValue = '';
  }
  const expected = secretValue
    ? crypto.createHash('sha256').update(secretValue).digest()
    : Buffer.from(FALLBACK_SHA256_HEX, 'hex');
  const actual = crypto.createHash('sha256').update(clean).digest();
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function getSigningSecret(): string {
  try {
    return MASTER_TOKEN_SECRET.value() || FALLBACK_SHA256_HEX;
  } catch {
    return FALLBACK_SHA256_HEX;
  }
}

function signToken(uid: string | undefined): string {
  const payload = Buffer.from(
    JSON.stringify({ uid, exp: Date.now() + 10 * 60 * 1000 }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string, expectedUid?: string): boolean {
  const [payload, sig] = String(token || '').split('.');
  if (!payload || !sig) return false;
  const expected = crypto.createHmac('sha256', getSigningSecret()).update(payload).digest('base64url');
  const b1 = Buffer.from(sig);
  const b2 = Buffer.from(expected);
  if (b1.length !== b2.length || !crypto.timingSafeEqual(b1, b2)) return false;
  const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
    uid?: string;
    exp: number;
  };
  if (Date.now() > parsed.exp) return false;
  if (expectedUid && parsed.uid && parsed.uid !== expectedUid) return false;
  return true;
}

const api = express();
api.use(cors({ origin: true }));
api.use(express.json());

async function requireOwner(req: express.Request) {
  const header = req.headers.authorization || '';
  const idToken = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!idToken) throw new Error('UNAUTHORIZED');
  const decoded = await getAuth().verifyIdToken(idToken);
  const db = getDb();
  const mapSnap = await db.doc(`user_shops/${decoded.uid}`).get();
  if (!mapSnap.exists) throw new Error('FORBIDDEN');
  const { shopId } = mapSnap.data() as { shopId: string };
  const memberSnap = await db.doc(`shops/${shopId}/users/${decoded.uid}`).get();
  const member = memberSnap.data() as { role: string; status: string } | undefined;
  if (!member || member.status !== 'active' || member.role !== 'owner') throw new Error('FORBIDDEN');
  return { uid: decoded.uid, shopId };
}

api.post('/auth/verify-master-lock', (req, res) => {
  const code = typeof req.body?.code === 'string' ? req.body.code : '';
  const uid = typeof req.body?.uid === 'string' ? req.body.uid : undefined;
  if (!verifyLock(code)) {
    res.status(403).json({ ok: false, error: 'Invalid Master Registration Lock code.' });
    return;
  }
  res.json({ ok: true, masterToken: signToken(uid), expiresInSeconds: 600 });
});

api.post('/admin/bootstrap-owner', async (req, res) => {
  try {
    const token = String(req.headers['x-master-lock-token'] || '');
    const code = typeof req.body?.masterCode === 'string' ? req.body.masterCode : '';
    if (!verifyToken(token) && !verifyLock(code)) {
      res.status(403).json({ ok: false, error: 'Master Registration Lock required.' });
      return;
    }
    const { shopName, ownerName, email, password, phone } = req.body;
    const cleanEmail = String(email || '').trim().toLowerCase();
    let userRecord: UserRecord;
    try {
      userRecord = await getAuth().getUserByEmail(cleanEmail);
    } catch {
      userRecord = await getAuth().createUser({
        email: cleanEmail,
        password: String(password),
        displayName: String(ownerName || 'RANA ASIM'),
      });
    }
    const db = getDb();
    const shopId = 'shadi-boutiques-main';
    const nowIso = new Date().toISOString();
    await db.doc(`shops/${shopId}`).set(
      { id: shopId, name: shopName || 'SHADI BOUTIQUES', ownerUid: userRecord.uid, ownerEmail: cleanEmail, createdAt: nowIso, updatedAt: nowIso },
      { merge: true }
    );
    const userDoc = {
      uid: userRecord.uid,
      shopId,
      email: cleanEmail,
      name: ownerName || 'RANA ASIM',
      role: 'owner',
      status: 'active',
      phone: phone || '',
      title: 'Proprietor & Owner',
      permissions: 'Full unrestricted administrative & financial access',
      permissionFlags: {
        canViewFinancials: true, canManageInventory: true, canManageBookings: true,
        canManageHandoversReturns: true, canManageSales: true, canManageCustomers: true,
        canManageCustomOrders: true, canDeleteRecords: true, canManageSettings: true, canManageWebsite: true,
      },
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await db.doc(`shops/${shopId}/users/${userRecord.uid}`).set(userDoc);
    await db.doc(`user_shops/${userRecord.uid}`).set({ uid: userRecord.uid, shopId, role: 'owner', status: 'active', updatedAt: nowIso });
    res.json({ ok: true, shopId, user: userDoc });
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Bootstrap failed' });
  }
});

api.post('/admin/users', async (req, res) => {
  try {
    const caller = await requireOwner(req);
    const token = String(req.headers['x-master-lock-token'] || '');
    const code = typeof req.body?.masterCode === 'string' ? req.body.masterCode : '';
    if (!verifyToken(token, caller.uid) && !verifyLock(code)) {
      res.status(403).json({ ok: false, error: 'Master Registration Lock required.' });
      return;
    }
    const { email, password, name, role, phone, title, permissions, permissionFlags } = req.body;
    const cleanEmail = String(email || '').trim().toLowerCase();
    const userRecord = await getAuth().createUser({ email: cleanEmail, password: String(password), displayName: String(name) });
    const db = getDb();
    const nowIso = new Date().toISOString();
    const userDoc = {
      uid: userRecord.uid, shopId: caller.shopId, email: cleanEmail, name: String(name),
      role: role || 'staff', status: 'active', phone: phone || '', title: title || '',
      permissions: permissions || '', permissionFlags: permissionFlags || {}, createdAt: nowIso, updatedAt: nowIso,
    };
    await db.doc(`shops/${caller.shopId}/users/${userRecord.uid}`).set(userDoc);
    await db.doc(`user_shops/${userRecord.uid}`).set({ uid: userRecord.uid, shopId: caller.shopId, role: userDoc.role, status: 'active', updatedAt: nowIso });
    res.json({ ok: true, user: userDoc });
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Create user failed' });
  }
});

api.patch('/admin/users/:uid', async (req, res) => {
  try {
    const caller = await requireOwner(req);
    const token = String(req.headers['x-master-lock-token'] || '');
    const code = typeof req.body?.masterCode === 'string' ? req.body.masterCode : '';
    if (!verifyToken(token, caller.uid) && !verifyLock(code)) {
      res.status(403).json({ ok: false, error: 'Master Registration Lock required.' });
      return;
    }
    const targetUid = req.params.uid;
    const db = getDb();
    const ref = db.doc(`shops/${caller.shopId}/users/${targetUid}`);
    const nowIso = new Date().toISOString();
    const { name, role, status, phone, title, permissions, permissionFlags } = req.body;
    await ref.set({ name, role, status, phone, title, permissions, permissionFlags, updatedAt: nowIso }, { merge: true });
    await db.doc(`user_shops/${targetUid}`).set({ uid: targetUid, shopId: caller.shopId, role, status, updatedAt: nowIso }, { merge: true });
    await getAuth().updateUser(targetUid, { disabled: status === 'deactivated' });
    if (status === 'deactivated') await getAuth().revokeRefreshTokens(targetUid);
    const updated = await ref.get();
    res.json({ ok: true, user: updated.data() });
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Update user failed' });
  }
});

api.delete('/admin/users/:uid', async (req, res) => {
  try {
    const caller = await requireOwner(req);
    const token = String(req.headers['x-master-lock-token'] || '');
    const code = typeof req.body?.masterCode === 'string' ? req.body.masterCode : '';
    if (!verifyToken(token, caller.uid) && !verifyLock(code)) {
      res.status(403).json({ ok: false, error: 'Master Registration Lock required.' });
      return;
    }
    const targetUid = req.params.uid;
    const db = getDb();
    await db.doc(`shops/${caller.shopId}/users/${targetUid}`).delete();
    await db.doc(`user_shops/${targetUid}`).delete();
    await getAuth().deleteUser(targetUid).catch(() => {});
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'Delete user failed' });
  }
});

export const shadiApi = onRequest(
  { secrets: [MASTER_LOCK_SECRET, MASTER_TOKEN_SECRET], region: 'asia-south1' },
  api
);
