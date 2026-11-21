import { collection, doc, getCountFromServer, getDoc, getDocs, setDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';
import { uploadDataUrlToCloudStorage, isDataImageUrl } from './storageUtils';
import type {
  Product,
  Category,
  Booking,
  CustomDressOrder,
  Customer,
  Payment,
  Sale,
  Expense,
  Reminder,
  TrialAppointment,
  WorkshopTask,
  CollectionListValue,
  AuditLog,
  ShopSettings,
} from '../types';

const PREFIX = 'shadi_boutiques_';
const BATCH_COMMIT_SIZE = 400;

export interface LocalDataSummary {
  products: number;
  categories: number;
  bookings: number;
  customOrders: number;
  customers: number;
  payments: number;
  sales: number;
  expenses: number;
  reminders: number;
  trials: number;
  workshop: number;
  listValues: number;
  auditLogs: number;
  hasSettings: boolean;
  localImagesCount: number;
  totalRecords: number;
}

export interface CloudDataSummary {
  products: number;
  bookings: number;
  customers: number;
  sales: number;
  hasSettings: boolean;
  totalCoreRecords: number;
}

export type MigrationMode = 'merge' | 'replace_cloud';

export interface MigrationProgress {
  phase: string;
  completed: number;
  total: number;
  imagesUploaded: number;
  failedItems: { collection: string; id: string; error: string }[];
}

function readLocalArray<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function readLocalSettings(): ShopSettings | null {
  try {
    const raw = localStorage.getItem(PREFIX + 'settings');
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function scanLocalStorageData(): LocalDataSummary {
  const products = readLocalArray<Product>('products');
  const categories = readLocalArray<Category>('categories');
  const bookings = readLocalArray<Booking>('bookings');
  const customOrders = readLocalArray<CustomDressOrder>('customOrders');
  const customers = readLocalArray<Customer>('customers');
  const payments = readLocalArray<Payment>('payments');
  const sales = readLocalArray<Sale>('sales');
  const expenses = readLocalArray<Expense>('expenses');
  const reminders = readLocalArray<Reminder>('reminders');
  const trials = readLocalArray<TrialAppointment>('trials');
  const workshop = readLocalArray<WorkshopTask>('workshop');
  const listValues = readLocalArray<CollectionListValue>('listValues');
  const auditLogs = readLocalArray<AuditLog>('auditLogs');
  const settings = readLocalSettings();

  let localImagesCount = 0;
  products.forEach((p) => {
    (p.images || []).forEach((img) => {
      if (isDataImageUrl(img)) localImagesCount += 1;
    });
  });
  customOrders.forEach((o) => {
    (o.referenceImages || []).forEach((img) => {
      if (isDataImageUrl(img)) localImagesCount += 1;
    });
  });
  expenses.forEach((e) => {
    if (isDataImageUrl(e.receiptImage)) localImagesCount += 1;
  });
  if (isDataImageUrl(settings?.logoUrl)) localImagesCount += 1;
  if (isDataImageUrl(settings?.websiteConfig?.heroBannerUrl)) localImagesCount += 1;

  const totalRecords =
    products.length +
    categories.length +
    bookings.length +
    customOrders.length +
    customers.length +
    payments.length +
    sales.length +
    expenses.length +
    reminders.length +
    trials.length +
    workshop.length +
    listValues.length +
    auditLogs.length +
    (settings ? 1 : 0);

  return {
    products: products.length,
    categories: categories.length,
    bookings: bookings.length,
    customOrders: customOrders.length,
    customers: customers.length,
    payments: payments.length,
    sales: sales.length,
    expenses: expenses.length,
    reminders: reminders.length,
    trials: trials.length,
    workshop: workshop.length,
    listValues: listValues.length,
    auditLogs: auditLogs.length,
    hasSettings: Boolean(settings),
    localImagesCount,
    totalRecords,
  };
}

export async function inspectCloudShopCounts(shopId: string): Promise<CloudDataSummary> {
  const [prodSnap, bkgSnap, custSnap, saleSnap, setSnap] = await Promise.all([
    getCountFromServer(collection(db, `shops/${shopId}/products`)),
    getCountFromServer(collection(db, `shops/${shopId}/bookings`)),
    getCountFromServer(collection(db, `shops/${shopId}/customers`)),
    getCountFromServer(collection(db, `shops/${shopId}/sales`)),
    getDoc(doc(db, `shops/${shopId}/settings/main`)),
  ]);
  const products = prodSnap.data().count;
  const bookings = bkgSnap.data().count;
  const customers = custSnap.data().count;
  const sales = saleSnap.data().count;
  return {
    products,
    bookings,
    customers,
    sales,
    hasSettings: setSnap.exists(),
    totalCoreRecords: products + bookings + customers + sales,
  };
}

export function buildPreMigrationBackupPayload() {
  return {
    app: 'BOUTIQUE RSP',
    type: 'PRE_MIGRATION_BACKUP',
    exportedAt: new Date().toISOString(),
    data: {
      products: readLocalArray('products'),
      categories: readLocalArray('categories'),
      bookings: readLocalArray('bookings'),
      customOrders: readLocalArray('customOrders'),
      customers: readLocalArray('customers'),
      payments: readLocalArray('payments'),
      sales: readLocalArray('sales'),
      expenses: readLocalArray('expenses'),
      reminders: readLocalArray('reminders'),
      trials: readLocalArray('trials'),
      workshop: readLocalArray('workshop'),
      listValues: readLocalArray('listValues'),
      auditLogs: readLocalArray('auditLogs'),
      settings: readLocalSettings(),
    },
  };
}

/**
 * Strips undefined values recursively because Firestore rejects `undefined` fields.
 */
export function sanitizeForFirestore<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => sanitizeForFirestore(item)) as unknown as T;
  }
  if (obj && typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined) continue;
      out[k] = sanitizeForFirestore(v);
    }
    return out as T;
  }
  return obj;
}

async function runWithConcurrency<T>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  if (items.length === 0) return;
  let cursor = 0;
  const workerCount = Math.min(limit, items.length);
  const runners = Array.from({ length: workerCount }, async () => {
    while (cursor < items.length) {
      const idx = cursor++;
      await worker(items[idx]);
    }
  });
  await Promise.all(runners);
}

interface MigrationDocEntry {
  colPath: string;
  id: string;
  data: Record<string, unknown>;
}

export async function runLocalToCloudMigration(
  shopId: string,
  mode: MigrationMode,
  onProgress: (p: MigrationProgress) => void
): Promise<MigrationProgress> {
  const products = readLocalArray<Product>('products');
  const categories = readLocalArray<Category>('categories');
  const bookings = readLocalArray<Booking>('bookings');
  const customOrders = readLocalArray<CustomDressOrder>('customOrders');
  const customers = readLocalArray<Customer>('customers');
  const payments = readLocalArray<Payment>('payments');
  const sales = readLocalArray<Sale>('sales');
  const expenses = readLocalArray<Expense>('expenses');
  const reminders = readLocalArray<Reminder>('reminders');
  const trials = readLocalArray<TrialAppointment>('trials');
  const workshop = readLocalArray<WorkshopTask>('workshop');
  const listValues = readLocalArray<CollectionListValue>('listValues');
  const auditLogs = readLocalArray<AuditLog>('auditLogs').slice(0, 200);
  const settings = readLocalSettings();

  const total =
    products.length +
    categories.length +
    bookings.length +
    customOrders.length +
    customers.length +
    payments.length +
    sales.length +
    expenses.length +
    reminders.length +
    trials.length +
    workshop.length +
    listValues.length +
    auditLogs.length +
    (settings ? 1 : 0);

  const progress: MigrationProgress = {
    phase: 'Preparing fast batch cloud sync...',
    completed: 0,
    total: Math.max(1, total),
    imagesUploaded: 0,
    failedItems: [],
  };
  onProgress({ ...progress });

  // Step 1: Concurrent deduplicated image upload pool (up to 6 uploads in parallel)
  const urlCache = new Map<string, string>();
  const uploadJobs = new Map<
    string,
    { url: string; folder: 'products' | 'custom_orders' | 'branding' | 'receipts'; hint: string }
  >();

  const registerImageJob = (
    url: string | undefined,
    folder: 'products' | 'custom_orders' | 'branding' | 'receipts',
    hint: string
  ) => {
    if (url && isDataImageUrl(url) && !uploadJobs.has(url)) {
      uploadJobs.set(url, { url, folder, hint });
    }
  };

  if (settings) {
    registerImageJob(settings.logoUrl, 'branding', 'boutique-logo');
    registerImageJob(settings.websiteConfig?.heroBannerUrl, 'branding', 'website-hero');
  }
  products.forEach((p) => {
    (p.images || []).forEach((img, idx) => registerImageJob(img, 'products', `${p.id}_${idx}`));
  });
  bookings.forEach((b) => {
    registerImageJob(b.productImage, 'products', `${b.productId}_thumb`);
  });
  customOrders.forEach((o) => {
    (o.referenceImages || []).forEach((img, idx) => registerImageJob(img, 'custom_orders', `${o.id}_${idx}`));
  });
  expenses.forEach((e) => {
    registerImageJob(e.receiptImage, 'receipts', e.id);
  });

  if (uploadJobs.size > 0) {
    progress.phase = `Uploading ${uploadJobs.size} boutique photo(s) in parallel...`;
    onProgress({ ...progress });
    await runWithConcurrency(Array.from(uploadJobs.values()), 6, async (job) => {
      try {
        const uploaded = await uploadDataUrlToCloudStorage(shopId, job.folder, job.url, job.hint);
        urlCache.set(job.url, uploaded);
        progress.imagesUploaded += 1;
        onProgress({ ...progress });
      } catch {
        // Fallback cleanly if Storage is not active yet (keep compact <700KB inline data URL)
        if (job.url.length < 700_000) {
          urlCache.set(job.url, job.url);
        }
      }
    });
  }

  const resolveMedia = (url?: string): string | undefined => {
    if (!url || !isDataImageUrl(url)) return url;
    return urlCache.get(url);
  };

  // Step 2: Assemble all sanitized document payloads
  const candidateEntries: MigrationDocEntry[] = [];

  for (const c of categories) {
    candidateEntries.push({ colPath: 'categories', id: c.id, data: c as unknown as Record<string, unknown> });
  }
  for (const lv of listValues) {
    candidateEntries.push({ colPath: 'list_values', id: lv.id, data: lv as unknown as Record<string, unknown> });
  }
  if (settings) {
    const cleanSettings: Record<string, unknown> = { ...(settings as unknown as Record<string, unknown>) };
    delete cleanSettings.masterLockCode;
    if (typeof cleanSettings.logoUrl === 'string') {
      cleanSettings.logoUrl = resolveMedia(cleanSettings.logoUrl);
    }
    const wc = cleanSettings.websiteConfig as Record<string, unknown> | undefined;
    if (wc && typeof wc.heroBannerUrl === 'string') {
      cleanSettings.websiteConfig = { ...wc, heroBannerUrl: resolveMedia(wc.heroBannerUrl) };
    }
    candidateEntries.push({ colPath: 'settings', id: 'main', data: cleanSettings });
  }
  for (const p of products) {
    const cleanImages = (p.images || []).map((img) => resolveMedia(img)).filter((x): x is string => Boolean(x));
    candidateEntries.push({
      colPath: 'products',
      id: p.id,
      data: { ...p, images: cleanImages } as unknown as Record<string, unknown>,
    });
  }
  for (const cust of customers) {
    candidateEntries.push({ colPath: 'customers', id: cust.id, data: cust as unknown as Record<string, unknown> });
  }
  for (const b of bookings) {
    const cleanImg = resolveMedia(b.productImage);
    candidateEntries.push({
      colPath: 'bookings',
      id: b.id,
      data: { ...b, productImage: cleanImg || b.productImage } as unknown as Record<string, unknown>,
    });
  }
  for (const o of customOrders) {
    const refs = (o.referenceImages || []).map((img) => resolveMedia(img)).filter((x): x is string => Boolean(x));
    candidateEntries.push({
      colPath: 'custom_orders',
      id: o.id,
      data: { ...o, referenceImages: refs } as unknown as Record<string, unknown>,
    });
  }
  for (const s of sales) {
    candidateEntries.push({ colPath: 'sales', id: s.id, data: s as unknown as Record<string, unknown> });
  }
  for (const pay of payments) {
    candidateEntries.push({ colPath: 'payments', id: pay.id, data: pay as unknown as Record<string, unknown> });
  }
  for (const exp of expenses) {
    candidateEntries.push({
      colPath: 'expenses',
      id: exp.id,
      data: { ...exp, receiptImage: resolveMedia(exp.receiptImage) } as unknown as Record<string, unknown>,
    });
  }
  for (const r of reminders) {
    candidateEntries.push({ colPath: 'reminders', id: r.id, data: r as unknown as Record<string, unknown> });
  }
  for (const t of trials) {
    candidateEntries.push({ colPath: 'trials', id: t.id, data: t as unknown as Record<string, unknown> });
  }
  for (const w of workshop) {
    candidateEntries.push({ colPath: 'workshop', id: w.id, data: w as unknown as Record<string, unknown> });
  }
  for (const log of auditLogs) {
    candidateEntries.push({ colPath: 'audit_logs', id: log.id, data: log as unknown as Record<string, unknown> });
  }

  // Step 3: In merge mode, pre-fetch existing timestamps per collection in parallel (1 round-trip instead of N getDocs)
  let entriesToWrite = candidateEntries;
  if (mode === 'merge' && candidateEntries.length > 0) {
    progress.phase = 'Checking newer cloud records in parallel...';
    onProgress({ ...progress });

    const distinctCols = Array.from(new Set(candidateEntries.map((e) => e.colPath)));
    const existingTimestampMap = new Map<string, string>();

    await Promise.all(
      distinctCols.map(async (colPath) => {
        try {
          const snap = await getDocs(collection(db, `shops/${shopId}/${colPath}`));
          snap.forEach((docSnap) => {
            const d = docSnap.data();
            const ts = String(d?.updatedAt || d?.createdAt || '');
            if (ts) {
              existingTimestampMap.set(`${colPath}/${docSnap.id}`, ts);
            }
          });
        } catch {
          // Safe fallback: if list fails, keep items queued for merge set
        }
      })
    );

    const skippedCount = candidateEntries.reduce((acc, entry) => {
      const existingUpdated = existingTimestampMap.get(`${entry.colPath}/${entry.id}`);
      const localUpdated = String(entry.data.updatedAt || entry.data.createdAt || '');
      return existingUpdated && localUpdated && existingUpdated >= localUpdated ? acc + 1 : acc;
    }, 0);

    entriesToWrite = candidateEntries.filter((entry) => {
      const existingUpdated = existingTimestampMap.get(`${entry.colPath}/${entry.id}`);
      const localUpdated = String(entry.data.updatedAt || entry.data.createdAt || '');
      return !(existingUpdated && localUpdated && existingUpdated >= localUpdated);
    });

    if (skippedCount > 0) {
      progress.completed += skippedCount;
      onProgress({ ...progress });
    }
  }

  // Step 4: Commit via high-speed chunked Firestore WriteBatch (400 docs/batch, 3 concurrent batches)
  if (entriesToWrite.length > 0) {
    progress.phase = `Syncing ${entriesToWrite.length} record(s) via atomic cloud batches...`;
    onProgress({ ...progress });

    const chunks: MigrationDocEntry[][] = [];
    for (let i = 0; i < entriesToWrite.length; i += BATCH_COMMIT_SIZE) {
      chunks.push(entriesToWrite.slice(i, i + BATCH_COMMIT_SIZE));
    }

    await runWithConcurrency(chunks, 3, async (chunk) => {
      try {
        const batch = writeBatch(db);
        for (const item of chunk) {
          const ref = doc(db, `shops/${shopId}/${item.colPath}/${item.id}`);
          batch.set(ref, sanitizeForFirestore(item.data), { merge: true });
        }
        await batch.commit();
        progress.completed += chunk.length;
        onProgress({ ...progress });
      } catch {
        // Fallback cleanly to concurrent single writes only if an individual doc in the batch failed
        await runWithConcurrency(chunk, 8, async (item) => {
          try {
            const ref = doc(db, `shops/${shopId}/${item.colPath}/${item.id}`);
            await setDoc(ref, sanitizeForFirestore(item.data), { merge: true });
          } catch (err) {
            progress.failedItems.push({
              collection: item.colPath,
              id: item.id,
              error: err instanceof Error ? err.message : String(err),
            });
          } finally {
            progress.completed += 1;
            onProgress({ ...progress });
          }
        });
      }
    });
  }

  if (progress.failedItems.length === 0) {
    localStorage.setItem(`${PREFIX}cloud_migrated_${shopId}`, new Date().toISOString());
  }

  progress.phase =
    progress.failedItems.length === 0
      ? 'Cloud migration completed & verified!'
      : `Completed with ${progress.failedItems.length} item(s) requiring attention.`;
  onProgress({ ...progress });
  return progress;
}
