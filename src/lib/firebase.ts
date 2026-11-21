import { initializeApp } from 'firebase/app';
import {
  getAuth,
  browserLocalPersistence,
  browserSessionPersistence,
  setPersistence,
} from 'firebase/auth';
import {
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  CACHE_SIZE_UNLIMITED,
  getPersistentCacheIndexManager,
  enablePersistentCacheIndexAutoCreation,
  writeBatch,
  doc,
  getDocFromServer,
  Firestore,
  DocumentReference,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

export const app = initializeApp(firebaseConfig);
export const FIREBASE_CONFIG = firebaseConfig;
export const DEFAULT_SHOP_ID = 'shadi-boutiques-main';

// CRITICAL: Always use the designated firestoreDatabaseId with unlimited IndexedDB local cache for zero-lag reads & writes
let dbInstance: Firestore;
try {
  dbInstance = initializeFirestore(
    app,
    {
      localCache: persistentLocalCache({
        cacheSizeBytes: CACHE_SIZE_UNLIMITED,
        tabManager: persistentMultipleTabManager(),
      }),
    },
    firebaseConfig.firestoreDatabaseId
  );
  // Enable local IndexedDB auto-indexing so cached queries resolve in sub-millisecond time
  try {
    const indexManager = getPersistentCacheIndexManager(dbInstance);
    if (indexManager) {
      enablePersistentCacheIndexAutoCreation(indexManager);
    }
  } catch {
    // Safe fallback if index auto-creation is already enabled or unsupported in tab
  }
} catch {
  dbInstance = getFirestore(app, firebaseConfig.firestoreDatabaseId);
}

export const db = dbInstance;
export const auth = getAuth(app);
export const storage = getStorage(app);

export async function configureAuthPersistence(remember: boolean) {
  try {
    await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);
  } catch (err) {
    console.warn('Could not update auth persistence:', err);
  }
}

export interface BatchWriteOperation {
  ref: DocumentReference;
  data: Record<string, unknown>;
  merge?: boolean;
}

const FIRESTORE_BATCH_LIMIT = 400;

/**
 * Commits multiple document writes concurrently using atomic Firestore WriteBatch chunks
 * instead of slow sequential setDoc calls.
 */
export async function chunkedWriteBatch(
  operations: BatchWriteOperation[],
  concurrency = 3
): Promise<void> {
  if (operations.length === 0) return;

  const chunks: BatchWriteOperation[][] = [];
  for (let i = 0; i < operations.length; i += FIRESTORE_BATCH_LIMIT) {
    chunks.push(operations.slice(i, i + FIRESTORE_BATCH_LIMIT));
  }

  for (let i = 0; i < chunks.length; i += concurrency) {
    const windowChunks = chunks.slice(i, i + concurrency);
    await Promise.all(
      windowChunks.map((chunk) => {
        const batch = writeBatch(db);
        for (const op of chunk) {
          if (op.merge !== false) {
            batch.set(op.ref, op.data, { merge: true });
          } else {
            batch.set(op.ref, op.data);
          }
        }
        return batch.commit();
      })
    );
  }
}

/**
 * Deletes multiple documents concurrently using atomic Firestore WriteBatch chunks.
 */
export async function chunkedDeleteBatch(
  refs: DocumentReference[],
  concurrency = 3
): Promise<void> {
  if (refs.length === 0) return;

  const chunks: DocumentReference[][] = [];
  for (let i = 0; i < refs.length; i += FIRESTORE_BATCH_LIMIT) {
    chunks.push(refs.slice(i, i + FIRESTORE_BATCH_LIMIT));
  }

  for (let i = 0; i < chunks.length; i += concurrency) {
    const windowChunks = chunks.slice(i, i + concurrency);
    await Promise.all(
      windowChunks.map((chunk) => {
        const batch = writeBatch(db);
        for (const ref of chunk) {
          batch.delete(ref);
        }
        return batch.commit();
      })
    );
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  return errInfo;
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'public_catalog', 'healthcheck'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firestore connection check: client is offline. Verify Firebase configuration.');
      return false;
    }
    return true;
  }
}

// Pre-warm Firestore WebChannel/HTTP2 connection non-blockingly at module boot
if (typeof window !== 'undefined') {
  void testConnection();
}
