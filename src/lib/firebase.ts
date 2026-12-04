import {initializeApp} from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentMultipleTabManager,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {type Facility, type FacilityInput, FIELD_LIMITS} from '../types';

const app = initializeApp(firebaseConfig);

function createFirestoreDb() {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId,
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createFirestoreDb();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

const OFFLINE_SESSION_KEY = 'mn_offline_session_v1';
const FACILITIES_CACHE_PREFIX = 'mn_facilities_cache_v1_';

export interface OfflineSession {
  uid: string;
  email: string;
}

interface SerializedFacility extends Omit<Facility, 'createdAt' | 'updatedAt'> {
  createdAt: string | null;
  updatedAt: string | null;
}

export function saveOfflineSession(session: OfflineSession | null): void {
  try {
    if (!session) {
      window.localStorage.removeItem(OFFLINE_SESSION_KEY);
      return;
    }
    window.localStorage.setItem(OFFLINE_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Ignore storage quota / private mode failures
  }
}

export function loadOfflineSession(): OfflineSession | null {
  try {
    const raw = window.localStorage.getItem(OFFLINE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<OfflineSession>;
    if (typeof parsed.uid === 'string' && parsed.uid) {
      return {
        uid: parsed.uid,
        email: typeof parsed.email === 'string' ? parsed.email : 'Operator',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCachedFacilities(uid: string, items: Facility[]): void {
  try {
    const serialized: SerializedFacility[] = items.map((item) => ({
      ...item,
      createdAt: item.createdAt ? item.createdAt.toISOString() : null,
      updatedAt: item.updatedAt ? item.updatedAt.toISOString() : null,
    }));
    window.localStorage.setItem(
      `${FACILITIES_CACHE_PREFIX}${uid}`,
      JSON.stringify(serialized),
    );
  } catch {
    // Ignore storage quota failures
  }
}

export function loadCachedFacilities(uid: string): Facility[] {
  try {
    const raw = window.localStorage.getItem(`${FACILITIES_CACHE_PREFIX}${uid}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SerializedFacility[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      ...item,
      createdAt: item.createdAt ? new Date(item.createdAt) : null,
      updatedAt: item.updatedAt ? new Date(item.updatedAt) : null,
    }));
  } catch {
    return [];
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
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Offline mode active: using local Firestore IndexedDB cache.');
    }
  }
}

void testConnection();

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
  saveOfflineSession(null);
  return signOut(auth);
}

function clampString(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function clampLat(lat: number): number {
  if (!Number.isFinite(lat)) return 40.4093;
  return Math.max(-90, Math.min(90, lat));
}

function clampLng(lng: number): number {
  if (!Number.isFinite(lng)) return 49.8671;
  return Math.max(-180, Math.min(180, lng));
}

function sanitizeFacilityPayload(input: FacilityInput) {
  const name = clampString(input.name, FIELD_LIMITS.NAME_MAX);
  const address = clampString(input.address, FIELD_LIMITS.ADDRESS_MAX);
  if (!name || !address) {
    throw new Error('Obyekt adı və ünvanı mütləq doldurulmalıdır.');
  }
  return {
    name,
    address,
    district: clampString(input.district, FIELD_LIMITS.DISTRICT_MAX),
    category: input.category,
    objectCode: clampString(input.objectCode, FIELD_LIMITS.CODE_MAX),
    contactName: clampString(input.contactName, FIELD_LIMITS.CONTACT_NAME_MAX),
    contactPhone: clampString(input.contactPhone, FIELD_LIMITS.CONTACT_PHONE_MAX),
    notes: clampString(input.notes, FIELD_LIMITS.NOTES_MAX),
    lat: clampLat(input.lat),
    lng: clampLng(input.lng),
    placeId: clampString(input.placeId, FIELD_LIMITS.PLACE_ID_MAX),
    showOnMap: Boolean(input.showOnMap),
  };
}

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  return null;
}

/**
 * In Firestore with persistentLocalCache, writes immediately update the local
 * IndexedDB cache and trigger onSnapshot, while the server Promise stays pending
 * until the network reconnects. When offline, do not block UI waiting for server ack.
 */
async function settleOfflineAware(
  writePromise: Promise<unknown>,
  operationType: OperationType,
  path: string,
): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    void writePromise.catch((err) => {
      console.error('Offline queued write error:', operationType, path, err);
    });
    return;
  }

  let offlineTriggered = false;
  await new Promise<void>((resolve, reject) => {
    const onOffline = () => {
      offlineTriggered = true;
      window.removeEventListener('offline', onOffline);
      resolve();
    };
    window.addEventListener('offline', onOffline);

    writePromise.then(
      () => {
        window.removeEventListener('offline', onOffline);
        resolve();
      },
      (error) => {
        window.removeEventListener('offline', onOffline);
        if (offlineTriggered) {
          console.error('Offline queued write error:', operationType, path, error);
          resolve();
          return;
        }
        try {
          handleFirestoreError(error, operationType, path);
        } catch (wrapped) {
          reject(wrapped);
        }
      },
    );
  });
}

export function subscribeFacilities(
  ownerId: string,
  onData: (facilities: Facility[]) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  const path = 'facilities';
  const q = query(
    collection(db, path),
    where('ownerId', '==', ownerId),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const items: Facility[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(d.ownerId ?? ''),
          name: String(d.name ?? ''),
          address: String(d.address ?? ''),
          district: String(d.district ?? ''),
          category: d.category ?? 'other',
          objectCode: String(d.objectCode ?? ''),
          contactName: String(d.contactName ?? ''),
          contactPhone: String(d.contactPhone ?? ''),
          notes: String(d.notes ?? ''),
          lat: typeof d.lat === 'number' ? d.lat : 40.4093,
          lng: typeof d.lng === 'number' ? d.lng : 49.8671,
          placeId: String(d.placeId ?? ''),
          showOnMap: typeof d.showOnMap === 'boolean' ? d.showOnMap : true,
          createdAt: toDate(d.createdAt),
          updatedAt: toDate(d.updatedAt),
        };
      });
      items.sort((a, b) => {
        const tA = a.updatedAt?.getTime() ?? a.createdAt?.getTime() ?? 0;
        const tB = b.updatedAt?.getTime() ?? b.createdAt?.getTime() ?? 0;
        return tB - tA;
      });
      saveCachedFacilities(ownerId, items);
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    },
  );
}

export async function createFacility(
  ownerId: string,
  input: FacilityInput,
): Promise<string> {
  const path = 'facilities';
  const facilityRef = doc(collection(db, path));
  const clean = sanitizeFacilityPayload(input);

  const writePromise = setDoc(facilityRef, {
    ownerId,
    ...clean,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  await settleOfflineAware(
    writePromise,
    OperationType.CREATE,
    `${path}/${facilityRef.id}`,
  );

  return facilityRef.id;
}

export async function updateFacility(
  facilityId: string,
  input: FacilityInput,
): Promise<void> {
  const path = `facilities/${facilityId}`;
  const clean = sanitizeFacilityPayload(input);

  const writePromise = updateDoc(doc(db, 'facilities', facilityId), {
    name: clean.name,
    address: clean.address,
    district: clean.district,
    category: clean.category,
    objectCode: clean.objectCode,
    contactName: clean.contactName,
    contactPhone: clean.contactPhone,
    notes: clean.notes,
    lat: clean.lat,
    lng: clean.lng,
    placeId: clean.placeId,
    showOnMap: clean.showOnMap,
    updatedAt: serverTimestamp(),
  });

  await settleOfflineAware(writePromise, OperationType.UPDATE, path);
}

export async function bindFacilityToLocation(
  facilityId: string,
  lat: number,
  lng: number,
): Promise<void> {
  const path = `facilities/${facilityId}`;
  const writePromise = updateDoc(doc(db, 'facilities', facilityId), {
    lat: clampLat(lat),
    lng: clampLng(lng),
    showOnMap: true,
    updatedAt: serverTimestamp(),
  });

  await settleOfflineAware(writePromise, OperationType.UPDATE, path);
}

export async function importFacilitiesBatch(
  ownerId: string,
  items: FacilityInput[],
): Promise<number> {
  if (items.length === 0) return 0;
  const path = 'facilities';
  const CHUNK_SIZE = 50;

  try {
    for (let i = 0; i < items.length; i += CHUNK_SIZE) {
      const chunk = items.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of chunk) {
        const facilityRef = doc(collection(db, path));
        const clean = sanitizeFacilityPayload(item);
        batch.set(facilityRef, {
          ownerId,
          ...clean,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await settleOfflineAware(batch.commit(), OperationType.WRITE, path);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return items.length;
}

export async function deleteFacility(facilityId: string): Promise<void> {
  const path = `facilities/${facilityId}`;
  const writePromise = deleteDoc(doc(db, 'facilities', facilityId));
  await settleOfflineAware(writePromise, OperationType.DELETE, path);
}
