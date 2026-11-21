// server.ts
import express from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import dotenv from "dotenv";
import { fileURLToPath } from "url";
import { initializeApp, cert, applicationDefault, getApps, getApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore as getAdminFirestore } from "firebase-admin/firestore";
import { createServer as createViteServer } from "vite";
dotenv.config();
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var app = express();
var PORT = Number(process.env.PORT || 3e3);
var firebaseConfigPath = path.join(__dirname, "firebase-applet-config.json");
var firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, "utf-8"));
var MASTER_LOCK_SHA256_HEX = "501487aec404222cf3acbf6cdcb00d50513abc482f8d07e2d2c40f68f2aca8c5";
var RUNTIME_TOKEN_SECRET = process.env.MASTER_TOKEN_SECRET || crypto.randomBytes(32).toString("hex");
function verifyMasterLockCode(candidate) {
  const normalized = String(candidate || "").trim();
  if (!normalized) return false;
  const envOverride = process.env.MASTER_REGISTRATION_LOCK?.trim();
  const expectedDigest = envOverride ? crypto.createHash("sha256").update(envOverride).digest() : Buffer.from(MASTER_LOCK_SHA256_HEX, "hex");
  const actualDigest = crypto.createHash("sha256").update(normalized).digest();
  if (expectedDigest.length !== actualDigest.length) return false;
  return crypto.timingSafeEqual(expectedDigest, actualDigest);
}
function signMasterToken(payload) {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", RUNTIME_TOKEN_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifyMasterToken(token, expectedUid) {
  if (!token || !token.includes(".")) return false;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return false;
  const expectedSig = crypto.createHmac("sha256", RUNTIME_TOKEN_SECRET).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!parsed.exp || Date.now() > parsed.exp) return false;
    if (expectedUid && parsed.uid && parsed.uid !== expectedUid) return false;
    return true;
  } catch {
    return false;
  }
}
var attemptMap = /* @__PURE__ */ new Map();
function checkRateLimit(key, maxAttempts = 12, windowMs = 15 * 60 * 1e3) {
  const now = Date.now();
  const existing = attemptMap.get(key);
  if (!existing || now > existing.resetAt) {
    attemptMap.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxAttempts) {
    return false;
  }
  existing.count += 1;
  return true;
}
var adminInitialized = false;
var adminInitError = null;
try {
  if (!getApps().length) {
    const svcJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
    if (svcJson) {
      const parsed = JSON.parse(svcJson);
      initializeApp({
        credential: cert(parsed),
        projectId: firebaseConfig.projectId,
        storageBucket: firebaseConfig.storageBucket
      });
      adminInitialized = true;
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
      initializeApp({
        credential: applicationDefault(),
        projectId: firebaseConfig.projectId,
        storageBucket: firebaseConfig.storageBucket
      });
      adminInitialized = true;
    } else {
      adminInitError = "Server Admin credentials (FIREBASE_SERVICE_ACCOUNT_JSON or Cloud Functions URL) are not configured yet.";
    }
  } else {
    adminInitialized = true;
  }
} catch (err) {
  adminInitError = err instanceof Error ? err.message : "Failed to initialize Firebase Admin SDK.";
}
function getAdminDb() {
  const appInstance = getApp();
  return firebaseConfig.firestoreDatabaseId ? getAdminFirestore(appInstance, firebaseConfig.firestoreDatabaseId) : getAdminFirestore(appInstance);
}
async function requireShopOwner(req) {
  if (!adminInitialized) {
    throw new Error("ADMIN_SDK_UNCONFIGURED");
  }
  const authHeader = req.headers.authorization || "";
  const idToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!idToken) {
    throw new Error("UNAUTHORIZED");
  }
  const decoded = await getAuth().verifyIdToken(idToken);
  const db = getAdminDb();
  const mapSnap = await db.doc(`user_shops/${decoded.uid}`).get();
  if (!mapSnap.exists) {
    throw new Error("NO_SHOP_MEMBERSHIP");
  }
  const mapData = mapSnap.data();
  const memberSnap = await db.doc(`shops/${mapData.shopId}/users/${decoded.uid}`).get();
  if (!memberSnap.exists) {
    throw new Error("NO_SHOP_MEMBERSHIP");
  }
  const member = memberSnap.data();
  if (member.status !== "active" || member.role !== "owner") {
    throw new Error("FORBIDDEN_OWNER_ONLY");
  }
  return {
    uid: decoded.uid,
    email: decoded.email || "",
    shopId: mapData.shopId,
    role: member.role
  };
}
function extractMasterAuthorized(req, uid) {
  const headerToken = String(req.headers["x-master-lock-token"] || "");
  if (headerToken && verifyMasterToken(headerToken, uid)) {
    return true;
  }
  const bodyCode = typeof req.body?.masterCode === "string" ? req.body.masterCode : "";
  if (bodyCode && verifyMasterLockCode(bodyCode)) {
    return true;
  }
  return false;
}
function mapAdminError(err) {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg === "ADMIN_SDK_UNCONFIGURED") {
    return {
      status: 422,
      code: "ADMIN_SDK_UNCONFIGURED",
      error: "Firebase Admin credentials are not configured on this server yet. Add FIREBASE_SERVICE_ACCOUNT_JSON to environment variables or deploy the included Firebase Cloud Functions."
    };
  }
  if (msg === "UNAUTHORIZED" || msg.includes("id-token")) {
    return { status: 401, code: "UNAUTHORIZED", error: "Authentication required. Please sign in again." };
  }
  if (msg === "NO_SHOP_MEMBERSHIP" || msg === "FORBIDDEN_OWNER_ONLY") {
    return { status: 401, code: "FORBIDDEN", error: "Only an active Shop Owner can perform this action." };
  }
  return { status: 400, code: "BAD_REQUEST", error: msg };
}
app.use(express.json({ limit: "5mb" }));
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    adminConfigured: adminInitialized,
    adminMessage: adminInitError,
    projectId: firebaseConfig.projectId
  });
});
app.post("/api/auth/verify-master-lock", (req, res) => {
  const ip = req.ip || "unknown";
  if (!checkRateLimit(`master:${ip}`)) {
    res.status(429).json({ ok: false, error: "Too many verification attempts. Please wait 15 minutes." });
    return;
  }
  const code = typeof req.body?.code === "string" ? req.body.code : "";
  const uid = typeof req.body?.uid === "string" ? req.body.uid : void 0;
  if (!verifyMasterLockCode(code)) {
    res.status(401).json({ ok: false, error: "Invalid Master Registration Lock code." });
    return;
  }
  const token = signMasterToken({
    scope: "master_registration_lock",
    uid,
    exp: Date.now() + 10 * 60 * 1e3
  });
  res.json({ ok: true, masterToken: token, expiresInSeconds: 600 });
});
app.post("/api/admin/bootstrap-owner", async (req, res) => {
  const ip = req.ip || "unknown";
  if (!checkRateLimit(`bootstrap:${ip}`, 8)) {
    res.status(429).json({ ok: false, error: "Too many setup attempts. Try again later." });
    return;
  }
  if (!adminInitialized) {
    const mapped = mapAdminError(new Error("ADMIN_SDK_UNCONFIGURED"));
    res.status(mapped.status).json(mapped);
    return;
  }
  try {
    if (!extractMasterAuthorized(req)) {
      res.status(401).json({ ok: false, error: "Valid Master Registration Lock verification is required." });
      return;
    }
    const { shopName, shopId: requestedShopId, ownerName, email, password, phone } = req.body;
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanShopName = String(shopName || "SHADI BOUTIQUES").trim();
    const cleanOwnerName = String(ownerName || "RANA ASIM").trim();
    const cleanPassword = String(password || "");
    const sanitizedShopId = String(requestedShopId || "shadi-boutiques-main").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "").slice(0, 64) || "shadi-boutiques-main";
    if (!cleanEmail || cleanPassword.length < 6) {
      res.status(400).json({ ok: false, error: "Valid email and password (min 6 characters) are required." });
      return;
    }
    const db = getAdminDb();
    let authUser;
    try {
      authUser = await getAuth().getUserByEmail(cleanEmail);
    } catch {
      authUser = await getAuth().createUser({
        email: cleanEmail,
        password: cleanPassword,
        displayName: cleanOwnerName
      });
    }
    const shopId = sanitizedShopId;
    const existingTargetShop = await db.doc(`shops/${shopId}`).get();
    if (existingTargetShop.exists && existingTargetShop.data()?.ownerUid !== authUser.uid) {
      res.status(409).json({
        ok: false,
        error: `Shop ID "${shopId}" is already registered by another Owner. Please choose a unique Shop ID.`
      });
      return;
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    await db.doc(`shops/${shopId}`).set(
      {
        id: shopId,
        name: cleanShopName,
        ownerUid: authUser.uid,
        ownerEmail: cleanEmail,
        createdAt: existingTargetShop.exists ? existingTargetShop.data()?.createdAt || nowIso : nowIso,
        updatedAt: nowIso
      },
      { merge: true }
    );
    const fullFlags = {
      canViewFinancials: true,
      canManageInventory: true,
      canManageBookings: true,
      canManageHandoversReturns: true,
      canManageSales: true,
      canManageCustomers: true,
      canManageCustomOrders: true,
      canDeleteRecords: true,
      canManageSettings: true,
      canManageWebsite: true
    };
    const userDoc = {
      uid: authUser.uid,
      shopId,
      email: cleanEmail,
      name: cleanOwnerName,
      role: "owner",
      status: "active",
      phone: String(phone || "").trim(),
      title: "Proprietor & Owner",
      permissions: "Full unrestricted administrative, user, security & financial access",
      permissionFlags: fullFlags,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    await db.doc(`shops/${shopId}/users/${authUser.uid}`).set(userDoc);
    await db.doc(`user_shops/${authUser.uid}`).set({
      uid: authUser.uid,
      shopId,
      role: "owner",
      status: "active",
      updatedAt: nowIso
    });
    res.json({ ok: true, shopId, user: userDoc });
  } catch (err) {
    const mapped = mapAdminError(err);
    res.status(mapped.status).json({ ok: false, ...mapped });
  }
});
app.get("/api/admin/users", async (req, res) => {
  try {
    const caller = await requireShopOwner(req);
    const db = getAdminDb();
    const snap = await db.collection(`shops/${caller.shopId}/users`).get();
    const users = snap.docs.map((d) => d.data());
    res.json({ ok: true, users });
  } catch (err) {
    const mapped = mapAdminError(err);
    res.status(mapped.status).json({ ok: false, ...mapped });
  }
});
app.post("/api/admin/users", async (req, res) => {
  try {
    const caller = await requireShopOwner(req);
    if (!extractMasterAuthorized(req, caller.uid)) {
      res.status(401).json({
        ok: false,
        code: "MASTER_LOCK_REQUIRED",
        error: "Master Registration Lock verification is required before registering a user."
      });
      return;
    }
    const { email, password, name, role, phone, title, permissions, permissionFlags } = req.body;
    const cleanEmail = String(email || "").trim().toLowerCase();
    const cleanName = String(name || "").trim();
    const cleanPassword = String(password || "");
    const assignedRole = role === "owner" || role === "manager" || role === "staff" ? role : "staff";
    if (!cleanEmail || !cleanName || cleanPassword.length < 6) {
      res.status(400).json({
        ok: false,
        error: "Name, valid email, and password (minimum 6 characters) are required."
      });
      return;
    }
    let userRecord;
    try {
      userRecord = await getAuth().createUser({
        email: cleanEmail,
        password: cleanPassword,
        displayName: cleanName
      });
    } catch (authErr) {
      const code = authErr?.code;
      if (code === "auth/email-already-exists") {
        res.status(409).json({ ok: false, error: "A Firebase account with this email already exists." });
        return;
      }
      throw authErr;
    }
    const db = getAdminDb();
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const newUserDoc = {
      uid: userRecord.uid,
      shopId: caller.shopId,
      email: cleanEmail,
      name: cleanName,
      role: assignedRole,
      status: "active",
      phone: String(phone || "").trim(),
      title: String(title || "").trim(),
      permissions: String(permissions || "").trim(),
      permissionFlags: permissionFlags || {},
      createdAt: nowIso,
      updatedAt: nowIso
    };
    await db.doc(`shops/${caller.shopId}/users/${userRecord.uid}`).set(newUserDoc);
    await db.doc(`user_shops/${userRecord.uid}`).set({
      uid: userRecord.uid,
      shopId: caller.shopId,
      role: assignedRole,
      status: "active",
      updatedAt: nowIso
    });
    res.json({ ok: true, user: newUserDoc });
  } catch (err) {
    const mapped = mapAdminError(err);
    res.status(mapped.status).json({ ok: false, ...mapped });
  }
});
app.patch("/api/admin/users/:uid", async (req, res) => {
  try {
    const caller = await requireShopOwner(req);
    if (!extractMasterAuthorized(req, caller.uid)) {
      res.status(401).json({
        ok: false,
        code: "MASTER_LOCK_REQUIRED",
        error: "Master Registration Lock verification is required before editing a user."
      });
      return;
    }
    const targetUid = req.params.uid;
    const db = getAdminDb();
    const userRef = db.doc(`shops/${caller.shopId}/users/${targetUid}`);
    const snap = await userRef.get();
    if (!snap.exists) {
      res.status(404).json({ ok: false, error: "User account not found in this shop." });
      return;
    }
    const currentData = snap.data();
    const { name, role, status, phone, title, permissions, permissionFlags } = req.body;
    if (currentData.role === "owner" && (role && role !== "owner" || status === "deactivated")) {
      const ownersSnap = await db.collection(`shops/${caller.shopId}/users`).where("role", "==", "owner").where("status", "==", "active").get();
      if (ownersSnap.size <= 1) {
        res.status(400).json({ ok: false, error: "Cannot downgrade or deactivate the sole active Owner." });
        return;
      }
    }
    const nowIso = (/* @__PURE__ */ new Date()).toISOString();
    const nextRole = role || currentData.role;
    const nextStatus = status || currentData.status || "active";
    const updates = {
      role: nextRole,
      status: nextStatus,
      updatedAt: nowIso
    };
    if (typeof name === "string") updates.name = name.trim();
    if (typeof phone === "string") updates.phone = phone.trim();
    if (typeof title === "string") updates.title = title.trim();
    if (typeof permissions === "string") updates.permissions = permissions.trim();
    if (permissionFlags && typeof permissionFlags === "object") updates.permissionFlags = permissionFlags;
    await userRef.set(updates, { merge: true });
    await db.doc(`user_shops/${targetUid}`).set(
      {
        uid: targetUid,
        shopId: caller.shopId,
        role: nextRole,
        status: nextStatus,
        updatedAt: nowIso
      },
      { merge: true }
    );
    await getAuth().updateUser(targetUid, {
      disabled: nextStatus === "deactivated",
      ...typeof name === "string" && name.trim() ? { displayName: name.trim() } : {}
    });
    if (nextStatus === "deactivated") {
      await getAuth().revokeRefreshTokens(targetUid);
    }
    const updatedSnap = await userRef.get();
    res.json({ ok: true, user: updatedSnap.data() });
  } catch (err) {
    const mapped = mapAdminError(err);
    res.status(mapped.status).json({ ok: false, ...mapped });
  }
});
app.delete("/api/admin/users/:uid", async (req, res) => {
  try {
    const caller = await requireShopOwner(req);
    if (!extractMasterAuthorized(req, caller.uid)) {
      res.status(401).json({
        ok: false,
        code: "MASTER_LOCK_REQUIRED",
        error: "Master Registration Lock verification is required before removing a user."
      });
      return;
    }
    const targetUid = req.params.uid;
    if (targetUid === caller.uid) {
      res.status(400).json({ ok: false, error: "You cannot delete your own active Owner account." });
      return;
    }
    const db = getAdminDb();
    const userRef = db.doc(`shops/${caller.shopId}/users/${targetUid}`);
    const snap = await userRef.get();
    if (!snap.exists) {
      res.status(404).json({ ok: false, error: "User account not found." });
      return;
    }
    const userData = snap.data();
    if (userData.role === "owner") {
      const ownersSnap = await db.collection(`shops/${caller.shopId}/users`).where("role", "==", "owner").where("status", "==", "active").get();
      if (ownersSnap.size <= 1) {
        res.status(400).json({ ok: false, error: "Cannot remove the sole active Owner account." });
        return;
      }
    }
    await userRef.delete();
    await db.doc(`user_shops/${targetUid}`).delete();
    try {
      await getAuth().deleteUser(targetUid);
    } catch {
    }
    res.json({ ok: true });
  } catch (err) {
    const mapped = mapAdminError(err);
    res.status(mapped.status).json({ ok: false, ...mapped });
  }
});
app.post("/api/website/webhook", async (req, res) => {
  try {
    const { webhookUrl, payload } = req.body;
    if (!webhookUrl || !/^https?:\/\//i.test(webhookUrl)) {
      res.status(400).json({ ok: false, error: "Valid https:// webhook URL required." });
      return;
    }
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload || {})
    });
    res.json({ ok: response.ok, status: response.status });
  } catch (err) {
    res.status(422).json({
      ok: false,
      error: err instanceof Error ? err.message : "External website webhook failed."
    });
  }
});
app.get("/api/support/whatsapp", (_req, res) => {
  const targetDigits = (process.env.SUPPORT_WHATSAPP_NUMBER || "923285502671").replace(/\D/g, "");
  const msg = encodeURIComponent("Assalam-o-Alaikum! I need assistance with SHADI BOUTIQUES.");
  res.redirect(302, `https://wa.me/${targetDigits}?text=${msg}`);
});
app.all("/api/*", (_req, res) => {
  res.status(404).json({ ok: false, error: "API endpoint not found." });
});
async function startServer() {
  const isProd = process.env.NODE_ENV === "production";
  if (!isProd) {
    app.get("/dev-sw.js", (_req, res) => {
      res.type("application/javascript").send(
        'self.addEventListener("install", () => self.skipWaiting()); self.addEventListener("activate", async () => { await self.registration.unregister(); });'
      );
    });
    const vitePromise = createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa"
    });
    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.join(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`SHADI BOUTIQUES server listening on http://0.0.0.0:${PORT}`);
  });
}
startServer();
