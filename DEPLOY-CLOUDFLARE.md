# Going live on Cloudflare (boutique-rsp.shadiboutiques.workers.dev)

The app = static React site (`dist/`) + a small Worker (`worker/index.ts`) that answers `/api/*`.
The Worker replaces `server.ts`, which cannot run on Cloudflare.

## 1. Firebase Console (one time)
1. Authentication → Settings → Authorized domains → Add `boutique-rsp.shadiboutiques.workers.dev`
2. Authentication → Sign-in method → enable **Email/Password** (and Google if you use it)
3. Firestore → Rules → paste `firestore.rules` → Publish (database id: `ai-studio-62d02251-185e-4db9-b68f-c6c1609ab236`)
4. Project settings → Service accounts → **Generate new private key** → keep the downloaded JSON file private

## 2. Cloudflare secrets
Workers & Pages → boutique-rsp → Settings → Variables and Secrets → Add (type **Secret**):

| Name | Value |
|------|-------|
| `FIREBASE_SERVICE_ACCOUNT_JSON` | the **entire** contents of the JSON key file |
| `MASTER_REGISTRATION_LOCK` | your Master Code (e.g. the one you type in the app) |
| `MASTER_TOKEN_SECRET` | any long random string |

Or with the CLI: `npx wrangler secret put FIREBASE_SERVICE_ACCOUNT_JSON` (paste, Enter), repeat for the others.

## 3. Deploy
- **Git-connected (Workers Builds):** Build command `npm install && npm run build:cf` · Deploy command `npx wrangler deploy`
- **From your PC:** `npm install` then `npm run deploy`

## 4. First-time setup in the app
Cloud Setup tab → fill the form + Master Code → Create. Afterwards use **Cloud Sign In**.

## Troubleshooting
- Health check: open `/api/health` → should show `"adminConfigured":true`.
- `adminConfigured:false` → `FIREBASE_SERVICE_ACCOUNT_JSON` missing/invalid.
- "Invalid Master Registration Lock" → the code doesn't match `MASTER_REGISTRATION_LOCK`.
- `auth/unauthorized-domain` → step 1.1 not done.
