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
  onSnapshot,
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
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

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
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Firebase connection failed: the client is offline.');
    }
  }
}

void testConnection();

export async function signInWithGoogle() {
  return signInWithPopup(auth, googleProvider);
}

export async function signOutUser() {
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

  try {
    await setDoc(facilityRef, {
      ownerId,
      ...clean,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `${path}/${facilityRef.id}`);
  }

  return facilityRef.id;
}

export async function updateFacility(
  facilityId: string,
  input: FacilityInput,
): Promise<void> {
  const path = `facilities/${facilityId}`;
  const clean = sanitizeFacilityPayload(input);

  try {
    await updateDoc(doc(db, 'facilities', facilityId), {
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
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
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
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }

  return items.length;
}

export async function deleteFacility(facilityId: string): Promise<void> {
  const path = `facilities/${facilityId}`;
  try {
    await deleteDoc(doc(db, 'facilities', facilityId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
